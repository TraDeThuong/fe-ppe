import type { NextRequest } from "next/server";
import { proxyAiRequest } from "@/lib/ai-proxy";
import { AI_READ_POLICY } from "@/lib/server-api-auth";

type EvidenceRouteContext = { params: Promise<{ filename: string }> };

function isSafeSegment(value: string): boolean {
  return /^[\w.-]+$/.test(value) && value !== "." && value !== "..";
}

async function handleEvidence(
  req: NextRequest,
  { params }: EvidenceRouteContext,
) {
  const { filename } = await params;
  if (!isSafeSegment(filename)) {
    return new Response(null, { status: 404 });
  }

  return proxyAiRequest(
    req,
    `/api/live/evidence/${encodeURIComponent(filename)}`,
    {
      policy: AI_READ_POLICY,
      streamResponse: true,
      includeQuery: true,
    },
  );
}

export { handleEvidence as GET, handleEvidence as HEAD };
