import type { NextRequest } from "next/server";
import { proxyStudioResource } from "@/lib/ai-studio-proxy";

type StudioRouteContext = { params: Promise<{ path: string[] }> };

async function proxyStudio(request: NextRequest, { params }: StudioRouteContext) {
  const { path } = await params;
  return proxyStudioResource(request, path);
}

export {
  proxyStudio as GET,
  proxyStudio as HEAD,
  proxyStudio as POST,
  proxyStudio as PATCH,
};
