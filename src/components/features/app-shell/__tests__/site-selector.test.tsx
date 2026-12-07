import "@/hooks/auth/__tests__/setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { AuthContext } from "@/contexts/AuthContext";
import { SiteProvider, useSite } from "@/contexts/SiteContext";
import { LocaleProvider } from "@/providers/locale-provider";
import { siteService } from "@/services/site.service";
import type { SiteItem } from "@/types";
import { SiteSelector } from "../site-selector";

function makeSites(start: number, count: number): SiteItem[] {
  return Array.from({ length: count }, (_, idx) => {
    const n = start + idx;
    return {
      id: `site-${n}`,
      name: `Site ${n}`,
      code: `S${n}`,
      status: "ACTIVE",
      createdAt: "2026-01-01T00:00:00.000Z",
    } as SiteItem;
  });
}

async function renderSiteSelector(
  initialSiteId: string | null,
  user: { id: string; role: string; permissions: string[]; siteIds?: string[] } = {
    id: "u1",
    role: "ADMIN",
    permissions: ["PPE_SITE_READ"],
    siteIds: [],
  },
) {
  const dom = new JSDOM("<!doctype html><div id='root'></div>", { url: "http://localhost:3000" });
  const globals = globalThis as Record<string, unknown>;
  const keys = ["window", "document", "HTMLElement", "Element", "Node", "localStorage", "sessionStorage", "IS_REACT_ACT_ENVIRONMENT"] as const;
  const saved = Object.fromEntries(keys.map((k) => [k, globals[k]]));

  Object.assign(globals, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element,
    Node: dom.window.Node,
    localStorage: dom.window.localStorage,
    sessionStorage: dom.window.sessionStorage,
    IS_REACT_ACT_ENVIRONMENT: true,
  });

  if (initialSiteId) {
    dom.window.localStorage.setItem("ppe_site", initialSiteId);
  }

  let currentSiteId: string | null = initialSiteId;
  function SiteProbe() {
    const { siteId } = useSite();
    currentSiteId = siteId;
    return null;
  }

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const root = createRoot(dom.window.document.getElementById("root")!);

  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <LocaleProvider>
          <AuthContext.Provider
            value={{
              status: "authenticated",
              user: user as never,
              setUser: () => {},
              logout: async () => {},
            }}
          >
            <SiteProvider>
              <SiteSelector />
              <SiteProbe />
            </SiteProvider>
          </AuthContext.Provider>
        </LocaleProvider>
      </QueryClientProvider>,
    );
  });

  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }

  const cleanup = async () => {
    await act(async () => root.unmount());
    queryClient.clear();
    Object.assign(globals, saved);
    dom.window.close();
  };

  return {
    dom,
    getSiteId: () => currentSiteId,
    buttonLabel: () => dom.window.document.querySelector("#site-selector-btn")?.textContent?.trim() ?? "",
    cleanup,
  };
}

describe("SiteSelector >100 sites", () => {
  it("không reset nhầm siteId hợp lệ nằm ở trang thứ 2 (>100 sites)", async (t) => {
    t.mock.method(siteService, "getSites", async (params?: { page?: number; limit?: number }) => {
      const page = params?.page ?? 1;
      if (page === 1) {
        return {
          items: makeSites(1, 100),
          meta: { page: 1, limit: 100, total: 120, totalPages: 2 },
        };
      }
      return {
        items: makeSites(101, 20),
        meta: { page: 2, limit: 100, total: 120, totalPages: 2 },
      };
    });

    const view = await renderSiteSelector("site-105");
    try {
      assert.equal(view.getSiteId(), "site-105");
      assert.equal(view.dom.window.localStorage.getItem("ppe_site"), "site-105");
      assert.equal(view.buttonLabel(), "Site 105");
    } finally {
      await view.cleanup();
    }
  });

  it("reset siteId về null khi đã nạp đủ toàn bộ trang mà siteId không tồn tại", async (t) => {
    t.mock.method(siteService, "getSites", async (params?: { page?: number }) => {
      const page = params?.page ?? 1;
      return {
        items: page === 1 ? makeSites(1, 100) : makeSites(101, 20),
        meta: { page, limit: 100, total: 120, totalPages: 2 },
      };
    });

    const view = await renderSiteSelector("site-999");
    try {
      assert.equal(view.getSiteId(), null);
      assert.equal(view.dom.window.localStorage.getItem("ppe_site"), null);
    } finally {
      await view.cleanup();
    }
  });

  it("không reset siteId nếu trang sau tải thất bại (dữ liệu chưa đủ)", async (t) => {
    t.mock.method(siteService, "getSites", async (params?: { page?: number }) => {
      if ((params?.page ?? 1) === 1) {
        return {
          items: makeSites(1, 100),
          meta: { page: 1, limit: 100, total: 120, totalPages: 2 },
        };
      }
      throw new Error("Network error on page 2");
    });

    const view = await renderSiteSelector("site-105");
    try {
      assert.equal(view.getSiteId(), "site-105");
      assert.equal(view.dom.window.localStorage.getItem("ppe_site"), "site-105");
    } finally {
      await view.cleanup();
    }
  });

  it("M1-08: tự động ghim và hiển thị tên công trường duy nhất cho non-admin chỉ có 1 công trường", async (t) => {
    t.mock.method(siteService, "getSites", async () => ({
      items: makeSites(1, 1),
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    }));

    const view = await renderSiteSelector(null, {
      id: "u-officer",
      role: "SAFETY_OFFICER",
      permissions: ["PPE_SITE_READ"],
      siteIds: ["site-1"],
    });
    try {
      assert.equal(view.getSiteId(), "site-1");
      assert.ok(view.buttonLabel().includes("Site 1"));
      assert.ok(!view.buttonLabel().includes("Tất cả công trường"));
    } finally {
      await view.cleanup();
    }
  });
});
