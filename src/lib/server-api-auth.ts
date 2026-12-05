import { NextResponse, type NextRequest } from "next/server";
import { resolveApiProxyBaseUrl } from "@/config/security";
import { isAdminRole } from "@/lib/roles";

const AUTH_TIMEOUT_MS = 1500;
const AUTH_CACHE_TTL_MS = 30_000;
const AUTH_CACHE_MAX = 200;

export interface CallerAuthPolicy {
  /** Allowed if caller holds at least one of these permissions (unless privileged role). */
  anyPermissions?: readonly string[];
  /** Allowed only if caller holds every permission in this list (unless privileged role). */
  allPermissions?: readonly string[];
  /** Permission description included in 403 reason for diagnostics. */
  requiredLabel?: string;
}

export const AI_READ_POLICY: CallerAuthPolicy = {
  anyPermissions: [
    "PPE_CAMERA_READ",
    "PPE_CAMERA_MANAGE",
    "PPE_MODEL_READ",
    "PPE_MODEL_MANAGE",
    "PPE_AI_METRICS_READ",
  ],
  requiredLabel: "PPE_CAMERA_READ or PPE_MODEL_READ",
};

export const AI_MUTATE_POLICY: CallerAuthPolicy = {
  anyPermissions: ["PPE_CAMERA_MANAGE", "PPE_MODEL_MANAGE", "SYSTEM_CONFIG_MANAGE"],
  requiredLabel: "PPE_CAMERA_MANAGE or PPE_MODEL_MANAGE",
};

export const LIVE_CONFIG_READ_POLICY: CallerAuthPolicy = {
  anyPermissions: [
    "SYSTEM_CONFIG_READ",
    "SYSTEM_CONFIG_MANAGE",
    "PPE_CAMERA_READ",
    "PPE_MODEL_READ",
    "PPE_MODEL_MANAGE",
    "PPE_AI_METRICS_READ",
  ],
  requiredLabel: "SYSTEM_CONFIG_READ or PPE_CAMERA_READ",
};

export const LIVE_CONFIG_MANAGE_POLICY: CallerAuthPolicy = {
  anyPermissions: ["SYSTEM_CONFIG_MANAGE", "PPE_MODEL_MANAGE"],
  requiredLabel: "SYSTEM_CONFIG_MANAGE or PPE_MODEL_MANAGE",
};

export const AI_SANDBOX_POLICY: CallerAuthPolicy = {
  allPermissions: ["PPE_AI_METRICS_READ", "PPE_MODEL_MANAGE"],
  requiredLabel: "PPE_AI_METRICS_READ & PPE_MODEL_MANAGE",
};

type CachedIdentity =
  | { ok: true; role: string; permissions: string[]; isActive: boolean }
  | { ok: false; status: 401; reason: string };

export type CallerAuthResult =
  | { ok: true; role: string; permissions: string[] }
  | { ok: false; status: 401 | 403 | 503; reason: string };

const authCache = new Map<string, { result: CachedIdentity; expiresAt: number }>();

function resolveIdentityBaseUrl(): string {
  const apiProxyBase = resolveApiProxyBaseUrl();
  return (
    process.env.IDENTITY_INTERNAL_URL ||
    process.env.API_INTERNAL_BASE_URL ||
    (apiProxyBase ? `${apiProxyBase}/api/v1` : undefined) ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "http://127.0.0.1:80/api/v1"
  ).replace(/\/+$/, "");
}

async function cacheKeyFor(credential: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(credential),
  );
  return Buffer.from(digest).toString("hex");
}

