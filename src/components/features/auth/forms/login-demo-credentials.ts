export interface DemoCredentials {
  email: string;
  password: string;
}

export interface DemoCredentialsEnv {
  enabled?: string;
  email?: string;
  password?: string;
}

/**
 * Public read-only showcase account (role: DEMO_VIEWER, zero write/delete permissions).
 * Allows live-demo visitors to preview the platform even when deployment env vars are not set.
 * Set NEXT_PUBLIC_DEMO_ENABLED=false (or NEXT_PUBLIC_DEMO_EMAIL=false) to hide the button.
 */
export const DEFAULT_DEMO_CREDENTIALS: Readonly<DemoCredentials> = {
  email: "demo@ppe.local",
  password: "Demo@123456",
};

const DISABLED_VALUES = new Set(["false", "0", "off", "disabled", "none"]);

/**
 * Resolves read-only showcase credentials from public env variables with a safe
 * read-only fallback. Returns null only when explicitly disabled.
 */
export function resolveDemoCredentials(
  env?: DemoCredentialsEnv,
): DemoCredentials | null {
  const rawEnabled = env ? env.enabled : process.env.NEXT_PUBLIC_DEMO_ENABLED;
  const rawEmail = env ? env.email : process.env.NEXT_PUBLIC_DEMO_EMAIL;
  const rawPassword = env
    ? env.password
    : process.env.NEXT_PUBLIC_DEMO_PASSWORD;

  const normalizedEnabled = (rawEnabled ?? "").trim().toLowerCase();
  const trimmedEmail = (rawEmail ?? "").trim();
  const trimmedPassword = (rawPassword ?? "").trim();

  if (
    DISABLED_VALUES.has(normalizedEnabled) ||
    DISABLED_VALUES.has(trimmedEmail.toLowerCase())
  ) {
    return null;
  }

  return {
    email: trimmedEmail || DEFAULT_DEMO_CREDENTIALS.email,
    password: trimmedPassword || DEFAULT_DEMO_CREDENTIALS.password,
  };
}
