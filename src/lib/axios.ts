import "client-only";

import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from "axios";

import { env } from "@/config/env";
import { eventBus } from "@/lib/event-bus";
import { pickLocaleText } from "@/lib/i18n-runtime";
import { toast } from "@/lib/toast";
import { tokenStore } from "@/lib/token";
import { ErrorCode, type ApiErrorBody } from "@/types/common";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly errors?: ApiErrorBody["errors"];
  readonly retryAfter?: number;
  /**
   * true khi 401 đến từ việc refresh tạm thời thất bại (429, mất mạng, 5xx) —
   * phiên có thể vẫn còn hiệu lực nên KHÔNG được coi là đã bị BE từ chối.
   */
  sessionUncertain = false;

  constructor(
    status: number,
    code: string,
    message: string,
    errors?: ApiErrorBody["errors"],
    retryAfter?: number,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.errors = errors;
    this.retryAfter = retryAfter;
  }
}

/** AuthContext lắng nghe sự kiện này để reset trạng thái và đưa user về /login */
export const AUTH_SESSION_EXPIRED_EVENT = "auth:session-expired";

type RetryableConfig = InternalAxiosRequestConfig & {
  _retry?: boolean;
  _tokenGeneration?: number;
  suppressToast?: boolean;
};

/**
 * Thời gian chờ cho thao tác nặng (tải tệp lên/xuống, xuất báo cáo, xử lý hàng loạt ≤ 100 mục).
 * Mặc định 15s sẽ hủy request trên mạng di động yếu dù BE vẫn đang xử lý và hoàn tất.
 */
export const LONG_REQUEST_TIMEOUT_MS = 120_000;

/** Các endpoint đăng nhập không được trigger refresh khi 401 */
const REFRESH_EXEMPT_PATHS = ["/auth/login", "/auth/refresh", "/auth/2fa/verify", "/auth/google"];

// ── Refresh single-flight ──────────────────────────────────────────────
// Backend có refresh token rotation: mỗi lần refresh, token cũ bị xóa khỏi DB.
// 2 request refresh song song → 1 cái bị TOKEN_INVALID (reuse) → backend revoke
// TOÀN BỘ session. Vì vậy mọi request 401 phải chờ CHUNG 1 promise này.

let refreshPromise: Promise<boolean> | null = null;

/** Instance trần (không interceptor) để gọi refresh/purge — tránh đệ quy vô hạn và toast thừa */
export const refreshClient = axios.create({ baseURL: env.apiBaseUrl, withCredentials: true, timeout: 15000 });

let purgePromise: Promise<void> | null = null;

/**
 * Xóa cookie httpOnly (accessToken/refreshToken) khi session hết hạn thật sự.
 * BE không tự clear cookie khi refresh bị từ chối — nếu để cookie cũ, proxy
 * (lớp 1) thấy cookie và bounce /login → / → /login mỗi lần tải trang.
 * Gọi bằng client trần để không kích hoạt refresh loop và không toast.
 * Dùng single-flight để tránh gửi trùng khi React Strict Mode double-mount.
 */
export function purgeSessionCookies(): Promise<void> {
  if (!purgePromise) {
    purgePromise = refreshClient
      .post("/auth/logout", {})
      .then(
        () => undefined,
        () => undefined,
      )
      .finally(() => {
        purgePromise = null;
      });
  }
  return purgePromise;
}

/** Chỉ các mã này nghĩa là BE thực sự từ chối refresh token (429/408/404/5xx là lỗi tạm thời) */
const REFRESH_REJECTED_STATUSES = new Set([400, 401, 403, 422]);

let lastRefreshRejected = false;

/**
 * Mốc refresh thành công gần nhất, dùng chung giữa các tab qua localStorage. Tab xếp hàng sau
 * trong navigator.locks thấy tab trước vừa refresh thì không gọi POST /auth/refresh nữa
 * (BE giới hạn nhóm /auth theo IP: N tab hết hạn cùng lúc sẽ đốt N lượt).
 */
