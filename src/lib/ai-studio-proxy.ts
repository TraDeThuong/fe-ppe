import type { NextRequest } from "next/server";
import { extractHttpOrigin, resolveApiProxyBaseUrl } from "@/config/security";
import {
  AI_SANDBOX_POLICY,
  LIVE_CONFIG_MANAGE_POLICY,
  guardApiRequest,
} from "./server-api-auth";

type StudioUpstream = { base: URL; prefix: "/studio/api" | "/api" };
type ProxyMode = {
  streamResponse?: boolean;
  timeoutMs?: number | null;
  requiresLiveConfigManage?: boolean;
};

const DEFAULT_TIMEOUT_MS = 15_000;
const UPLOAD_TIMEOUT_MS = 120_000;
const STUDIO_RESOURCES = new Set(["models", "upload", "jobs", "live"]);
const LOOPBACK_URL_REGEX = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i;

function parseHttpBase(raw: string | undefined): URL | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const base = new URL(value);
    if (!["http:", "https:"].includes(base.protocol) || base.username || base.password) return null;
    return base;
  } catch {
    return null;
  }
}

/**
 * Chọn upstream cho `/api/ai-test/studio/*`:
 * 1. `AI_SANDBOX_URL` (container ai-sandbox, có đủ `/studio/api/jobs`).
 * 2. Dev không cấu hình gì → sandbox local `127.0.0.1:8010`.
 * 3. Còn lại (VD Vercel không chạy ai-sandbox) → fallback `AI_ENGINE_URL` / `NEXT_PUBLIC_AI_ENGINE_URL`
 *    và gọi thẳng `/api/*` của ai-service.
 */
function resolveStudioUpstream(): StudioUpstream | "invalid" | null {
  const sandboxRaw = process.env.AI_SANDBOX_URL;
  if (sandboxRaw !== undefined && sandboxRaw.trim() !== "") {
    const base = parseHttpBase(sandboxRaw);
    return base ? { base, prefix: "/studio/api" } : "invalid";
  }
  const engineRaw = process.env.AI_ENGINE_URL || process.env.NEXT_PUBLIC_AI_ENGINE_URL;
  if (process.env.NODE_ENV === "development" && !engineRaw?.trim()) {
    return { base: new URL("http://127.0.0.1:8010"), prefix: "/studio/api" };
  }
  const engine = parseHttpBase(engineRaw);
  if (!engine) return null;

  const hasGatewaySecret = Boolean(process.env.GATEWAY_INTERNAL_SECRET?.trim());
  const gatewayOrigin =
    resolveApiProxyBaseUrl() ||
    extractHttpOrigin(process.env.NEXT_PUBLIC_API_BASE_URL);
  if (!hasGatewaySecret && gatewayOrigin && LOOPBACK_URL_REGEX.test(engineRaw!)) {
    const gatewayBase = parseHttpBase(gatewayOrigin);
    if (gatewayBase) {
      return { base: gatewayBase, prefix: "/api" };
    }
  }
  return { base: engine, prefix: "/api" };
}

function unavailable() {
  return Response.json(
    { detail: "AI Sandbox is unavailable" },
    { status: 503 },
  );
}

function isSafeSegment(part: string): boolean {
  return /^[\w.-]+$/.test(part) && part !== "." && part !== "..";
}

function resolveStudioRouteMode(method: string, path: string[]): ProxyMode | null {
  if (path.length === 0 || !STUDIO_RESOURCES.has(path[0])) {
    return null;
  }
  if (method === "GET" || method === "HEAD") {
    if (path.length === 1 && (path[0] === "models" || path[0] === "jobs")) {
      return { timeoutMs: DEFAULT_TIMEOUT_MS };
    }
    if (
      path.length === 3 &&
      path[0] === "jobs" &&
      ["status", "meta", "log", "video"].includes(path[2])
    ) {
      const isMedia = path[2] === "video";
      return {
        streamResponse: isMedia,
        timeoutMs: isMedia ? null : DEFAULT_TIMEOUT_MS,
      };
    }
    if (path.length === 2 && path[0] === "live") {
      if (["videos", "sessions", "config"].includes(path[1])) {
        return { timeoutMs: DEFAULT_TIMEOUT_MS };
      }
      return null;
    }
    if (path.length === 3 && path[0] === "live") {
      if (path[1] === "evidence") {
        return { streamResponse: true, timeoutMs: null };
      }
      if (path[2] === "stats") {
        return { timeoutMs: DEFAULT_TIMEOUT_MS };
      }
      if (path[2] === "stream") {
        return { streamResponse: true, timeoutMs: null };
      }
    }
    return null;
  }

  if (method === "POST") {
    if (path.length === 1 && path[0] === "upload") {
      return { timeoutMs: UPLOAD_TIMEOUT_MS };
    }
    if (path.length === 3 && path[0] === "jobs" && path[2] === "start") {
      return { timeoutMs: DEFAULT_TIMEOUT_MS };
    }
    if (path.length === 2 && path[0] === "live" && (path[1] === "start" || path[1] === "sync")) {
      return {
        timeoutMs: DEFAULT_TIMEOUT_MS,
        requiresLiveConfigManage: path[1] === "sync",
      };
    }
    if (path.length === 3 && path[0] === "live" && path[2] === "stop") {
      return { timeoutMs: DEFAULT_TIMEOUT_MS };
    }
    return null;
  }

  if (method === "PATCH") {
    if (path.length === 2 && path[0] === "live" && path[1] === "config") {
      return { timeoutMs: DEFAULT_TIMEOUT_MS, requiresLiveConfigManage: true };
    }
    if (path.length === 3 && path[0] === "live" && path[2] === "config") {
      return { timeoutMs: DEFAULT_TIMEOUT_MS };
    }
    return null;
  }

  return null;
}

