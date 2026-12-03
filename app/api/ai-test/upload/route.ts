import type { NextRequest } from "next/server";
import { proxyAiRequest, UPLOAD_AI_PROXY_TIMEOUT_MS } from "@/lib/ai-proxy";
import { AI_MUTATE_POLICY } from "@/lib/server-api-auth";

export async function POST(req: NextRequest) {
  return proxyAiRequest(req, "/api/upload", {
    method: "POST",
    policy: AI_MUTATE_POLICY,
    timeoutMs: UPLOAD_AI_PROXY_TIMEOUT_MS,
  });
}
