import type { NextRequest } from "next/server";
import { proxyStudioResource } from "@/lib/ai-studio-proxy";

async function handleJobsIndex(request: NextRequest) {
  return proxyStudioResource(request, ["jobs"]);
}

export { handleJobsIndex as GET, handleJobsIndex as HEAD };