export const LAST_REFRESH_AT_KEY = "ppe_last_refresh_at";
const RECENT_REFRESH_WINDOW_MS = 5_000;

function readLastRefreshAt(): number {
  if (typeof window === "undefined") return 0;
  try {
    const value = Number(window.localStorage.getItem(LAST_REFRESH_AT_KEY));
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

/** Mốc do chính tab này ghi, để không tự coi lần refresh của mình là "tab khác vừa refresh". */
let ownLastRefreshAt = 0;

function writeLastRefreshAt(at: number): void {
  ownLastRefreshAt = at;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LAST_REFRESH_AT_KEY, String(at));
  } catch {
    // Storage không khả dụng → tab sau sẽ refresh như cũ
  }
}

async function doRefresh(): Promise<boolean> {
  lastRefreshRejected = false;
  try {
    const { data: body } = await refreshClient.post<{
      success: boolean;
      data?: { accessToken: string; refreshToken: string };
    }>(
      "/auth/refresh",
      // KHÔNG gửi refreshToken trong body: BE ưu tiên body hơn cookie, mà bản trong bộ nhớ
      // của tab này có thể đã bị tab khác xoay vòng → BE coi là dùng lại token và thu hồi
      // TOÀN BỘ phiên. Cookie httpOnly luôn là bản mới nhất, dùng chung mọi tab.
      {},
    );
    const tokens = body.data;
    if (!tokens?.accessToken || !tokens?.refreshToken) return false;
    tokenStore.setTokens(tokens.accessToken, tokens.refreshToken);
    writeLastRefreshAt(Date.now());
    return true;
  } catch (error) {
    // Mất mạng, 429 hoặc lỗi 5xx gateway chỉ là lỗi tạm thời — giữ phiên để lần sau phục hồi.
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    if (status !== undefined && REFRESH_REJECTED_STATUSES.has(status)) {
      lastRefreshRejected = true;
      tokenStore.clear();
      eventBus.emit(AUTH_SESSION_EXPIRED_EVENT);
    }
    return false;
  }
}

function tryReuseOtherTabRefresh(requestedAt: number): boolean {
  const lastRefreshAt = readLastRefreshAt();
  const refreshedByOtherTab =
    lastRefreshAt > 0 &&
    lastRefreshAt !== ownLastRefreshAt &&
    (lastRefreshAt >= requestedAt || Date.now() - lastRefreshAt < RECENT_REFRESH_WINDOW_MS);
  if (refreshedByOtherTab) {
    // Cookie httpOnly đã mang token mới (dùng chung mọi tab). Bỏ bản cũ trong bộ nhớ để
    // request retry chỉ dựa vào cookie, không gửi lại header Authorization đã hết hạn.
    tokenStore.dropInMemory();
    return true;
  }
  return false;
}

/** Xếp hàng refresh giữa các tab: 2 tab gửi cùng 1 refresh token cũng bị BE coi là dùng lại. */
async function refreshAcrossTabs(): Promise<boolean> {
  const requestedAt = Date.now();
  // navigator.locks chỉ có ở secure context (HTTPS hoặc localhost)
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (!locks) {
    return tryReuseOtherTabRefresh(requestedAt) ? true : doRefresh();
  }
  return await locks.request("ppe-auth-refresh", () => {
    if (tryReuseOtherTabRefresh(requestedAt)) return true;
    return doRefresh();
  });
}

