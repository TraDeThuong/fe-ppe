import { NextRequest, NextResponse } from "next/server";
import { extractHttpOrigin, resolveApiProxyBaseUrl } from "@/config/security";
import {
  AI_READ_POLICY,
  type CallerAuthPolicy,
  guardApiRequest,
} from "./server-api-auth";

const DEFAULT_AI_PROXY_TIMEOUT_MS = 5000;
export const UPLOAD_AI_PROXY_TIMEOUT_MS = 120_000;
const LOOPBACK_URL_REGEX = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i;

/** Resolves a target path against AI_ENGINE_URL (routing loopback via Gateway when secret is unset). */
export function resolveAiEngineUrl(path: string): string {
  const configuredAi = process.env.AI_ENGINE_URL?.trim();
  const hasGatewaySecret = Boolean(process.env.GATEWAY_INTERNAL_SECRET?.trim());
  const gatewayOrigin =
    resolveApiProxyBaseUrl() ||
    extractHttpOrigin(process.env.NEXT_PUBLIC_API_BASE_URL);

  const useGatewayForLoopback =
    Boolean(configuredAi) &&
    !hasGatewaySecret &&
    Boolean(gatewayOrigin) &&
    LOOPBACK_URL_REGEX.test(configuredAi!);

  const aiBase = (
    (useGatewayForLoopback ? gatewayOrigin : configuredAi) ||
    gatewayOrigin ||
    "http://127.0.0.1:8000"
  ).replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${aiBase}${normalizedPath}`;
}

/**
 * Chỉ chuyển tiếp thông tin AI Engine cần để xác thực (Authorization, cookie accessToken) và
 * content-type — không đẩy refreshToken cùng các cookie khác của trình duyệt sang service khác.
 */
export function buildAiUpstreamHeaders(req: NextRequest): Headers {
  const headers = new Headers();
  for (const name of ["authorization", "content-type", "range", "if-range"] as const) {
    const val = req.headers.get(name);
    if (val) {
      headers.set(name, val);
    }
  }
  const accessToken = req.cookies.get("accessToken")?.value;
  if (accessToken) headers.set("cookie", `accessToken=${accessToken}`);
  const gatewaySecret = process.env.GATEWAY_INTERNAL_SECRET?.trim();
  if (gatewaySecret) headers.set("x-gateway-secret", gatewaySecret);
  return headers;
}

function formatProxyFailureMessage(error: unknown): string {
  if (error && typeof error === "object") {
    const err = error as {
      name?: string;
      code?: string;
      message?: string;
      cause?: { code?: string; message?: string };
    };
    const code = err.cause?.code || err.code;
    if (err.name === "AbortError" || code === "ABORT_ERR") {
      return "AI Engine request timed out";
    }
    const detail = err.cause?.message || err.message;
    if (code && detail) {
      return `AI Engine connection failed (${code}): ${detail}`;
    }
    if (detail) {
      return `AI Engine connection failed: ${detail}`;
    }
  }
  return "AI Engine connection failed";
}

export interface ProxyAiRequestOptions {
  method?: string;
  policy?: CallerAuthPolicy;
  forwardHeaders?: readonly string[];
  timeoutMs?: number | null;
  streamResponse?: boolean;
  includeQuery?: boolean;
  mapNotFoundOrMethodNotAllowed?: () => NextResponse;
}

/**
 * Proxy request đã được xác thực JWT + RBAC + CSRF tới AI Engine nội bộ.
 */
export async function proxyAiRequest(
  req: NextRequest,
  upstreamPath: string,
  options: ProxyAiRequestOptions = {},
): Promise<Response> {
  const rejected = await guardApiRequest(req, options.policy);
  if (rejected) return rejected;

  const method = (options.method || req.method).toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD";
  const timeoutMs =
    options.timeoutMs === undefined ? DEFAULT_AI_PROXY_TIMEOUT_MS : options.timeoutMs;

  const controller = new AbortController();
  const onRequestAbort = () => controller.abort();
  req.signal.addEventListener("abort", onRequestAbort, { once: true });
  const timer =
    timeoutMs !== null ? setTimeout(() => controller.abort(), timeoutMs) : null;
  let streamOwnedByResponse = false;

  try {
    const target = resolveAiEngineUrl(upstreamPath);
    const fullUrl =
      options.includeQuery && req.nextUrl.search ? `${target}${req.nextUrl.search}` : target;

    const init: RequestInit & { duplex?: "half" } = {
      method,
      headers: buildAiUpstreamHeaders(req),
      cache: "no-store",
      redirect: "manual",
      signal: controller.signal,
    };
    if (hasBody && req.body) {
      init.body = req.body;
      init.duplex = "half";
    }

    const upstream = await fetch(fullUrl, init);
    if (
      options.mapNotFoundOrMethodNotAllowed &&
      (upstream.status === 404 || upstream.status === 405)
    ) {
      return options.mapNotFoundOrMethodNotAllowed();
    }
    if (upstream.status >= 300 && upstream.status < 400) {
      return NextResponse.json(
        { detail: "AI Engine connection failed" },
        { status: 503 },
      );
    }

    const headers = new Headers({
      "cache-control": "private, no-store",
      "content-type": upstream.headers.get("content-type") || "application/json",
    });
    for (const headerName of options.forwardHeaders ?? []) {
      const value = upstream.headers.get(headerName);
      if (value !== null) {
        headers.set(headerName, value);
      }
    }

    if (options.streamResponse) {
      for (const headerName of ["content-range", "accept-ranges", "last-modified", "etag"] as const) {
        const value = upstream.headers.get(headerName);
        if (value !== null) headers.set(headerName, value);
      }
      const encoding = upstream.headers.get("content-encoding");
      const length = upstream.headers.get("content-length");
      if (length && (!encoding || encoding === "identity")) {
        headers.set("content-length", length);
      }
      if (!upstream.body) {
        return new Response(null, { status: upstream.status, headers });
      }
      const reader = upstream.body.getReader();
      let cleanedUp = false;
      const cleanupStream = () => {
        if (cleanedUp) return;
        cleanedUp = true;
        req.signal.removeEventListener("abort", onRequestAbort);
      };
      const proxiedBody = new ReadableStream<Uint8Array>({
        async pull(streamController) {
          try {
            const { done, value } = await reader.read();
            if (done) {
              cleanupStream();
              streamController.close();
              return;
            }
            if (value) {
              streamController.enqueue(value);
            }
          } catch (streamErr) {
            cleanupStream();
            controller.abort();
            streamController.error(streamErr);
          }
        },
        async cancel() {
          cleanupStream();
          controller.abort();
          try {
            await reader.cancel();
          } catch {
            // ignore reader cancellation error
          }
        },
      });
      streamOwnedByResponse = true;
      return new Response(proxiedBody, {
        status: upstream.status,
        headers,
      });
    }

    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers,
    });
  } catch (error) {
    return NextResponse.json(
      { detail: formatProxyFailureMessage(error) },
      { status: 503 },
    );
  } finally {
    if (timer) clearTimeout(timer);
    if (!streamOwnedByResponse) {
      req.signal.removeEventListener("abort", onRequestAbort);
    }
  }
}

/**
 * Proxies a guarded GET request to the AI Engine and converts transport failures into
 * structured 503 JSON responses instead of letting Next.js rewrites emit 500.
 */
export async function proxyAiGet(
  req: NextRequest,
  upstreamPath: string,
  forwardHeaders: readonly string[] = [],
  policy: CallerAuthPolicy = AI_READ_POLICY,
): Promise<Response> {
  return proxyAiRequest(req, upstreamPath, {
    method: "GET",
    forwardHeaders,
    policy,
  });
}
