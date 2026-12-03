import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Chống clickjacking: chỉ cho phép chính ứng dụng nhúng lại (xem trước PDF dùng blob:)
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    // Khi FE và BE khác host (VD FE trên Vercel): chuyển tiếp API qua chính host của FE để cookie
    // httpOnly của BE thuộc về FE (proxy.ts và các route /api cần đọc được). Bỏ trống = không chuyển tiếp.
    const apiProxyUrl = process.env.API_PROXY_URL?.trim().replace(/\/+$/, "");
    return apiProxyUrl
      ? ["/api/v1", "/.well-known", "/ppe-evidences"].map((prefix) => ({
          source: `${prefix}/:path*`,
          destination: `${apiProxyUrl}${prefix}/:path*`,
        }))
      : [];
  },
};

export default nextConfig;
