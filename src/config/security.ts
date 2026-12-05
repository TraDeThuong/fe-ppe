import type { Rewrite } from "next/dist/lib/load-custom-routes";

export const API_PROXY_PREFIXES = [
  "/api/v1",
  "/.well-known",
  "/ppe-evidences",
  "/smart-ppe-evidence",
] as const;

export const ALLOWED_GATEWAY_STORAGE_PREFIXES = [
  "/ppe-evidences/",
  "/smart-ppe-evidence/",
] as const;

/**
 * Chuẩn hóa URL HTTP(S) hợp lệ và loại bỏ dấu `/` dư ở cuối; trả `null` nếu rỗng,
 * sai định dạng, chứa userinfo, hoặc dùng scheme không phải `http:`/`https:`.
 */
export function normalizeHttpBaseUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      parsed.username ||
      parsed.password
    ) {
      return null;
    }
    return trimmed.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

/** Trích xuất `origin` (`scheme://host[:port]`) từ URL HTTP(S) hợp lệ. */
export function extractHttpOrigin(raw?: string | null): string | null {
  const normalized = normalizeHttpBaseUrl(raw);
  if (!normalized) return null;

  try {
    return new URL(normalized).origin;
  } catch {
    return null;
  }
}

/**
 * Chuẩn hóa `API_PROXY_URL` cho Next.js rewrites và server-side BFF fallback.
 * Bỏ hậu tố `/api/v1` nếu cấu hình lỡ điền kèm để tránh ghép trùng đường dẫn.
 */
export function resolveApiProxyBaseUrl(
  envObj: Record<string, string | undefined> = process.env,
): string | null {
  const normalized = normalizeHttpBaseUrl(envObj.API_PROXY_URL);
  if (!normalized) return null;
  return normalized.replace(/\/api\/v1$/i, "") || null;
}

/** Tạo danh sách rewrites tới API Gateway khi `API_PROXY_URL` hợp lệ được cấu hình. */
export function buildApiProxyRewrites(
  envObj: Record<string, string | undefined> = process.env,
): Rewrite[] {
  const apiProxyUrl = resolveApiProxyBaseUrl(envObj);
  if (!apiProxyUrl) return [];

  return API_PROXY_PREFIXES.map((prefix) => ({
    source: `${prefix}/:path*`,
    destination: `${apiProxyUrl}${prefix}/:path*`,
  }));
}

/**
 * Tạo Content-Security-Policy tương thích với Next.js, Turnstile, Three.js,
 * preview PDF (`blob:`), YouTube camera preview và presigned storage URLs.
 */
export function buildContentSecurityPolicy(
  envObj: Record<string, string | undefined> = process.env,
): string {
  const isProd = envObj.NODE_ENV === "production";

  const connectOrigins = new Set<string>([
    "'self'",
    "blob:",
    "data:",
    "https://challenges.cloudflare.com",
    "https://*.r2.cloudflarestorage.com",
    "https://*.r2.dev",
    "https://*.amazonaws.com",
  ]);

  const envUrlCandidates = [
    resolveApiProxyBaseUrl(envObj),
    envObj.NEXT_PUBLIC_API_BASE_URL,
    envObj.NEXT_PUBLIC_STREAM_BASE_URL,
    envObj.NEXT_PUBLIC_IDENTITY_URL,
    envObj.NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL,
    envObj.AI_ENGINE_URL,
    envObj.NEXT_PUBLIC_AI_ENGINE_URL,
    envObj.NEXT_PUBLIC_AI_SANDBOX_URL,
    envObj.MINIO_ENDPOINT,
    envObj.NEXT_PUBLIC_MINIO_PUBLIC_URL,
    envObj.R2_PUBLIC_URL,
  ];

  // Origin `http:` cấu hình trong env (VD MinIO local qua IP LAN `http://192.168.x.x`): dev cần
  // cho phép ở img-src/media-src để xem ảnh bằng chứng và phát/kiểm tra video upload.
  // `https:` đã được phép sẵn nên chỉ gom `http:`; production không thêm (giữ nguyên CSP).
  const envHttpMediaOrigins = new Set<string>();
  for (const candidate of envUrlCandidates) {
    const origin = extractHttpOrigin(candidate);
    if (!origin) continue;
    connectOrigins.add(origin);
    if (origin.startsWith("http://")) envHttpMediaOrigins.add(origin);
  }

  if (!isProd) {
    connectOrigins.add("http://localhost:*");
    connectOrigins.add("http://127.0.0.1:*");
    connectOrigins.add("ws://localhost:*");
    connectOrigins.add("ws://127.0.0.1:*");
  }

  const localHttpMedia = isProd
    ? ""
    : ` ${["http://localhost:*", "http://127.0.0.1:*", ...envHttpMediaOrigins].join(" ")}`;
  const scriptSrc = isProd
    ? "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://challenges.cloudflare.com"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com";

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "object-src 'self' blob:",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https:${localHttpMedia}`,
    "font-src 'self' data:",
    `media-src 'self' blob: data: https:${localHttpMedia}`,
    "frame-src 'self' blob: https://challenges.cloudflare.com https://www.youtube.com https://www.youtube-nocookie.com",
    "worker-src 'self' blob:",
    `connect-src ${Array.from(connectOrigins).join(" ")}`,
  ];

  if (isProd) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}

/** Danh sách security headers mặc định cho toàn bộ route Next.js. */
export function buildSecurityHeaders(
  envObj: Record<string, string | undefined> = process.env,
): Array<{ key: string; value: string }> {
  const headers: Array<{ key: string; value: string }> = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    // Chống clickjacking: chỉ cho phép chính ứng dụng nhúng lại (xem trước PDF dùng blob:)
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=()",
    },
    {
      key: "Content-Security-Policy",
      value: buildContentSecurityPolicy(envObj),
    },
  ];

  if (envObj.NODE_ENV === "production") {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=31536000; includeSubDomains",
    });
  }

  return headers;
}
