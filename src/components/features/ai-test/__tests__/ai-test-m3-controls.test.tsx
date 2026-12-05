import "@/hooks/auth/__tests__/setup";
import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import React, { act } from "react";
import { JSDOM } from "jsdom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { LocaleProvider } from "@/providers/locale-provider";
import { apiClient } from "@/lib/axios";
import { aiSandboxService } from "@/services/ai-test.service";
import {
  AiTestHeader,
  LiveStreamPanel,
  OfflinePlayerPanel,
} from "../index";
import type { ModelInfo } from "@/types/ai-test.types";

const MOCK_MODELS: ModelInfo[] = [
  { name: "yolo11s.pt", path: "/models/yolo11s.pt", size_mb: 22.1, is_default: true },
];

const CAM_UUID = "0194f1a2-3b4c-7d8e-9f01-23456789abcd";

async function setupDom() {
  const dom = new JSDOM("<!DOCTYPE html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost:3000/ai-metrics/test",
  });
  const prev = {
    window: globalThis.window,
    self: (globalThis as Record<string, unknown>).self,
    document: globalThis.document,
    navigator: globalThis.navigator,
    localStorage: globalThis.localStorage,
    HTMLElement: globalThis.HTMLElement,
    HTMLInputElement: globalThis.HTMLInputElement,
    MutationObserver: (globalThis as Record<string, unknown>).MutationObserver,
    Node: globalThis.Node,
    fetch: globalThis.fetch,
    IS_REACT_ACT_ENVIRONMENT: (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT,
  };

  Object.assign(globalThis, {
    window: dom.window,
    self: dom.window,
    document: dom.window.document,
    localStorage: dom.window.localStorage,
    HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement,
    MutationObserver: dom.window.MutationObserver,
    Node: dom.window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async () =>
      new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
  });
  Object.defineProperty(globalThis, "navigator", {
    value: dom.window.navigator,
    configurable: true,
    writable: true,
  });

  const { createRoot } = await import("react-dom/client");

  return {
    dom,
    createRoot,
    cleanup() {
      Object.assign(globalThis, prev);
      dom.window.close();
    },
  };
}

function setNativeInputValue(input: HTMLInputElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  );
  descriptor?.set?.call(input, value);
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
  input.dispatchEvent(new window.Event("change", { bubbles: true }));
}

const originalAdapter = apiClient.defaults.adapter;
const originalMethods = {
  listLiveVideos: aiSandboxService.listLiveVideos,
  listLiveSessions: aiSandboxService.listLiveSessions,
  getLiveStats: aiSandboxService.getLiveStats,
  startLiveStream: aiSandboxService.startLiveStream,
  stopLiveStream: aiSandboxService.stopLiveStream,
};

afterEach(() => {
  apiClient.defaults.adapter = originalAdapter;
  aiSandboxService.listLiveVideos = originalMethods.listLiveVideos;
  aiSandboxService.listLiveSessions = originalMethods.listLiveSessions;
  aiSandboxService.getLiveStats = originalMethods.getLiveStats;
  aiSandboxService.startLiveStream = originalMethods.startLiveStream;
  aiSandboxService.stopLiveStream = originalMethods.stopLiveStream;
});

function createAuthValue(permissions: string[]): AuthContextValue {
  return {
    status: "authenticated",
    user: {
      id: "user-1",
      email: "admin@ppe.local",
      fullName: "Admin",
      avatarUrl: null,
      phoneNumber: null,
      role: "SAFETY_MANAGER",
      roleId: "role-1",
      isActive: true,
      twoFactorEnabled: false,
      createdAt: "",
      permissions,
    },
    setUser: () => {},
    logout: async () => {},
  };
}

