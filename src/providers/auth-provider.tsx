"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AuthContext, type AuthStatus } from "@/contexts/AuthContext";
import type { MeDto } from "@/types/auth.types";
import { authService } from "@/services/auth.service";
import { ApiError, ensureFreshAccessToken, purgeSessionCookies } from "@/lib/axios";
import { decodeJwtPayload } from "@/lib/jwt";
import { getAccessTokenScope, tokenStore } from "@/lib/token";
import { isAdminRole } from "@/lib/roles";
import { queryClient } from "@/lib/query-client";
import { eventBus } from "@/lib/event-bus";
import { authKeys } from "@/hooks/auth/auth.query-keys";
import {
  clearLoginPersistence,
  hasStaleSessionTrace,
  isRememberMe,
  recordActivity,
  shouldRestoreSession,
} from "@/lib/session-manager";
import { markSkipNextOnce } from "@/lib/safe-redirect";
import { matchesRoutePrefix, PROTECTED_AUTH_PREFIXES } from "@/config/routes";

/** Khoảng chờ trước khi thử khôi phục phiên lại sau lỗi tạm thời (mất mạng, 5xx, 429) */
const RESTORE_RETRY_MS = 10_000;

/**
 * Khoảng tối thiểu giữa 2 lần đồng bộ GET /auth/me khi chuyển tab/cửa sổ: focus và
 * visibilitychange bắn liên tục khi người dùng chuyển qua lại, mỗi lần đều gọi BE.
 */
export const FOCUS_SYNC_COOLDOWN_MS = 30_000;

function haveSameItems(a: readonly string[], b: readonly string[]): boolean {
  const setA = new Set(a);
  const setB = new Set(b);
  return setA.size === setB.size && [...setB].every((item) => setA.has(item));
}

/**
 * JWT đang dùng có còn khớp với GET /auth/me không. Các service vệ tinh (site, camera,
 * incident, media…) kiểm tra quyền và công trường theo claim trong JWT, nên lệch ở bất kỳ
 * trường nào cũng phải refresh, nếu không UI mở nút mà API trả 403.
 * ADMIN: JWT luôn mang toàn bộ quyền còn /auth/me trả quyền theo role → không so quyền.
 */
function isTokenInSync(me: MeDto): boolean {
  const scope = getAccessTokenScope();
  return (
    scope !== null &&
    scope.id === me.id &&
    scope.role === me.role &&
    scope.mustChangePassword === Boolean(me.mustChangePassword) &&
    haveSameItems(scope.siteIds, me.siteIds ?? []) &&
    (isAdminRole(me.role) || haveSameItems(scope.permissions, me.permissions ?? []))
  );
}

interface AccessTokenClaims {
  id?: unknown;
  email?: unknown;
  role?: unknown;
  roleId?: unknown;
  siteId?: unknown;
  siteIds?: unknown;
  permissions?: unknown;
  mustChangePassword?: unknown;
}

const asString = (value: unknown): string | null => (typeof value === "string" ? value : null);
const asStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

/**
 * GET /auth/me trả 403 FORBIDDEN khi tài khoản đang bị ép đổi mật khẩu
 * (BE bản cũ chặn cả /auth/me — SEC-16). Phiên vẫn hợp lệ: thay vì xóa phiên và
 * đá về /login (deadlock — không bao giờ đổi được mật khẩu), dựng user tối thiểu
 * từ claim của access token (BE ký kèm mustChangePassword) để guard đưa người
 * dùng tới /change-password. Trả null nếu token không mang cờ này.
 */
async function resolveMustChangePasswordUser(): Promise<MeDto | null> {
  if (!tokenStore.getAccessToken()) {
    const refreshed = await ensureFreshAccessToken();
    if (!refreshed) return null;
  }
  const claims = decodeJwtPayload<AccessTokenClaims>(tokenStore.getAccessToken());
  if (!claims || claims.mustChangePassword !== true) return null;
  const id = asString(claims.id);
  const role = asString(claims.role);
  if (!id || !role) return null;
  const siteIds = asStringArray(claims.siteIds);
  return {
    id,
    email: asString(claims.email),
    fullName: null,
    avatarUrl: null,
    phoneNumber: null,
    role,
    roleId: asString(claims.roleId) ?? "",
    siteId: asString(claims.siteId) ?? siteIds[0] ?? null,
    siteIds,
    permissions: asStringArray(claims.permissions),
    isActive: true,
    twoFactorEnabled: false,
    mustChangePassword: true,
    createdAt: "",
  };
}

