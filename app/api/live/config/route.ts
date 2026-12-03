import { NextRequest, NextResponse } from "next/server";
import { proxyAiRequest } from "@/lib/ai-proxy";
import {
  LIVE_CONFIG_MANAGE_POLICY,
  LIVE_CONFIG_READ_POLICY,
} from "@/lib/server-api-auth";

const AI_LIVE_CONFIG_PATH = "/api/live/config";

/**
 * Proxy GET /api/live/config tới AI Engine sau khi xác thực JWT + RBAC.
 * Khi chạy chế độ Test-UI Sandbox (`test-ui/server.py`), endpoint `/api/live/config`
 * không tồn tại và trả về 404. Route handler này chuyển 404/405 thành `200 OK` kèm
 * `{ supported: false }` để trình duyệt không log lỗi đỏ `GET /api/live/config 404`
 * trên DevTools Console, trong khi lỗi mất kết nối thật vẫn trả `503` thay vì giả mạo Sandbox.
 */
export async function GET(req: NextRequest) {
  return proxyAiRequest(req, AI_LIVE_CONFIG_PATH, {
    method: "GET",
    policy: LIVE_CONFIG_READ_POLICY,
    mapNotFoundOrMethodNotAllowed: () =>
      NextResponse.json({ supported: false }, { status: 200 }),
  });
}

export async function PATCH(req: NextRequest) {
  return proxyAiRequest(req, AI_LIVE_CONFIG_PATH, {
    method: "PATCH",
    policy: LIVE_CONFIG_MANAGE_POLICY,
  });
}
