import "@/hooks/auth/__tests__/setup";
import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { JSDOM } from "jsdom";
import { apiClient } from "@/lib/axios";
import { dashboardPeriod } from "@/lib/dashboard-data";
import {
  useDashboardData,
  useDashboardPeriod,
} from "../use-dashboard-data";

function installDom() {
  const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>");
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const globals = globalThis as unknown as {
    window: Window;
    document: Document;
    IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
  };
  const previousActEnvironment = globals.IS_REACT_ACT_ENVIRONMENT;
  globals.window = dom.window as unknown as Window;
  globals.document = dom.window.document;
  globals.IS_REACT_ACT_ENVIRONMENT = true;

  return {
    container: dom.window.document.getElementById("root")!,
    restore() {
      globals.window = previousWindow;
      globals.document = previousDocument;
      globals.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
      dom.window.close();
    },
  };
}

describe("useDashboardData", () => {
  it("loads tab-specific statistics only on their tab, including manual refresh", async () => {
    const dom = installDom();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const calls = new Map<string, number>();
    const getMock = mock.method(apiClient, "get", async (url: string) => {
      calls.set(url, (calls.get(url) ?? 0) + 1);
      return null;
    });
    let refetchPeriod: (() => Promise<unknown>) | undefined;
    const period = dashboardPeriod("today", "2026-03-20");

    function Probe({ activeTab }: { activeTab: "overview" | "safety" | "devices" }) {
      const data = useDashboardData({
        userId: "test-user",
        siteId: null,
        period,
        activeTab,
        incidents: false,
        analytics: true,
        cameras: false,
        model: false,
        ready: true,
      });
      refetchPeriod = data.periodQuery.refetch;
      return null;
    }

    const root = createRoot(dom.container);
    const renderTab = async (activeTab: "overview" | "safety" | "devices") => {
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <Probe activeTab={activeTab} />
          </QueryClientProvider>,
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    };

    try {
      await renderTab("overview");
      assert.equal(calls.get("/statistics/hourly-risk") ?? 0, 0);
      assert.equal(calls.get("/statistics/by-camera") ?? 0, 0);

      await act(async () => {
        await refetchPeriod?.();
      });
      assert.equal(calls.get("/statistics/hourly-risk") ?? 0, 0);
      assert.equal(calls.get("/statistics/by-camera") ?? 0, 0);

      await renderTab("safety");
      assert.equal(calls.get("/statistics/hourly-risk"), 1);
      assert.equal(calls.get("/statistics/by-camera") ?? 0, 0);

      await renderTab("devices");
      assert.equal(calls.get("/statistics/hourly-risk"), 1);
      assert.equal(calls.get("/statistics/by-camera"), 1);
    } finally {
      await act(async () => {
        root.unmount();
      });
      queryClient.clear();
      getMock.mock.restore();
      dom.restore();
    }
  });

  it("checks for a new Vietnam date every 60 seconds", () => {
    const dom = installDom();
    const intervalMock = mock.method(globalThis, "setInterval");
    const root = createRoot(dom.container);

    function Probe() {
      useDashboardPeriod();
      return null;
    }

    try {
      act(() => {
        root.render(<Probe />);
      });
      assert.equal(intervalMock.mock.calls[0]?.arguments[1], 60_000);
    } finally {
      act(() => {
        root.unmount();
      });
      intervalMock.mock.restore();
      dom.restore();
    }
  });

  it("derives active model version from /ai-models without calling /ai-models/active-version", async () => {
    const dom = installDom();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const calls: string[] = [];
    let mockModels = [
      {
        id: "model-1",
        name: "YOLO11s PPE",
        versions: [
          {
            id: "ver-dev",
            modelId: "model-1",
            version: "1.0.0",
            status: "DEVELOPMENT",
          },
        ],
      },
    ];
    const getMock = mock.method(apiClient, "get", async (url: string) => {
      calls.push(url);
      if (url === "/ai-models") {
        return {
          data: {
            success: true,
            data: mockModels,
            meta: { page: 1, limit: 100, total: mockModels.length, totalPages: 1 },
          },
        };
      }
      return null;
    });
    let latestModel: unknown;
    const period = dashboardPeriod("today", "2026-03-20");

    function Probe() {
      const data = useDashboardData({
        userId: "test-user",
        siteId: null,
        period,
        activeTab: "overview",
        incidents: false,
        analytics: false,
        cameras: false,
        model: true,
        ready: true,
      });
      latestModel = data.modelQuery.data;
      return null;
    }

    const root = createRoot(dom.container);

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <Probe />
          </QueryClientProvider>,
        );
      });
      for (let i = 0; i < 20 && latestModel === undefined; i++) {
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
        });
      }
      assert.equal(calls.includes("/ai-models"), true);
      assert.equal(calls.includes("/ai-models/active-version"), false);
      assert.equal(latestModel, null);

      mockModels = [
        {
          id: "model-1",
          name: "YOLO11s PPE",
          versions: [
            {
              id: "ver-deployed",
              modelId: "model-1",
              version: "1.1.0",
              status: "DEPLOYED",
              deployedAt: "2026-12-01T00:00:00.000Z",
            } as any,
          ],
        },
      ];
      await act(async () => {
        await queryClient.invalidateQueries();
      });
      for (let i = 0; i < 20 && latestModel === null; i++) {
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
        });
      }
      assert.deepEqual(
        latestModel && {
          id: (latestModel as { id: string }).id,
          modelName: (latestModel as { modelName?: string }).modelName,
        },
        { id: "ver-deployed", modelName: "YOLO11s PPE" },
      );
      assert.equal(calls.includes("/ai-models/active-version"), false);
    } finally {
      await act(async () => {
        root.unmount();
      });
      queryClient.clear();
      getMock.mock.restore();
      dom.restore();
    }
  });
});