describe("M3 AI Test Sandbox Controls & Race Guards", () => {
  it("renders Sandbox vs Production 24/7 mode badges and Tab 02 offlineJobsSupported === false badge", async () => {
    const env = await setupDom();
    const container = env.dom.window.document.getElementById("root")!;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const root = env.createRoot(container);

    aiSandboxService.listLiveVideos = async () => [];
    aiSandboxService.listLiveSessions = async () => [];

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <AuthContext.Provider value={createAuthValue([])}>
              <LocaleProvider>
                <AiTestHeader
                  activeTab="live"
                  onTabChange={() => {}}
                  backendOnline={true}
                  backendError={null}
                  models={MOCK_MODELS}
                  activeLiveCameraId={null}
                  activeJobId={null}
                  offlineJobsSupported={false}
                  galleryCount={0}
                  isRefreshing={false}
                  onRefreshAll={() => {}}
                />
                <LiveStreamPanel
                  models={MOCK_MODELS}
                  dispatchEnabled={false}
                  activeCameraId={null}
                  onActiveCameraChange={() => {}}
                  onLiveEvidencesChange={() => {}}
                  onInspectEvidence={() => {}}
                  onOpenGallery={() => {}}
                />
                <OfflinePlayerPanel
                  models={MOCK_MODELS}
                  jobs={[]}
                  offlineJobsSupported={false}
                  onRefreshJobs={async () => {}}
                  activeJobId={null}
                  onActiveJobChange={() => {}}
                  onJobEvidencesChange={() => {}}
                  onInspectEvidence={() => {}}
                />
              </LocaleProvider>
            </AuthContext.Provider>
          </QueryClientProvider>,
        );
      });

      const text = container.textContent ?? "";
      assert.ok(text.includes("Chỉ Sandbox"));
      assert.ok(container.querySelector('[data-testid="offline-jobs-unsupported-badge"]'));
      assert.ok(
        container.querySelector('[data-testid="sandbox-dispatch-mode-badge"]')?.textContent?.includes("Sandbox (Test"),
      );
    } finally {
      await act(async () => {
        root.unmount();
      });
      env.cleanup();
    }
  });

  it("allows typing decimal values like 1.5 cleanly with max=60 on Sustain Mũ / Áo without jumping to 25", async () => {
    const env = await setupDom();
    const container = env.dom.window.document.getElementById("root")!;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const root = env.createRoot(container);

    aiSandboxService.listLiveVideos = async () => [];
    aiSandboxService.listLiveSessions = async () => [];

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <AuthContext.Provider value={createAuthValue([])}>
              <LocaleProvider>
                <LiveStreamPanel
                  models={MOCK_MODELS}
                  activeCameraId={null}
                  onActiveCameraChange={() => {}}
                  onLiveEvidencesChange={() => {}}
                  onInspectEvidence={() => {}}
                  onOpenGallery={() => {}}
                />
              </LocaleProvider>
            </AuthContext.Provider>
          </QueryClientProvider>,
        );
      });

      const toggleBtn = container.querySelector('button[aria-expanded="false"]') as HTMLButtonElement;
      await act(async () => {
        toggleBtn.click();
      });

      const helmetInput = container.querySelector('input[aria-label="Sustain Mũ (s)"]') as HTMLInputElement;
      assert.ok(helmetInput);
      assert.equal(helmetInput.getAttribute("max"), "60");
      assert.equal(helmetInput.getAttribute("min"), "0.5");

      await act(async () => {
        setNativeInputValue(helmetInput, "");
      });
      // Clearing must NOT jump back to fallback "2"
      assert.equal(helmetInput.value, "");

      await act(async () => {
        setNativeInputValue(helmetInput, "1.5");
      });
      assert.equal(helmetInput.value, "1.5");

      await act(async () => {
        helmetInput.dispatchEvent(new window.FocusEvent("focusout", { bubbles: true }));
      });
      assert.equal(helmetInput.value, "1.5");
      assert.ok((container.textContent ?? "").includes("1.5s/4s"));
    } finally {
      await act(async () => {
        root.unmount();
      });
      env.cleanup();
    }
  });

  it("prevents post-stop getLiveStats polling, keeps active stream intact when stopping another session, and saves AI telemetry when authorized", async () => {
    const env = await setupDom();
    const container = env.dom.window.document.getElementById("root")!;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const root = env.createRoot(container);

    let statsCallCount = 0;
    const stoppedCalls: string[] = [];
    const recordedBodies: unknown[] = [];

    apiClient.defaults.adapter = async (config) => {
      if (config.url === "/cameras") {
        return {
          status: 200,
          statusText: "OK",
          headers: {},
          config,
          data: {
            success: true,
            data: [
              {
                id: CAM_UUID,
                siteId: "site-1",
                name: "Cổng Chính",
                code: "CAM-01",
                sourceType: "RTSP",
                streamUrl: "rtsp://10.0.0.1/stream",
                status: "ONLINE",
                createdAt: "",
                updatedAt: "",
              },
            ],
            meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
          },
        };
      }
      if (config.url === "/statistics/record-ai-performance") {
        const body = typeof config.data === "string" ? JSON.parse(config.data) : config.data;
        recordedBodies.push(body);
        return {
          status: 201,
          statusText: "Created",
          headers: {},
          config,
          data: { success: true, data: { id: "stat-1", ...body } },
        };
      }
      return { status: 200, statusText: "OK", headers: {}, config, data: { success: true, data: [] } };
    };

    aiSandboxService.listLiveVideos = async () => [
      { filename: "demo.mp4", size_mb: 5.2 },
    ];
    aiSandboxService.listLiveSessions = async () => [
      {
        camera_id: "CAM-01",
        camera_uuid: CAM_UUID,
        status: "running",
        dispatch_enabled: false,
      },
      {
        camera_id: "CAM-OTHER",
        status: "running",
        dispatch_enabled: false,
      },
    ];
    aiSandboxService.getLiveStats = async (camId) => {
      statsCallCount += 1;
      return {
        camera_id: camId,
        camera_uuid: CAM_UUID,
        status: "running",
        dispatch_enabled: false,
        metrics: {
          fps: 24.5,
          ai_fps_actual: 12.1,
          inference_latency_ms: 19.4,
          frames_processed: 250,
        },
      };
    };
    aiSandboxService.stopLiveStream = async (camId) => {
      stoppedCalls.push(camId);
      return { status: "stopped" };
    };

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <AuthContext.Provider value={createAuthValue(["PPE_MODEL_MANAGE", "PPE_CAMERA_READ"])}>
              <LocaleProvider>
                <LiveStreamPanel
                  models={MOCK_MODELS}
                  activeCameraId="CAM-01"
                  onActiveCameraChange={() => {}}
                  onLiveEvidencesChange={() => {}}
                  onInspectEvidence={() => {}}
                  onOpenGallery={() => {}}
                />
              </LocaleProvider>
            </AuthContext.Provider>
          </QueryClientProvider>,
        );
      });

      // Wait for initial stats + cameras fetch
      await act(async () => {
        await new Promise((r) => setTimeout(r, 40));
      });

      assert.ok(container.querySelector('img[alt="AI Live MJPEG Stream CAM-01"]'));
      assert.ok(statsCallCount >= 1);

      // Save Telemetry button should be enabled and submit valid payload
      const saveTelemetryBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Lưu hiệu năng AI"),
      ) as HTMLButtonElement;
      assert.ok(saveTelemetryBtn);
      assert.equal(saveTelemetryBtn.disabled, false);

      await act(async () => {
        saveTelemetryBtn.click();
      });
      assert.equal(recordedBodies.length, 1);
      assert.equal((recordedBodies[0] as { cameraId: string }).cameraId, CAM_UUID);
      assert.equal((recordedBodies[0] as { fps: number }).fps, 24.5);
      assert.equal((recordedBodies[0] as { latencyMs: number }).latencyMs, 19.4);

      // Expand config to stop background session CAM-OTHER without affecting active CAM-01
      const toggleBtn = container.querySelector('button[aria-expanded="false"]') as HTMLButtonElement;
      await act(async () => {
        toggleBtn.click();
      });
      const stopOtherBtn = container.querySelector('button[title="Dừng CAM-OTHER"]') as HTMLButtonElement;
      assert.ok(stopOtherBtn);
      await act(async () => {
        stopOtherBtn.click();
      });
      assert.deepEqual(stoppedCalls, ["CAM-OTHER"]);
      // Active CAM-01 stream <img> must remain mounted
      assert.ok(container.querySelector('img[alt="AI Live MJPEG Stream CAM-01"]'));

      // Now stop active CAM-01 -> immediately unmounts <img> and never calls getLiveStats after stop
      const countBeforeStop = statsCallCount;
      const stopActiveBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Dừng Stream"),
      ) as HTMLButtonElement;
      assert.ok(stopActiveBtn);

      aiSandboxService.listLiveSessions = async () => [];
      await act(async () => {
        stopActiveBtn.click();
      });

      assert.deepEqual(stoppedCalls, ["CAM-OTHER", "CAM-01"]);
      assert.equal(container.querySelector('img[alt="AI Live MJPEG Stream CAM-01"]'), null);
      assert.equal(statsCallCount, countBeforeStop);
    } finally {
      await act(async () => {
        root.unmount();
      });
      env.cleanup();
    }
  });

  it("does not poll getLiveStats while startLiveStream is still in flight on a stopped activeCameraId", async () => {
    const env = await setupDom();
    const container = env.dom.window.document.getElementById("root")!;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const root = env.createRoot(container);

    let statsCalls = 0;
    let resolveStart!: (value: { camera_id: string; status: string; dispatch_enabled: boolean }) => void;
    const startPromise = new Promise<{ camera_id: string; status: string; dispatch_enabled: boolean }>(
      (resolve) => {
        resolveStart = resolve;
      },
    );

    aiSandboxService.listLiveVideos = async () => [{ filename: "demo.mp4", size_mb: 2.0 }];
    aiSandboxService.listLiveSessions = async () => [];
    aiSandboxService.startLiveStream = async () => startPromise;
    aiSandboxService.getLiveStats = async (camId) => {
      statsCalls += 1;
      return {
        camera_id: camId,
        status: "running",
        dispatch_enabled: false,
        metrics: { fps: 24, ai_fps_actual: 12, inference_latency_ms: 15 },
      };
    };

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <AuthContext.Provider value={createAuthValue([])}>
              <LocaleProvider>
                <LiveStreamPanel
                  models={MOCK_MODELS}
                  activeCameraId="CAM-01"
                  onActiveCameraChange={() => {}}
                  onLiveEvidencesChange={() => {}}
                  onInspectEvidence={() => {}}
                  onOpenGallery={() => {}}
                />
              </LocaleProvider>
            </AuthContext.Provider>
          </QueryClientProvider>,
        );
      });

      await act(async () => {
        await new Promise((r) => setTimeout(r, 30));
      });
      assert.equal(statsCalls, 0);

      const startBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Bắt đầu Stream"),
      ) as HTMLButtonElement;
      assert.ok(startBtn);
      assert.equal(startBtn.disabled, false);

      // Click Start: startLiveStream is pending (isStarting === true)
      await act(async () => {
        startBtn.click();
        await new Promise((r) => setTimeout(r, 30));
      });
      // Must NOT fire pre-start getLiveStats 404 while startLiveStream is in flight
      assert.equal(statsCalls, 0);

      // Once startLiveStream resolves, polling starts cleanly
      await act(async () => {
        resolveStart({ camera_id: "CAM-01", status: "initializing", dispatch_enabled: false });
        await new Promise((r) => setTimeout(r, 30));
      });
      assert.ok(statsCalls >= 1);
    } finally {
      await act(async () => {
        root.unmount();
      });
      env.cleanup();
    }
  });
});
