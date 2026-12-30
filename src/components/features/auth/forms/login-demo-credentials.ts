export interface DemoCredentials {
  email: string;
  password: string;
}

export interface DemoCredentialsEnv {
  email?: string;
  password?: string;
}

/**
 * Resolves optional read-only showcase credentials from public env variables.
 * Returns null unless both email and password are non-empty after trimming.
 */
export function resolveDemoCredentials(
  env?: DemoCredentialsEnv,
): DemoCredentials | null {
  const rawEmail = env ? env.email : process.env.NEXT_PUBLIC_DEMO_EMAIL;
  const rawPassword = env
    ? env.password
    : process.env.NEXT_PUBLIC_DEMO_PASSWORD;

  const email = (rawEmail ?? "").trim();
  const password = (rawPassword ?? "").trim();

  if (!email || !password) {
    return null;
  }

  return { email, password };
}
