export interface AppEnv {
  /** Base URL qua Traefik Gateway — mọi microservice đi qua cổng này */
  apiBaseUrl: string;
  /**
   * Gốc API cho kênh SSE. Nền tảng như Vercel cắt kết nối dài đi qua rewrite, mà SSE xác thực bằng
   * vé dùng một lần (không cần cookie) nên có thể nối thẳng tới BE; mặc định dùng apiBaseUrl.
   */
  streamBaseUrl: string;
  /** URL identity-service trực tiếp (dev), fallback về apiBaseUrl */
  identityUrl: string;
  /** URL frontend — dùng cho redirectUri social login, link email */
  appUrl: string;
  /** Cloudflare Turnstile site key (public) — khi trống, widget không render */
  turnstileSiteKey: string | undefined;
}

const REQUIRED_VARS = [
  ["NEXT_PUBLIC_API_BASE_URL", process.env.NEXT_PUBLIC_API_BASE_URL],
  ["NEXT_PUBLIC_APP_URL", process.env.NEXT_PUBLIC_APP_URL],
] as const;

// Lưu ý: phải tham chiếu tĩnh (process.env.X, không phải process.env[key]) —
// Turbopack chỉ inline tham chiếu tĩnh vào client bundle, key động luôn undefined trên browser.
// Chặn hẳn ở production: "test" cũng khớp các đường dẫn như ".../latest/...", khi đó thiếu biến
// môi trường sẽ lặng lẽ trỏ về localhost thay vì báo lỗi.
const isTestRuntime =
  process.env.NODE_ENV !== "production" &&
  (process.env.NODE_ENV === "test" ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.argv.some((a) => a.includes("test")));

// Test chạy không nạp .env.local: dùng bucket MinIO dev công khai như .env.example (chỉ khi chưa đặt).
if (isTestRuntime && process.env.NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL === undefined) {
  process.env.NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL = "http://localhost:9000/ppe-evidences";
}

const missing = REQUIRED_VARS.filter(([, value]) => !value).map(([key]) => key);
if (missing.length > 0) {
  const isTest = isTestRuntime;

  if (isTest) {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL) {
      process.env.NEXT_PUBLIC_API_BASE_URL = "http://localhost:80/api/v1";
    }
    if (!process.env.NEXT_PUBLIC_APP_URL) {
      process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    }
  } else {
    throw new Error(
      `Thiếu biến môi trường bắt buộc: ${missing.join(", ")}. Sao chép .env.example thành .env.local và điền giá trị.`,
    );
  }
}

const stripTrailingSlash = (value: string) => value.replace(/\/+$/, "");

export const env: AppEnv = {
  apiBaseUrl: stripTrailingSlash(process.env.NEXT_PUBLIC_API_BASE_URL as string),
  identityUrl: stripTrailingSlash(
    (process.env.NEXT_PUBLIC_IDENTITY_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL) as string,
  ),
  streamBaseUrl: stripTrailingSlash(
    (process.env.NEXT_PUBLIC_STREAM_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL) as string,
  ),
  appUrl: stripTrailingSlash(process.env.NEXT_PUBLIC_APP_URL as string),
  turnstileSiteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY as string | undefined,
};
