import type { NextRequest } from "next/server";
import { proxyAiRequest, type ProxyAiRequestOptions } from "@/lib/ai-proxy";
import {
  AI_MUTATE_POLICY,
  AI_READ_POLICY,
  guardApiRequest,
} from "@/lib/server-api-auth";

type LiveRouteContext = { params: Promise<{ path: string[] }> };

function isSafeSegment(part: string): boolean {
  return /^[\w.-]+$/.test(part) && part !== "." && part !== "..";
}

function resolveLiveProxyOptions(
  method: string,
  path: string[],
): ProxyAiRequestOptions | null {
  if (method === "GET" || method === "HEAD") {
    if (path.length === 2 && path[0] === "evidence") {
      return {
        method,
        policy: AI_READ_POLICY,
        streamResponse: true,
        includeQuery: true,
      };
    }
    if (path.length === 2 && path[1] === "snapshot") {
      return {
        method,
        policy: AI_READ_POLICY,
        streamResponse: true,
        timeoutMs: 25_000,
        includeQuery: true,
      };
    }
    if (path.length === 2 && path[1] === "stats") {
      return {
        method,
        policy: AI_READ_POLICY,
        includeQuery: true,
      };
    }
    if (path.length === 2 && path[1] === "stream") {
      return {
        method,
        policy: AI_READ_POLICY,
        streamResponse: true,
        timeoutMs: null,
        includeQuery: true,
      };
    }
    return null;
  }

  if (method === "POST") {
    const isStartOrSync =
      path.length === 1 && (path[0] === "start" || path[0] === "sync");
    const isStop = path.length === 2 && path[1] === "stop";
    if (isStartOrSync || isStop) {
      return {
        method,
        policy: AI_MUTATE_POLICY,
        includeQuery: true,
      };
    }
    return null;
  }

  if (method === "PATCH") {
    if (path.length === 2 && path[1] === "config") {
      return {
        method,
        policy: AI_MUTATE_POLICY,
        includeQuery: true,
      };
    }
    return null;
  }

  return null;
}

async function handleLiveProxy(
  req: NextRequest,
  { params }: LiveRouteContext,
) {
  const { path } = await params;
  if (path.length === 0 || path.some((part) => !isSafeSegment(part))) {
    return new Response(null, { status: 404 });
  }

  const method = req.method.toUpperCase();
  const options = resolveLiveProxyOptions(method, path);
  if (!options) {
    // Luôn xác thực caller trước khi báo 404 để tránh dò endpoint khi chưa đăng nhập.
    const defaultPolicy =
      method === "GET" || method === "HEAD" ? AI_READ_POLICY : AI_MUTATE_POLICY;
    const rejected = await guardApiRequest(req, defaultPolicy);
    if (rejected) return rejected;
    return new Response(null, { status: 404 });
  }

  const upstreamPath = `/api/live/${path.map(encodeURIComponent).join("/")}`;
  return proxyAiRequest(req, upstreamPath, options);
}

export {
  handleLiveProxy as GET,
  handleLiveProxy as HEAD,
  handleLiveProxy as POST,
  handleLiveProxy as PATCH,
};
