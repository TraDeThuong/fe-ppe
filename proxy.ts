import { NextResponse, type NextRequest } from "next/server";
import {
  matchesRoutePrefix,
  PROTECTED_AUTH_PREFIXES,
  PUBLIC_AUTH_PREFIXES,
} from "@/config/routes";
import { verifyApiCaller } from "@/lib/server-api-auth";

// Route guard LỚP 1 (optimistic, chạy trước render): chỉ check sự hiện diện
// cookie accessToken/refreshToken (httpOnly vẫn đọc được ở server).
// KHÔNG verify JWT ở đây — verify thật do GET /auth/me ở client (AuthProvider).

// Trang xác nhận vô hiệu hóa tài khoản — user đang đăng nhập bấm link trong
// email; không được đá về "/" dù nằm trong prefix public /verify-email
const DEACTIVATE_CONFIRM_PREFIX = "/verify-email/deactivate";
// Callback OAuth phải chạy được cho CẢ user đang đăng nhập (link Google từ
// /settings/security) lẫn user chưa đăng nhập (đăng nhập bằng Google)
const OAUTH_CALLBACK_PREFIX = "/auth/callback";

// Tệp mẫu từ giai đoạn phát triển. Tệp trong public/ được phục vụ công khai nên ở production chỉ
// trả cho người có phiên (còn 1 bằng chứng cũ trong DB trỏ tới ảnh dưới /videos).
const DEV_ONLY_ASSET_PREFIXES = ["/videos", "/data", "/images/evidence"] as const;

/**
 * Chỉ thấy cookie là chưa đủ (cookie giả `accessToken=fake` vẫn lọt): xác thực phiên thật qua
 * GET /auth/me (có cache 30 giây theo token, như các route BFF). Không hợp lệ → 404 như khi
 * không có cookie, để không lộ tệp có tồn tại hay không.
 */
async function guardDevOnlyAsset(request: NextRequest): Promise<NextResponse> {
  const auth = await verifyApiCaller(request);
  return auth.ok ? NextResponse.next() : new NextResponse(null, { status: 404 });
}

export function proxy(request: NextRequest): NextResponse | Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const hasRawAuthCookie = Boolean(
    request.cookies.get("accessToken") ?? request.cookies.get("refreshToken"),
  );
  const hasRememberMe = Boolean(request.cookies.get("ppe_remember_me"));
  const hasActiveSession = Boolean(request.cookies.get("ppe_session_active"));

  // Phiên đăng nhập được coi là còn hiệu lực nếu có token VÀ (chọn ghi nhớ HOẶC tab/trình duyệt đang trong phiên làm việc)
  const hasSessionCookie = Boolean(
    hasRawAuthCookie && (hasRememberMe || hasActiveSession),
  );

  if (
    process.env.NODE_ENV === "production" &&
    matchesRoutePrefix(pathname, DEV_ONLY_ASSET_PREFIXES)
  ) {
    if (!hasSessionCookie) return new NextResponse(null, { status: 404 });
    return guardDevOnlyAsset(request);
  }

  if (matchesRoutePrefix(pathname, PROTECTED_AUTH_PREFIXES) && !hasSessionCookie) {
    const next = encodeURIComponent(`${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(new URL(`/login?next=${next}`, request.url));
  }

  if (
    matchesRoutePrefix(pathname, PUBLIC_AUTH_PREFIXES) &&
    !pathname.startsWith(DEACTIVATE_CONFIRM_PREFIX) &&
    !pathname.startsWith(OAUTH_CALLBACK_PREFIX) &&
    hasSessionCookie
  ) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/change-password/:path*",
    "/settings/:path*",
    "/incidents/:path*",
    "/evidences/:path*",
    "/cameras/:path*",
    "/users/:path*",
    "/roles/:path*",
    "/sites/:path*",
    "/notifications/:path*",
    "/reports/:path*",
    "/ai-metrics/:path*",
    "/audit-logs/:path*",
    "/maintenance/:path*",
    "/system/:path*",
    "/scheduled-tasks/:path*",
    "/integrations/:path*",
    "/login/:path*",
    "/register/:path*",
    "/forgot-password/:path*",
    "/reset-password/:path*",
    "/verify-email/:path*",
    "/2fa/:path*",
    "/auth/:path*",
    "/videos/:path*",
    "/data/:path*",
    "/images/evidence/:path*",
  ],
};
