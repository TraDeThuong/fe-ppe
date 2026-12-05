/**
 * PKCE (RFC 7636) cho luồng Google OAuth Authorization Code.
 *
 * BE identity đã hỗ trợ sẵn (tùy chọn): GET /auth/google/url nhận
 * `codeChallenge` + `codeChallengeMethod=S256`; POST /auth/google và
 * POST /auth/social/link nhận `codeVerifier` rồi chuyển cho Google khi đổi code.
 * Verifier lưu sessionStorage theo tab (cùng chỗ với `state`), dùng đúng 1 lần.
 */

const PKCE_VERIFIER_STORAGE_KEY = "ppe.oauth.pkceVerifier";

export interface PkceChallenge {
  codeChallenge: string;
  codeChallengeMethod: "S256";
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** 32 byte ngẫu nhiên → 43 ký tự base64url (đúng khoảng 43–128 ký tự của RFC 7636) */
export function generateCodeVerifier(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

/** code_challenge = BASE64URL(SHA256(verifier)) */
export async function createCodeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64UrlEncode(new Uint8Array(digest));
}

/**
 * Sinh verifier + challenge, lưu verifier cho trang /auth/callback.
 * Trả null nếu trình duyệt không có WebCrypto (HTTP không bảo mật…) — khi đó
 * luồng chạy như cũ không PKCE (BE coi tham số là tùy chọn).
 */
export async function preparePkce(): Promise<PkceChallenge | null> {
  try {
    if (typeof crypto === "undefined" || !crypto.subtle) {
      clearPkceVerifier();
      return null;
    }
    const verifier = generateCodeVerifier();
    const codeChallenge = await createCodeChallenge(verifier);
    sessionStorage.setItem(PKCE_VERIFIER_STORAGE_KEY, verifier);
    return { codeChallenge, codeChallengeMethod: "S256" };
  } catch {
    clearPkceVerifier();
    return null;
  }
}

/** Lấy & xóa verifier đã lưu (null nếu luồng bắt đầu không có PKCE) */
export function consumePkceVerifier(): string | null {
  try {
    const verifier = sessionStorage.getItem(PKCE_VERIFIER_STORAGE_KEY);
    sessionStorage.removeItem(PKCE_VERIFIER_STORAGE_KEY);
    return verifier && /^[A-Za-z0-9\-._~]{43,128}$/.test(verifier) ? verifier : null;
  } catch {
    return null;
  }
}

export function clearPkceVerifier(): void {
  try {
    sessionStorage.removeItem(PKCE_VERIFIER_STORAGE_KEY);
  } catch {
    // bỏ qua
  }
}
