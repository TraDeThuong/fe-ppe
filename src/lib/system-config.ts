import type { SystemPublicConfig } from "@/types";

/**
 * Helper đọc cấu hình public từ GET /system/public.
 * Nguồn BE: system-config.constant.ts — data là Record<string, unknown> PHẲNG
 * (dot-notation), nên đọc qua key string + fallback thay vì type cố định.
 */

/** Các key đã xác minh với BE (2026-10-19) */
export const SYSTEM_CONFIG_KEYS = {
  locale: "app.locale",
  timezone: "app.timezone",
  appName: "app.name",
  supportEmail: "app.support_email",
  registrationEnabled: "feature.registration.enabled",
  socialLoginEnabled: "feature.social_login.enabled",
  notificationsEnabled: "feature.notifications.enabled",
  webhooksEnabled: "feature.webhooks.enabled",
  aiLiveMaxSessions: "ai.live_max_sessions",
} as const;

export function getConfig<T = unknown>(
  config: SystemPublicConfig | undefined,
  key: string,
  fallback?: T,
): T | undefined {
  if (!config) return fallback;
  const value = config[key];
  return (value === undefined || value === null ? fallback : value) as T;
}

/**
 * Chuẩn hóa giá trị Feature Flag từ DB/API về boolean an toàn.
 * Tránh lỗi `Boolean("false") === true` khi flag được lưu dạng chuỗi.
 */
export function isFeatureFlagEnabled(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (
      normalized === "" ||
      normalized === "false" ||
      normalized === "0" ||
      normalized === "off" ||
      normalized === "no"
    ) {
      return false;
    }
    if (
      normalized === "true" ||
      normalized === "1" ||
      normalized === "on" ||
      normalized === "yes"
    ) {
      return true;
    }
    return false;
  }
  if (value && typeof value === "object" && "enabled" in value) {
    return isFeatureFlagEnabled((value as { enabled?: unknown }).enabled);
  }
  return Boolean(value);
}

export const REDACTED_CONFIG_PLACEHOLDER = "[REDACTED]";

export const SENSITIVE_CONFIG_KEY_PATTERN =
  /(secret|password|token|api[_-]?key|private[_-]?key|credential|webhook|signing|smtp|passphrase)/i;

export function isRedactedConfigValue(value: unknown): boolean {
  return typeof value === "string" && value.trim() === REDACTED_CONFIG_PLACEHOLDER;
}

export function isSensitiveSystemConfig(
  configOrKey:
    | { key?: string; category?: string; value?: unknown }
    | string
    | null
    | undefined,
): boolean {
  if (!configOrKey) return false;
  if (typeof configOrKey === "string") {
    return SENSITIVE_CONFIG_KEY_PATTERN.test(configOrKey);
  }
  return (
    configOrKey.category === "SECURITY" ||
    SENSITIVE_CONFIG_KEY_PATTERN.test(String(configOrKey.key || "")) ||
    isRedactedConfigValue(configOrKey.value)
  );
}
