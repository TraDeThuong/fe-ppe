import "@/hooks/auth/__tests__/setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { useAuth } from "@/contexts/AuthContext";
import { authService } from "@/services/auth.service";
import { ApiError } from "@/lib/axios";
import { queryClient } from "@/lib/query-client";
import { AuthProvider } from "../auth-provider";

async function withAuthDom(run: (ctx: {
  window: JSDOM["window"];
  mount: () => Promise<{ getStatus: () => string; setUser: (u: any) => void; logout: () => Promise<void>; unmount: () => Promise<void> }>;
}) => Promise<void>) {
  const dom = new JSDOM("<!doctype html><div id='root'></div>", { url: "http://localhost:3000" });
  const globals = globalThis as Record<string, unknown>;
  const keys = ["window", "document", "localStorage", "sessionStorage", "IS_REACT_ACT_ENVIRONMENT"] as const;
  const saved = Object.fromEntries(keys.map((k) => [k, globals[k]]));

  Object.assign(globals, {
    window: dom.window,
    document: dom.window.document,
    localStorage: dom.window.localStorage,
    sessionStorage: dom.window.sessionStorage,
    IS_REACT_ACT_ENVIRONMENT: true,
  });

  try {
    await run({
      window: dom.window,
      mount: async () => {
        let latestStatus = "";
        let latestSetUser: (u: any) => void = () => {};
        let latestLogout: () => Promise<void> = async () => {};

        function Probe() {
          const auth = useAuth();
          latestStatus = auth.status;
          latestSetUser = auth.setUser;
          latestLogout = auth.logout;
          return null;
        }

        const root = createRoot(dom.window.document.getElementById("root")!);
        await act(async () => {
          root.render(
            <AuthProvider>
              <Probe />
            </AuthProvider>,
          );
        });
        await act(async () => {
          await new Promise((r) => setTimeout(r, 10));
        });

        return {
          getStatus: () => latestStatus,
          setUser: (u) => latestSetUser(u),
          logout: () => latestLogout(),
          unmount: async () => {
            await act(async () => root.unmount());
          },
        };
      },
    });
  } finally {
    Object.assign(globals, saved);
    dom.window.close();
  }
}

describe("AuthProvider ppe_site cleanup", () => {
  it("dọn sạch ppe_site trong localStorage khi !shouldRestoreSession()", async () => {
    await withAuthDom(async ({ window, mount }) => {
      window.localStorage.setItem("ppe_site", "site-previous-user");
      const app = await mount();
      try {
        assert.equal(app.getStatus(), "unauthenticated");
        assert.equal(window.localStorage.getItem("ppe_site"), null);
      } finally {
        await app.unmount();
      }
    });
  });

  it("dọn sạch ppe_site khi đổi user qua setUser hoặc logout", async (t) => {
    await withAuthDom(async ({ window, mount }) => {
      t.mock.method(authService, "logout", async () => ({ success: true }));

      const app = await mount();
      try {
        await act(async () => {
          app.setUser({ id: "user-1", role: "ADMIN", permissions: [], siteIds: [] });
        });
        window.localStorage.setItem("ppe_site", "site-of-user-1");

        await act(async () => {
          app.setUser({ id: "user-2", role: "ADMIN", permissions: [], siteIds: [] });
        });
        assert.equal(window.localStorage.getItem("ppe_site"), null);

        window.localStorage.setItem("ppe_site", "site-of-user-2");
        await act(async () => {
          await app.logout();
        });
        assert.equal(window.localStorage.getItem("ppe_site"), null);
      } finally {
        await app.unmount();
      }
    });
  });

  it("giữ status loading (không đá về /login) khi BE lỗi tạm thời lúc khôi phục phiên (#80)", async (t) => {
    await withAuthDom(async ({ window, mount }) => {
      queryClient.clear();
      window.localStorage.setItem("ppe_remember_me", "true");
      const getMe = t.mock.method(authService, "getMe", async () => {
        throw new ApiError(429, "RATE_LIMIT_EXCEEDED", "Too many requests");
      });

      const app = await mount();
      try {
        assert.equal(getMe.mock.callCount(), 1);
        assert.equal(app.getStatus(), "loading");
        // Không coi là phiên bị từ chối → giữ cờ ghi nhớ để lần thử sau khôi phục được
        assert.equal(window.localStorage.getItem("ppe_remember_me"), "true");
      } finally {
        await app.unmount();
        queryClient.clear();
      }
    });
  });

  it("đồng bộ /auth/me khi focus có cooldown, không gọi lại mỗi lần chuyển cửa sổ (#80)", async (t) => {
    await withAuthDom(async ({ window, mount }) => {
      const app = await mount();
      const getMe = t.mock.method(authService, "getMe", async () => {
        throw new ApiError(0, "NETWORK_ERROR", "offline");
      });
      try {
        await act(async () => {
          app.setUser({ id: "user-1", role: "ADMIN", permissions: [], siteIds: [] });
        });
        for (let i = 0; i < 3; i += 1) {
          await act(async () => {
            window.dispatchEvent(new window.Event("focus"));
            window.document.dispatchEvent(new window.Event("visibilitychange"));
            await new Promise((r) => setTimeout(r, 5));
          });
        }
        assert.equal(getMe.mock.callCount(), 1);
      } finally {
        await app.unmount();
      }
    });
  });
});

