import "@/hooks/auth/__tests__/setup";
import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import React, { act, useState } from "react";
import { JSDOM } from "jsdom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { LocaleProvider } from "@/providers/locale-provider";
import { apiClient } from "@/lib/axios";
import { CameraLiveRulesTray } from "../detail/camera-live-rules-tray";
import { CameraLiveTelemetry } from "../detail/camera-live-telemetry";
import { CameraLiveViewport } from "../detail/camera-live-viewport";
import { CameraStudioHeader } from "../detail/camera-studio-header";
import type { CameraItem } from "@/types";

const CAM_UUID = "0194f1a2-3b4c-7d8e-9f01-23456789abcd";
const MV_UUID = "0194f1a2-3b4c-7d8e-9f01-abcdef123456";

const SAMPLE_CAMERA: CameraItem = {
  id: CAM_UUID,
  siteId: "site-1",
  name: "Cổng Chính A",
  code: "CAM-01",
  sourceType: "RTSP",
  streamUrl: "rtsp://10.0.0.5/stream1",
  status: "ONLINE",
  createdAt: "",
  updatedAt: "",
};

async function setupDom() {
  const dom = new JSDOM("<!DOCTYPE html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost:3000/cameras/" + CAM_UUID,
  });
  const prev = {
    window: globalThis.window,
    self: (globalThis as Record<string, unknown>).self,
    document: globalThis.document,
    navigator: globalThis.navigator,
    localStorage: globalThis.localStorage,
    HTMLElement: globalThis.HTMLElement,
    HTMLInputElement: globalThis.HTMLInputElement,
    Node: globalThis.Node,
    IS_REACT_ACT_ENVIRONMENT: (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT,
  };

  Object.assign(globalThis, {
    window: dom.window,
    self: dom.window,
    document: dom.window.document,
    localStorage: dom.window.localStorage,
    HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement,
    Node: dom.window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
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

function createAuthValue(permissions: string[]): AuthContextValue {
  return {
    status: "authenticated",
    user: {
      id: "user-1",
      email: "manager@ppe.local",
      fullName: "Manager",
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

const originalAdapter = apiClient.defaults.adapter;

afterEach(() => {
  apiClient.defaults.adapter = originalAdapter;
});

describe("M3 Camera Studio Live Components", () => {
  it("supports decimal draft input (1.5) and max=60 on CameraLiveRulesTray", async () => {
    const env = await setupDom();
    const container = env.dom.window.document.getElementById("root")!;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const root = env.createRoot(container);

    function Harness() {
      const [helmet, setHelmet] = useState(2);
      const [vest, setVest] = useState(4);
      const [restricted, setRestricted] = useState(2);
      return (
        <QueryClientProvider client={queryClient}>
          <LocaleProvider>
            <CameraLiveRulesTray
              canManageCamera={true}
              canManageSafety={true}
              canEditRules={true}
              isResettingRules={false}
              confirmHelmetSec={helmet}
              onConfirmHelmetSecChange={setHelmet}
              confirmVestSec={vest}
              onConfirmVestSecChange={setVest}
              confirmRestrictedSec={restricted}
              onConfirmRestrictedSecChange={setRestricted}
              confidenceThreshold={0.8}
              cooldownSec={30}
              enableNoHelmet={true}
              onEnableNoHelmetChange={() => {}}
              enableNoVest={true}
              onEnableNoVestChange={() => {}}
              enableRestrictedArea={true}
              onEnableRestrictedAreaChange={() => {}}
              enableSceneCut={true}
              onEnableSceneCutChange={() => {}}
            />
            <span data-testid="helmet-committed">{helmet}</span>
            <span data-testid="restricted-committed">{restricted}</span>
          </LocaleProvider>
        </QueryClientProvider>
      );
    }

    try {
      await act(async () => {
        root.render(<Harness />);
      });

      const helmetInput = container.querySelector('input[aria-label="Xác nhận thiếu mũ (giây)"]') as HTMLInputElement;
      assert.ok(helmetInput);
      assert.equal(helmetInput.getAttribute("min"), "1");
      assert.equal(helmetInput.getAttribute("max"), "60");

      await act(async () => {
        setNativeInputValue(helmetInput, "");
      });
      assert.equal(helmetInput.value, "");

      await act(async () => {
        setNativeInputValue(helmetInput, "1.5");
      });
      assert.equal(helmetInput.value, "1.5");
      assert.equal(container.querySelector('[data-testid="helmet-committed"]')?.textContent, "1.5");

      // Hàng 1 gồm đúng 3 ô thời gian xác nhận: Mũ · Áo · Vùng cấm
      const timersRow = container.querySelector('[data-testid="camera-live-rules-timers"]');
      assert.ok(timersRow);
      assert.match(timersRow.className, /sm:grid-cols-3/);
      const timerInputs = Array.from(timersRow.querySelectorAll("input")).map(
        (input) => input.getAttribute("aria-label"),
      );
      assert.deepEqual(timerInputs, [
        "Xác nhận thiếu mũ (giây)",
        "Xác nhận thiếu áo (giây)",
        "Xác nhận vùng cấm (giây)",
      ]);

      const restrictedInput = container.querySelector(
        'input[aria-label="Xác nhận vùng cấm (giây)"]',
      ) as HTMLInputElement;
      assert.ok(restrictedInput);
      assert.equal(restrictedInput.disabled, false);
      assert.equal(restrictedInput.getAttribute("max"), "60");
      assert.match(timersRow.textContent ?? "", /Vùng cấm/);
      await act(async () => {
        setNativeInputValue(restrictedInput, "6.5");
      });
      assert.equal(container.querySelector('[data-testid="restricted-committed"]')?.textContent, "6.5");
    } finally {
      await act(async () => {
        root.unmount();
      });
      env.cleanup();
    }
  });

  it("clears retryTimerRef and unmounts MJPEG img immediately when stopping, and displays Sandbox vs Production 24/7 badges", async () => {
    const env = await setupDom();
    const container = env.dom.window.document.getElementById("root")!;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const root = env.createRoot(container);
    let reloadCount = 0;

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <LocaleProvider>
              <CameraStudioHeader
                camera={SAMPLE_CAMERA}
                activeTab="live"
                onTabChange={() => {}}
                engineOnline={true}
                engineError={null}
                liveStatus="running"
                dispatchEnabled={true}
                models={[]}
                activeModelName="yolo11s.pt"
                incidentsCount={0}
                isRefreshing={false}
                canManage={true}
                onRefreshAll={() => {}}
                onOpenPing={() => {}}
                onOpenEdit={() => {}}
              />
              <CameraLiveViewport
                liveCameraId="CAM-01"
                cameraName="Cổng Chính A"
                stats={{
                  camera_id: "CAM-01",
                  status: "running",
                  dispatch_enabled: false,
                  metrics: { fps: 20, ai_fps_actual: 10 },
                }}
                streamNonce={1000}
                isStarting={false}
                isStopping={false}
                canStart={true}
                canManageCamera={true}
                onStartStream={() => {}}
                onReloadStream={() => {
                  reloadCount += 1;
                }}
              />
            </LocaleProvider>
          </QueryClientProvider>,
        );
      });

      assert.ok(
        container.querySelector('[data-testid="studio-dispatch-mode-badge"]')?.textContent?.includes("Production 24/7"),
      );
      assert.ok(
        container.querySelector('[data-testid="live-dispatch-mode-badge"]')?.textContent?.includes("Sandbox (Test"),
      );

      const img = container.querySelector('img[alt="AI Live MJPEG Stream CAM-01"]') as HTMLImageElement;
      assert.ok(img);

      // Simulate MJPEG frame error scheduling the 1500ms retry timer, then stop immediately
      await act(async () => {
        img.dispatchEvent(new window.Event("error"));
      });

      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <LocaleProvider>
              <CameraLiveViewport
                liveCameraId="CAM-01"
                cameraName="Cổng Chính A"
                stats={{
                  camera_id: "CAM-01",
                  status: "running",
                  dispatch_enabled: false,
                }}
                streamNonce={1000}
                isStarting={false}
                isStopping={true}
                canStart={true}
                canManageCamera={true}
                onStartStream={() => {}}
                onReloadStream={() => {
                  reloadCount += 1;
                }}
              />
            </LocaleProvider>
          </QueryClientProvider>,
        );
      });

      assert.equal(container.querySelector('img[alt="AI Live MJPEG Stream CAM-01"]'), null);

      // Wait > 1500ms to prove retryTimerRef was cancelled on stop
      await act(async () => {
        await new Promise((r) => setTimeout(r, 1650));
      });
      assert.equal(reloadCount, 0);
    } finally {
      await act(async () => {
        root.unmount();
      });
      env.cleanup();
    }
  });

  it("does not render manual Save Telemetry panel in CameraLiveTelemetry (AI service pushes telemetry automatically)", async () => {
    const env = await setupDom();
    const container = env.dom.window.document.getElementById("root")!;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const root = env.createRoot(container);
    const postedBodies: unknown[] = [];

    apiClient.defaults.adapter = async (config) => {
      if (config.url === "/statistics/record-ai-performance") {
        const body = typeof config.data === "string" ? JSON.parse(config.data) : config.data;
        postedBodies.push(body);
        return {
          status: 201,
          statusText: "Created",
          headers: {},
          config,
          data: { success: true, data: { id: "stat-cam-1", ...body } },
        };
      }
      return {
        status: 200,
        statusText: "OK",
        headers: {},
        config,
        data: { success: true, data: {} },
      };
    };

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <AuthContext.Provider value={createAuthValue(["PPE_MODEL_MANAGE"])}>
              <LocaleProvider>
                <CameraLiveTelemetry
                  stats={{
                    camera_id: "CAM-01",
                    camera_uuid: CAM_UUID,
                    model_version_id: MV_UUID,
                    status: "running",
                    metrics: {
                      fps: 26.2,
                      ai_fps_actual: 14.5,
                      inference_latency_ms: 17.8,
                      p95_latency_ms: 25.1,
                      e2e_alert_latency_ms: 195,
                      frames_processed: 420,
                    },
                  }}
                  galleryCount={3}
                  onOpenGallery={() => {}}
                />
              </LocaleProvider>
            </AuthContext.Provider>
          </QueryClientProvider>,
        );
      });

      const saveBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Lưu hiệu năng AI"),
      );
      // AI service tự đẩy telemetry định kỳ về Reporting -> không còn nút lưu thủ công
      assert.equal(saveBtn, undefined);
      assert.ok(!container.textContent?.includes("Ghi nhận Hiệu năng AI"));
      assert.equal(postedBodies.length, 0);
    } finally {
      await act(async () => {
        root.unmount();
      });
      env.cleanup();
    }
  });
});