const SITE_STORAGE_KEY = "ppe_site";

/**
 * Xóa lựa chọn công trường lưu trong localStorage để tránh rò rỉ giữa các phiên hoặc tài khoản.
 */
export function clearStoredSiteSelection(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SITE_STORAGE_KEY);
  } catch {
    // Bỏ qua nếu storage không khả dụng
  }
}

function clearLocalSessionArtifacts(): void {
  tokenStore.clear();
  queryClient.clear();
  clearLoginPersistence();
  clearStoredSiteSelection();
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<MeDto | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const lastFocusSyncAtRef = useRef(0);

  // setUser phải đồng bộ CẢ status — nếu chỉ set user, status vẫn
  // "unauthenticated" (sau lần thăm dò 401 đầu) và guard redirect nhầm.
  const updateUser = useCallback((u: MeDto | null) => {
    setUser((prev) => {
      if (prev && u && prev.id !== u.id) {
        clearStoredSiteSelection();
      }
      return u;
    });
    setStatus(u ? "authenticated" : "unauthenticated");
  }, []);

  const clearClientSession = useCallback(() => {
    clearLocalSessionArtifacts();
    setUser(null);
    setStatus("unauthenticated");
  }, []);

  const handleSessionExpired = useCallback(() => {
    clearClientSession();
    // Purge cookie httpOnly: BE không tự clear khi refresh fail, cookie cũ
    // sẽ khiến proxy bounce /login → / → /login mỗi lần tải trang.
    // Chỉ gọi ở đây (event = refresh bị BE từ chối thật sự), KHÔNG gọi ở
    // restore fail do lỗi mạng — session vẫn còn hiệu lực, F5 sau sẽ phục hồi.
    void purgeSessionCookies();
  }, [clearClientSession]);

  const logout = useCallback(async () => {
    markSkipNextOnce();
    await queryClient.cancelQueries();
    let loggedOutOnServer = false;
    try {
      await authService.logout({
        refreshToken: tokenStore.getRefreshToken() ?? undefined,
      });
      loggedOutOnServer = true;
    } catch {
      // Phiên đã hết ở server — vẫn phải dọn sạch phía client
    } finally {
      clearClientSession();
      if (!loggedOutOnServer) {
        await purgeSessionCookies();
      }
      if (
        typeof window !== "undefined" &&
        typeof navigator !== "undefined" &&
        !navigator.userAgent.toLowerCase().includes("jsdom") &&
        matchesRoutePrefix(window.location.pathname, PROTECTED_AUTH_PREFIXES)
      ) {
        window.location.replace("/login");
      }
    }
  }, [clearClientSession]);

  // Khôi phục phiên: memory trống sau reload nhưng cookie httpOnly vẫn sống.
  // fetchQuery qua react-query để dedup với useMe (Bước 6) và Strict Mode.
  useEffect(() => {
    let cancelled = false;
    let sessionExpiredDuringRestore = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const unsubscribe = eventBus.on("auth:session-expired", () => {
      sessionExpiredDuringRestore = true;
      if (retryTimer) clearTimeout(retryTimer);
      handleSessionExpired();
    });

    async function restoreSession() {
      // Kiểm tra tính năng Ghi nhớ đăng nhập:
      // Nếu không tích "Ghi nhớ đăng nhập" và phiên làm việc trước đó đã kết thúc
      // thì không tự động phục hồi phiên; chỉ purge cookie khi thực sự có dấu vết phiên cũ.
      if (!shouldRestoreSession()) {
        const shouldPurgeCookies = hasStaleSessionTrace();
        if (!cancelled) {
          clearLocalSessionArtifacts();
          setUser(null);
          if (shouldPurgeCookies) {
            await purgeSessionCookies();
          }
          if (!cancelled) {
            setStatus("unauthenticated");
          }
        }
        return;
      }

      try {
        const me = await queryClient.fetchQuery({
          queryKey: authKeys.me(),
          queryFn: () => authService.getMe(),
        });
        // Chỉ làm mới JWT khi claim lệch với DB (GET /auth/me) hoặc chưa biết claim
        if (!isTokenInSync(me)) {
          const refreshed = await ensureFreshAccessToken();
          // Nếu POST /auth/refresh thất bại (ví dụ refreshToken đã hết hạn hoặc bị thu hồi),
          // tuyệt đối KHÔNG được setStatus("authenticated") ghi đè lên trạng thái đã hết hạn,
          // tránh gây vòng lặp vô hạn /login -> / -> /dashboard -> /login với proxy.ts.
          // Lỗi tạm thời (429/5xx/mất mạng) thì giữ phiên: access token trong cookie vừa
          // được GET /auth/me xác nhận là còn hiệu lực.
          if (!refreshed && sessionExpiredDuringRestore) {
            await purgeSessionCookies();
            return;
          }
        }
        if (!cancelled && !sessionExpiredDuringRestore) {
          setUser(me);
          setStatus("authenticated");
          recordActivity();
        }
      } catch (error) {
        // 403 + mustChangePassword: phiên còn sống, chỉ bị giới hạn → giữ phiên
        if (
          error instanceof ApiError &&
          error.status === 403 &&
          !cancelled &&
          !sessionExpiredDuringRestore
        ) {
          const restricted = await resolveMustChangePasswordUser().catch(() => null);
          if (restricted && !cancelled && !sessionExpiredDuringRestore) {
            queryClient.setQueryData(authKeys.me(), restricted);
            setUser(restricted);
            setStatus("authenticated");
            recordActivity();
            return;
          }
        }
        // 401 + refresh fail: interceptor đã clear token + phát auth:session-expired.
        // Lỗi mạng/5xx cũng rơi vào đây — chỉ xóa persistence & cookie khi phiên bị BE từ chối (401/403).
        if (!cancelled) {
          tokenStore.clear();
          setUser(null);
          const status = error instanceof ApiError ? error.status : undefined;
          const transient =
            error instanceof ApiError &&
            (error.sessionUncertain || status === 0 || status === 429 || error.status >= 500);
          const rejected = !transient && (status === 401 || status === 403);
          if (rejected) {
            clearLocalSessionArtifacts();
            await purgeSessionCookies();
          }
          if (!cancelled) {
            if (transient && !sessionExpiredDuringRestore) {
              // Phiên còn sống nhưng BE tạm không trả lời → giữ "loading" và tự khôi phục.
              // KHÔNG chuyển "unauthenticated": guard sẽ đẩy sang /login trong khi cookie phiên
              // vẫn còn, proxy.ts lại đẩy ngược về "/" → vòng lặp /dashboard ↔ /login.
              setStatus("loading");
              retryTimer = setTimeout(() => void restoreSession(), RESTORE_RETRY_MS);
            } else {
              setStatus("unauthenticated");
            }
          }
        }
      }
    }

    void restoreSession();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      unsubscribe();
    };
  }, [handleSessionExpired]);

  // Tự động đồng bộ lại phạm vi công trường (siteIds) và làm mới JWT khi người dùng chuyển tab/cửa sổ
  useEffect(() => {
    if (status !== "authenticated") return;
    let syncing = false;

    const handleVisibilityOrFocus = async () => {
      if (document.visibilityState === "hidden" || syncing) return;
      const now = Date.now();
      if (now - lastFocusSyncAtRef.current < FOCUS_SYNC_COOLDOWN_MS) return;
      lastFocusSyncAtRef.current = now;
      syncing = true;
      try {
        const me = await authService.getMe();
        queryClient.setQueryData(authKeys.me(), me);
        const tokenStale = !isTokenInSync(me);
        const userChanged =
          user?.role !== me.role ||
          !haveSameItems(user?.siteIds ?? [], me.siteIds ?? []) ||
          !haveSameItems(user?.permissions ?? [], me.permissions ?? []);

        if (tokenStale && !(await ensureFreshAccessToken())) {
          return;
        }
        if (tokenStale || userChanged) {
          setUser(me);
          void queryClient.invalidateQueries();
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời khi focus tab
      } finally {
        syncing = false;
      }
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    return () => {
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [status, user?.siteIds, user?.role, user?.permissions]);

  // Khi đang đăng nhập và không bật "Ghi nhớ đăng nhập", duy trì timestamp hoạt động
  useEffect(() => {
    if (status !== "authenticated" || isRememberMe()) return;

    const timer = setInterval(() => {
      recordActivity();
    }, 5000);

    const handleUserActivity = () => {
      recordActivity();
    };

    window.addEventListener("pointerdown", handleUserActivity, { passive: true });
    window.addEventListener("keydown", handleUserActivity, { passive: true });

    return () => {
      clearInterval(timer);
      window.removeEventListener("pointerdown", handleUserActivity);
      window.removeEventListener("keydown", handleUserActivity);
    };
  }, [status]);

  return (
    <AuthContext.Provider value={{ user, status, setUser: updateUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
