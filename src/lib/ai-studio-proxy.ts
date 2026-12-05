import type { NextRequest } from "next/server";
import { AI_SANDBOX_POLICY, guardApiRequest } from "./server-api-auth";

const STUDIO_RESOURCES = new Set(["models", "upload", "jobs", "live"]);

function unavailable() {
  return Response.json(
    { detail: "AI Sandbox is unavailable" },
    { status: 503 },
  );
}

/**
 * Proxy request tới AI Sandbox (`/studio/api/*`) sau khi xác thực JWT + RBAC (`canAccessAiSandbox`) + CSRF.
 */
export async function proxyStudioResource(
  request: NextRequest,
  path: string[],
): Promise<Response> {
  if (
    path.length === 0 ||
    !STUDIO_RESOURCES.has(path[0]) ||
    path.some((part) => !/^[\w.-]+$/.test(part) || part === "." || part === "..")
  ) {
    return new Response(null, { status: 404 });
  }

  const rejected = await guardApiRequest(request, AI_SANDBOX_POLICY);
  if (rejected) return rejected;

  const method = request.method.toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD";
  const accessToken = request.cookies.get("accessToken")?.value?.trim();

  try {
    const configuredUrl = process.env.AI_SANDBOX_URL;
    const defaultUrl = process.env.NODE_ENV === "development" ? "http://127.0.0.1:8010" : "";
    const base = new URL(configuredUrl ?? defaultUrl);
    if (!["http:", "https:"].includes(base.protocol) || base.username || base.password) {
      return unavailable();
    }

    const upstreamUrl = new URL(`/studio/api/${path.map(encodeURIComponent).join("/")}`, base);
    upstreamUrl.search = request.nextUrl.search;

    const headers = new Headers({ "accept-encoding": "identity" });
    // test-ui/server.py (TEST_UI_ENFORCE_AUTH=true) so khớp TEST_UI_AUTH_TOKEN với `Authorization: Bearer`
    // TRƯỚC, rồi mới tới `x-test-ui-token`. Khi đã cấu hình token Sandbox thì gửi token đó và KHÔNG
    // chuyển tiếp JWT người dùng (Sandbox không dùng JWT; quyền đã kiểm ở guardApiRequest phía trên).
    // Chỉ dùng khi AI_SANDBOX_URL được đặt tường minh: upstream khi đó chắc chắn là test-ui, không phải
    // AI Engine (AI Engine cần JWT người dùng, gửi token Sandbox thay JWT sẽ bị 401).
    const sandboxToken = process.env.AI_SANDBOX_URL?.trim()
      ? process.env.AI_SANDBOX_AUTH_TOKEN?.trim()
      : undefined;
    if (sandboxToken) {
      headers.set("x-test-ui-token", sandboxToken);
    } else if (accessToken) {
      headers.set("cookie", `accessToken=${accessToken}`);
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
      signal: request.signal,
    };
    if (hasBody && request.body) {
      init.body = request.body;
      init.duplex = "half";
    }

    const upstream = await fetch(upstreamUrl, init);
    if (upstream.status >= 300 && upstream.status < 400) return unavailable();

    const responseHeaders = new Headers({ "cache-control": "private, no-store" });
    for (const name of [
      "content-type", "content-range", "accept-ranges", "last-modified", "etag", "x-live-max-sessions",
    ] as const) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    const encoding = upstream.headers.get("content-encoding");
    const length = upstream.headers.get("content-length");
    if (length && (!encoding || encoding === "identity")) responseHeaders.set("content-length", length);

    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return unavailable();
  }
}