function buildComposedSignal(requestSignal: AbortSignal, timeoutMs: number | null | undefined): AbortSignal {
  if (timeoutMs === null || timeoutMs === undefined || timeoutMs <= 0) {
    return requestSignal;
  }
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  return typeof AbortSignal.any === "function"
    ? AbortSignal.any([requestSignal, timeoutSignal])
    : timeoutSignal;
}

/**
 * Proxy request tới AI Sandbox (`/studio/api/*`) sau khi xác thực JWT + RBAC (`canAccessAiSandbox`) + CSRF.
 */
export async function proxyStudioResource(
  request: NextRequest,
  path: string[],
): Promise<Response> {
  // Luôn xác thực trước khi kiểm tra allowlist đường dẫn để tránh dò endpoint khi chưa đăng nhập.
  const rejected = await guardApiRequest(request, AI_SANDBOX_POLICY);
  if (rejected) return rejected;

  if (path.length === 0 || path.some((part) => !isSafeSegment(part))) {
    return new Response(null, { status: 404 });
  }

  const method = request.method.toUpperCase();
  const mode = resolveStudioRouteMode(method, path);
  if (!mode) {
    return new Response(null, { status: 404 });
  }

  const target = resolveStudioUpstream();
  if (!target || target === "invalid") return unavailable();

  if (target.prefix === "/api" && mode.requiresLiveConfigManage) {
    const configRejected = await guardApiRequest(request, LIVE_CONFIG_MANAGE_POLICY);
    if (configRejected) return configRejected;
  }

  if (target.prefix === "/api" && path[0] === "jobs") {
    return Response.json(
      { detail: "Offline jobs are not available on the AI Engine" },
      { status: 404 },
    );
  }

  const hasBody = method !== "GET" && method !== "HEAD";
  const accessToken = request.cookies.get("accessToken")?.value?.trim();
  const isLiveConfigGet = method === "GET" && path.length === 2 && path[0] === "live" && path[1] === "config";

  try {
    // Giống `resolveAiEngineUrl`: AI_ENGINE_URL giữ path gốc; AI_SANDBOX_URL giữ hành vi cũ (bỏ path).
    const basePath = target.prefix === "/api" ? target.base.pathname.replace(/\/+$/, "") : "";
    const upstreamUrl = new URL(
      `${basePath}${target.prefix}/${path.map(encodeURIComponent).join("/")}`,
      target.base,
    );
    upstreamUrl.search = request.nextUrl.search;

    const headers = new Headers({ "accept-encoding": "identity" });
    const sandboxToken = process.env.AI_SANDBOX_URL?.trim()
      ? process.env.AI_SANDBOX_AUTH_TOKEN?.trim()
      : undefined;
    if (sandboxToken) {
      headers.set("x-test-ui-token", sandboxToken);
    } else if (accessToken) {
      headers.set("cookie", `accessToken=${accessToken}`);
    }
    if (target.prefix === "/api") {
      const gatewaySecret = process.env.GATEWAY_INTERNAL_SECRET?.trim();
      if (gatewaySecret) {
        headers.set("x-gateway-secret", gatewaySecret);
      }
    }
    const forwarded = sandboxToken
      ? (["content-type", "range", "if-range"] as const)
      : (["authorization", "content-type", "range", "if-range"] as const);
    for (const name of forwarded) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }

    const init: RequestInit & { duplex?: "half" } = {
      method,
      headers,
      cache: "no-store",
      redirect: "manual",
      signal: buildComposedSignal(request.signal, mode.timeoutMs),
    };
    if (hasBody && request.body) {
      init.body = request.body;
      init.duplex = "half";
    }

    const upstream = await fetch(upstreamUrl, init);
    if (upstream.status >= 300 && upstream.status < 400) return unavailable();

    if (isLiveConfigGet && (upstream.status === 404 || upstream.status === 405)) {
      return Response.json(
        {
          supported: false,
          offline_jobs_supported: target.prefix === "/studio/api",
        },
        { status: 200, headers: { "cache-control": "private, no-store" } },
      );
    }

    if (isLiveConfigGet && upstream.ok) {
      try {
        const body = (await upstream.json()) as Record<string, unknown>;
        return Response.json(
          {
            ...body,
            supported: body.supported !== false,
            offline_jobs_supported:
              typeof body.offline_jobs_supported === "boolean"
                ? body.offline_jobs_supported
                : target.prefix === "/studio/api",
          },
          { status: 200, headers: { "cache-control": "private, no-store" } },
        );
      } catch {
        // Fallback: trả nguyên nếu JSON upstream không parse được
      }
    }

    const responseHeaders = new Headers({ "cache-control": "private, no-store" });
    for (const name of [
      "content-type", "content-range", "accept-ranges", "last-modified", "etag", "x-live-max-sessions",
    ] as const) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    const contentType = upstream.headers.get("content-type");
    const isMultipartStream = Boolean(mode.streamResponse && contentType?.includes("multipart"));
    if (!isMultipartStream) {
      const encoding = upstream.headers.get("content-encoding");
      const length = upstream.headers.get("content-length");
      if (length && (!encoding || encoding === "identity")) {
        responseHeaders.set("content-length", length);
      }
    }

    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return unavailable();
  }
}
