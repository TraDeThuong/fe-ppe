import "client-only";

import { decodeJwtPayload } from "@/lib/jwt";

/**
 * Token sống trong memory vì cookie httpOnly không đọc được từ JS.
 * refreshToken ở đây LUÔN là bản mới nhất sau mỗi lần rotation —
 * gửi lại bản cũ sẽ khiến backend revoke TOÀN BỘ session của user.
 *
 * Sau reload trang, memory trống nhưng cookie vẫn hoạt động;
 * AuthContext gọi GET /auth/me để phục hồi phiên.
 */
let accessToken: string | null = null;
let refreshToken: string | null = null;
let tokenGeneration = 0;

/**
 * Phạm vi (không bí mật) của access token gần nhất mà trình duyệt đã nhận. Sau F5 bộ nhớ
 * trống và cookie httpOnly không đọc được, nên đây là cách duy nhất để biết JWT trong cookie
 * có còn khớp với GET /auth/me hay không mà KHÔNG phải gọi /auth/refresh mỗi lần tải trang
 * (BE giới hạn 30 lần/15 phút/IP cho nhóm /auth và xoay vòng refresh token mỗi lần gọi).
 */
const TOKEN_SCOPE_STORAGE_KEY = "ppe_token_scope";

export interface TokenScope {
  id: string;
  role: string;
  siteIds: string[];
  permissions: string[];
  mustChangePassword: boolean;
}

const toStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

function toTokenScope(claims: Record<string, unknown> | null): TokenScope | null {
  if (!claims || typeof claims.id !== "string" || typeof claims.role !== "string") return null;
  return {
    id: claims.id,
    role: claims.role,
    siteIds: toStringArray(claims.siteIds),
    permissions: toStringArray(claims.permissions),
    mustChangePassword: claims.mustChangePassword === true,
  };
}

function persistTokenScope(scope: TokenScope | null): void {
  if (typeof window === "undefined") return;
  try {
    if (scope) window.localStorage.setItem(TOKEN_SCOPE_STORAGE_KEY, JSON.stringify(scope));
    else window.localStorage.removeItem(TOKEN_SCOPE_STORAGE_KEY);
  } catch {
    // Storage không khả dụng (private mode) → lần tải sau sẽ refresh như cũ
  }
}

/** Phạm vi của JWT đang dùng: ưu tiên token trong bộ nhớ, sau F5 thì lấy bản đã ghi nhớ. */
export function getAccessTokenScope(): TokenScope | null {
  if (accessToken) return toTokenScope(decodeJwtPayload(accessToken));
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(TOKEN_SCOPE_STORAGE_KEY);
    return raw ? toTokenScope(JSON.parse(raw) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * SiteIds trong JWT đang dùng (phát hiện trường hợp user vừa được Admin phân công thêm
 * công trường ở DB nhưng access token cũ vẫn chứa siteIds cũ).
 */
export function getAccessTokenSiteIds(): string[] | null {
  if (!accessToken) return getAccessTokenScope()?.siteIds ?? null;
  const payload = decodeJwtPayload<{ siteIds?: unknown; siteId?: unknown }>(accessToken);
  if (!payload) return null;
  if (Array.isArray(payload.siteIds)) return toStringArray(payload.siteIds);
  return typeof payload.siteId === "string" && payload.siteId ? [payload.siteId] : [];
}

export const tokenStore = {
  getAccessToken: () => accessToken,
  getRefreshToken: () => refreshToken,
  getTokenGeneration: () => tokenGeneration,
  /** Gọi NGAY khi login/refresh thành công, trước khi retry bất kỳ request nào */
  setTokens: (access: string, refresh: string) => {
    accessToken = access;
    refreshToken = refresh;
    tokenGeneration += 1;
    persistTokenScope(toTokenScope(decodeJwtPayload(access)));
  },
  /**
   * Bỏ token trong bộ nhớ của tab này nhưng GIỮ phạm vi đã ghi nhớ (dùng chung mọi tab).
   * Dùng khi tab khác vừa xoay vòng token: bản trong bộ nhớ đã cũ, cookie httpOnly mới là
   * bản đúng và mọi service BE đều ưu tiên cookie hơn header Authorization.
   */
  dropInMemory: () => {
    accessToken = null;
    refreshToken = null;
    tokenGeneration += 1;
  },
  clear: () => {
    accessToken = null;
    refreshToken = null;
    tokenGeneration += 1;
    persistTokenScope(null);
  },
};
