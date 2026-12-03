import type { NextRequest } from "next/server";
import { proxyStudioResource } from "@/lib/ai-studio-proxy";

type JobsRouteContext = { params: Promise<{ path: string[] }> };

async function handleJobs(request: NextRequest, { params }: JobsRouteContext) {
  const { path } = await params;
  return proxyStudioResource(request, ["jobs", ...path]);
}

export {
  handleJobs as GET,
  handleJobs as HEAD,
  handleJobs as POST,
  handleJobs as PATCH,
};
