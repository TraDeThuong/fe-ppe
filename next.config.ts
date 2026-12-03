import type { NextConfig } from "next";
import {
  buildApiProxyRewrites,
  buildSecurityHeaders,
} from "./src/config/security";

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
        headers: buildSecurityHeaders(),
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
    return buildApiProxyRewrites();
  },
};

export default nextConfig;