function refreshTokens(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = refreshAcrossTabs().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

/** Dùng chung cơ chế single-flight refresh token cho các client fetch ngoài Axios (vd: aiTestService). */
export function ensureFreshAccessToken(): Promise<boolean> {
  return refreshTokens();
}

// ── Helper ─────────────────────────────────────────────────────────────

function parseRetryAfter(value: unknown): number | undefined {
  if (typeof value === "string" && /^\d+$/.test(value)) {
    const seconds = Number(value);
    return Number.isFinite(seconds) ? seconds : undefined;
  }
  return undefined;
}

/** Trích xuất Bearer token đã gửi kèm trong config headers (hỗ trợ cả AxiosHeaders lẫn plain object) */
export function extractBearerToken(
  headers: InternalAxiosRequestConfig["headers"] | undefined,
): string {
  if (!headers) return "";
  const raw =
    typeof headers.get === "function"
      ? headers.get("Authorization")
      : (headers as Record<string, unknown>).Authorization ??
        (headers as Record<string, unknown>).authorization;
  if (typeof raw !== "string") return "";
  return raw.replace(/^Bearer\s+/i, "").trim();
}

/**
 * Nếu token trong tokenStore đã được một request khác làm mới sau khi request này
 * được gửi đi (hoặc token gửi đi cũ hơn token hiện tại), trả về access token mới
 * để retry ngay mà không gọi lại POST /auth/refresh.
 */
export function shouldRetryWithFreshToken(config: RetryableConfig): string | null {
  const currentToken = tokenStore.getAccessToken();
  if (!currentToken) return null;

  const sentToken = extractBearerToken(config.headers);
  if (sentToken && currentToken !== sentToken) {
    return currentToken;
  }

  if (
    config._tokenGeneration !== undefined &&
    config._tokenGeneration !== tokenStore.getTokenGeneration()
  ) {
    return currentToken;
  }

  return null;
}

/** Chỉ toast lỗi kỹ thuật/toàn cục ở interceptor; lỗi nghiệp vụ để mutation tự toast */
function shouldGlobalToast(status: number, code: string): boolean {
  if (status === 0) return true; // mất kết nối
  if (status >= 500) return true;
  if (status === 429 && code === ErrorCode.RATE_LIMIT_EXCEEDED) return true;
  return false;
}

const RATE_LIMIT_TOAST_COOLDOWN_MS = 15_000;
let lastRateLimitToastAt = 0;

function formatRateLimitMessage(retryAfter?: number): string {
  if (retryAfter && retryAfter > 0) {
    return pickLocaleText(
      `Hệ thống đang nhận quá nhiều yêu cầu. Vui lòng thử lại sau ${retryAfter} giây.`,
      `Too many requests. Please try again in ${retryAfter} seconds.`,
    );
  }
  return pickLocaleText(
    "Hệ thống đang nhận quá nhiều yêu cầu. Vui lòng chờ vài giây rồi thử lại.",
    "Too many requests. Please wait a few seconds and try again.",
  );
}

/**
 * Request tải tệp (responseType: "blob") nhận lỗi JSON của BE dưới dạng Blob. Phải đọc ra trước,
 * nếu không sẽ mất mã lỗi → 401 không được refresh và thông báo của BE không hiển thị được.
 */
async function readErrorBody(
  data: ApiErrorBody | Blob | undefined,
): Promise<ApiErrorBody | undefined> {
  if (typeof Blob === "undefined" || !(data instanceof Blob)) {
    return data as ApiErrorBody | undefined;
  }
  try {
    const parsed: unknown = JSON.parse(await data.text());
    return parsed && typeof parsed === "object" ? (parsed as ApiErrorBody) : undefined;
  } catch {
    return undefined; // Lỗi từ gateway dạng HTML/text
  }
}

// ── Factory ────────────────────────────────────────────────────────────
// Mỗi backend microservice = 1 client với baseURL riêng, dùng CHUNG interceptor
// (auth header + refresh single-flight + chuẩn hóa lỗi).

export function createApiClient(baseURL: string): AxiosInstance {
  const client = axios.create({ baseURL, withCredentials: true, timeout: 15000 });

  client.interceptors.request.use((config) => {
    // Tránh trùng lặp /api/v1 nếu baseURL đã kết thúc bằng /api/v1
    const base = config.baseURL || baseURL || "";
    if (base.endsWith("/api/v1") && config.url?.startsWith("/api/v1")) {
      config.url = config.url.replace(/^\/api\/v1/, "") || "/";
    }

    (config as RetryableConfig)._tokenGeneration = tokenStore.getTokenGeneration();
    const token = tokenStore.getAccessToken();
    if (token) {
      config.headers.set("Authorization", `Bearer ${token}`);
    }
    return config;
  });

  client.interceptors.response.use(
    (response) => {
      const body = response.data;
      if (body && typeof body === "object" && "success" in body) {
        if (body.success) {
          // Endpoint có phân trang (trả data + meta) -> trả cả object để UI tính toán phân trang
          if (body.meta !== undefined && body.data !== undefined) {
            return { data: body.data, meta: body.meta };
          }
          // Endpoint trả { data } → unwrap; trả { message } → trả nguyên body
          return body.data !== undefined ? body.data : body;
        }
        throw new ApiError(
          response.status,
          body.code ?? ErrorCode.BAD_REQUEST,
          body.message ?? pickLocaleText("Yêu cầu thất bại.", "Request failed."),
          body.errors,
        );
      }
      return body;
    },
    async (error: AxiosError<ApiErrorBody>) => {
      if (axios.isCancel(error)) return Promise.reject(error);
      const config = error.config as RetryableConfig | undefined;
      const status = error.response?.status ?? 0;
      const body = await readErrorBody(error.response?.data);
      const code = body?.code ?? (status === 0 ? "NETWORK_ERROR" : "UNKNOWN_ERROR");
      const message =
        body?.message ??
        (status === 0
          ? pickLocaleText(
              "Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng.",
              "Unable to connect to the server. Please check your network connection.",
            )
          : pickLocaleText(
              "Đã xảy ra lỗi máy chủ. Vui lòng thử lại sau.",
              "A server error occurred. Please try again later.",
            ));

      const apiError = new ApiError(
        status,
        code,
        message,
        body?.errors,
        parseRetryAfter(error.response?.headers?.["retry-after"]),
      );

      const shouldRefresh =
        status === 401 &&
        (code === ErrorCode.TOKEN_EXPIRED ||
          code === ErrorCode.UNAUTHORIZED ||
          code === ErrorCode.TOKEN_INVALID ||
          code === ErrorCode.TOKEN_REVOKED) &&
        config !== undefined &&
        !config._retry &&
        !REFRESH_EXEMPT_PATHS.some((path) => config.url?.startsWith(path));

      if (shouldRefresh) {
        const freshToken = shouldRetryWithFreshToken(config);
        if (freshToken) {
          config._retry = true;
          config.headers.set("Authorization", `Bearer ${freshToken}`);
          return client.request(config);
        }

        const refreshed = await refreshTokens();
        if (refreshed) {
          config._retry = true;
          const newToken = tokenStore.getAccessToken();
          if (newToken) {
            config.headers.set("Authorization", `Bearer ${newToken}`);
          } else {
            // Tab khác vừa refresh: token mới chỉ có trong cookie httpOnly
            config.headers.delete("Authorization");
          }
          return client.request(config);
        }
        // Refresh bị từ chối thật sự thì doRefresh đã phát auth:session-expired; ở đây chỉ
        // đánh dấu để nơi gọi không xóa phiên khi nguyên nhân là lỗi tạm thời.
        apiError.sessionUncertain = !lastRefreshRejected;
      }

      if (status === 503 || code === ErrorCode.SYSTEM_MAINTENANCE) {
        eventBus.emit("system:maintenance-active");
      }

      if (!config?.suppressToast && shouldGlobalToast(status, code)) {
        if (status === 429) {
          const now = Date.now();
          if (now - lastRateLimitToastAt >= RATE_LIMIT_TOAST_COOLDOWN_MS) {
            lastRateLimitToastAt = now;
            toast.error(formatRateLimitMessage(apiError.retryAfter), {
              id: "api-rate-limit-error",
            });
          }
        } else {
          toast.error(message, { id: "api-global-error" });
        }
      }

      return Promise.reject(apiError);
    },
  );

  return client;
}

/** Client mặc định — đi qua Traefik gateway, dùng cho identity-service hiện tại */
export const apiClient = createApiClient(env.apiBaseUrl);