function rememberIdentity(key: string, result: CachedIdentity) {
  if (authCache.size >= AUTH_CACHE_MAX) {
    const now = Date.now();
    for (const [k, v] of authCache) if (v.expiresAt <= now) authCache.delete(k);
    if (authCache.size >= AUTH_CACHE_MAX) authCache.clear();
  }
  authCache.set(key, { result, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
}

/** Chỉ dùng cho unit test: xóa bộ nhớ đệm xác thực giữa các ca kiểm thử. */
export function __resetApiAuthCache() {
  authCache.clear();
}

async function verifyCallerIdentity(
  req: NextRequest,
): Promise<CachedIdentity | { ok: false; status: 403 | 503; reason: string }> {
  const accessCookie = req.cookies.get("accessToken")?.value?.trim();
  const authHeader = req.headers.get("authorization")?.trim();
  if (!accessCookie && !authHeader) {
    return { ok: false, status: 401, reason: "Unauthorized" };
  }

  // Chỉ chuyển tiếp đúng thông tin xác thực, không đẩy refreshToken hoặc cookie khác.
  const headers: Record<string, string> = { accept: "application/json" };
  if (accessCookie) headers.cookie = `accessToken=${accessCookie}`;
  if (authHeader) headers.authorization = authHeader;

  const key = await cacheKeyFor(`${accessCookie ?? ""}|${authHeader ?? ""}`);
  const cached = authCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.result;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);
  try {
    const response = await fetch(`${resolveIdentityBaseUrl()}/auth/me`, {
      method: "GET",
      cache: "no-store",
      headers,
      signal: controller.signal,
    });
    if (response.status === 401) {
      const result: CachedIdentity = { ok: false, status: 401, reason: "Unauthorized" };
      rememberIdentity(key, result);
      return result;
    }
    // 403: phiên hợp lệ nhưng bị chặn (gateway/WAF, hoặc identity bản cũ chặn /auth/me khi
    // mustChangePassword). Trả đúng 403 thay vì 503 để không hiểu nhầm là dịch vụ chết.
    // Không lưu cache: quyền có thể thay đổi ngay sau khi người dùng đổi mật khẩu.
    if (response.status === 403) {
      return { ok: false, status: 403, reason: "Forbidden" };
    }
    if (!response.ok) {
      return { ok: false, status: 503, reason: `Auth check failed (HTTP ${response.status})` };
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { ok: false, status: 503, reason: "Auth check failed (invalid response)" };
    }

    // BE bọc phản hồi dạng { success, data }; vẫn chấp nhận MeDto trần.
    const envelope = body as { success?: unknown; data?: unknown } | null;
    const me = (
      envelope && typeof envelope === "object" && "success" in envelope
        ? envelope.success === true ? envelope.data : null
        : envelope
    ) as { role?: unknown; permissions?: unknown; isActive?: unknown } | null;
    if (!me || typeof me !== "object") {
      return { ok: false, status: 503, reason: "Auth check failed (invalid response)" };
    }

    const role = typeof me.role === "string" ? me.role : "";
    const permissions = Array.isArray(me.permissions)
      ? me.permissions.filter((p): p is string => typeof p === "string")
      : [];
    const result: CachedIdentity = {
      ok: true,
      role,
      permissions,
      isActive: me.isActive !== false,
    };
    rememberIdentity(key, result);
    return result;
  } catch (error) {
    const timedOut = (error as { name?: string })?.name === "AbortError";
    return {
      ok: false,
      status: 503,
      reason: timedOut ? "Auth check timed out" : "Auth service unreachable",
    };
  } finally {
    clearTimeout(timer);
  }
}

function hasRequiredPermissions(
  role: string,
  permissions: readonly string[],
  policy?: CallerAuthPolicy,
): boolean {
  if (isAdminRole(role)) return true;
  if (policy?.allPermissions?.length) {
    return policy.allPermissions.every((perm) => permissions.includes(perm));
  }
  if (policy?.anyPermissions?.length) {
    return policy.anyPermissions.some((perm) => permissions.includes(perm));
  }
  return true;
}

/**
 * Xác thực JWT/session thật qua identity-service (/auth/me) và kiểm tra quyền RBAC.
 */
export async function verifyApiCaller(
  req: NextRequest,
  policy?: CallerAuthPolicy,
): Promise<CallerAuthResult> {
  const identity = await verifyCallerIdentity(req);
  if (!identity.ok) return identity;

  if (!identity.isActive) {
    return { ok: false, status: 403, reason: "Forbidden (account inactive)" };
  }

  if (!hasRequiredPermissions(identity.role, identity.permissions, policy)) {
    const label = policy?.requiredLabel || "required permission";
    return { ok: false, status: 403, reason: `Forbidden (requires ${label})` };
  }

  return { ok: true, role: identity.role, permissions: identity.permissions };
}

/**
 * Chặn request thay đổi trạng thái (POST/PUT/PATCH/DELETE) đến từ origin khác hoặc cross-site.
 */
export function checkSameOriginCsrf(
  req: NextRequest,
): { ok: true } | { ok: false; status: 403; reason: string } {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return { ok: true };
  }

  const fetchSite = req.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite === "cross-site" || fetchSite === "same-site") {
    return { ok: false, status: 403, reason: "Forbidden (cross-site request)" };
  }

  const origin = req.headers.get("origin")?.trim();
  if (origin && origin !== req.nextUrl.origin) {
    return { ok: false, status: 403, reason: "Forbidden (cross-origin request)" };
  }

  return { ok: true };
}

/**
 * Guard tổng hợp cho Route Handler: xác thực JWT + RBAC rồi kiểm tra CSRF cho mutating methods.
 * Trả về `NextResponse` lỗi nếu bị từ chối, hoặc `null` nếu hợp lệ.
 */
export async function guardApiRequest(
  req: NextRequest,
  policy?: CallerAuthPolicy,
): Promise<NextResponse | null> {
  const auth = await verifyApiCaller(req, policy);
  if (!auth.ok) {
    return NextResponse.json({ detail: auth.reason }, { status: auth.status });
  }

  const csrf = checkSameOriginCsrf(req);
  if (!csrf.ok) {
    return NextResponse.json({ detail: csrf.reason }, { status: csrf.status });
  }

  return null;
}
