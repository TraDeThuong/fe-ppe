import type { NextRequest } from "next/server";
import { __resetApiAuthCache, verifyApiCaller } from "./server-api-auth";

const PROBE_POLICY = {
  anyPermissions: ["SYSTEM_CONFIG_READ"],
  requiredLabel: "SYSTEM_CONFIG_READ",
} as const;

export type ProbeAuthResult =
  | { ok: true }
  | { ok: false; status: 401 | 403 | 503; reason: string };

/** Chỉ dùng cho test: xóa bộ nhớ đệm xác thực giữa các ca. */
export function __resetProbeAuthCache() {
  __resetApiAuthCache();
}

export async function verifyProbeCaller(req: NextRequest): Promise<ProbeAuthResult> {
  const result = await verifyApiCaller(req, PROBE_POLICY);
  if (!result.ok) return result;
  return { ok: true };
}
