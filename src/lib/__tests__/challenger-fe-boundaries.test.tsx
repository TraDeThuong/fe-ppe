import "@/hooks/auth/__tests__/setup";
import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import React, { act } from "react";
import { JSDOM } from "jsdom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { LocaleProvider } from "@/providers/locale-provider";
import { analyticsSummaryToBreakdown } from "../incident-counts";
import { buildRecordAiPerformancePayload } from "@/services/ai-metrics.service";
import {
  batchVerifyIncidentIds,
  useNotificationIncidentExistence,
} from "@/hooks/notifications/use-notification-enrichment";
import { NotificationDetailPanel } from "@/components/features/notifications/notification-detail-panel";
import { LiveStreamPanel } from "@/components/features/ai-test/live-stream-panel";
import { apiClient } from "@/lib/axios";
import { aiSandboxService } from "@/services/ai-test.service";
import {
  clearDeletedIncidentsRegistryForTests,
  incidentService,
} from "@/services/incident.service";
import type { IncidentAnalyticsSummary, MeDto, NotificationItemDto } from "@/types";
import type { ModelInfo } from "@/types/ai-test.types";

const CAM_UUID = "0194f1a2-3b4c-7d8e-9f01-23456789abcd";
const INC_EXISTS = "0194f1a2-3b4c-7d8e-9f01-000000000001";
const INC_DELETED = "0194f1a2-3b4c-7d8e-9f01-000000000002";

const MOCK_MODELS: ModelInfo[] = [
  { name: "yolo11s.pt", path: "/models/yolo11s.pt", size_mb: 22.1, is_default: true },
];

async function setupDom(url = "http://localhost:3000/notifications") {
  const dom = new JSDOM("<!DOCTYPE html><html><body><div id='root'></div></body></html>", { url });
  const prev = {
    window: globalThis.window,
    self: (globalThis as Record<string, unknown>).self,
    document: globalThis.document,
    navigator: globalThis.navigator,
    localStorage: globalThis.localStorage,
    HTMLElement: globalThis.HTMLElement,
    HTMLInputElement: globalThis.HTMLInputElement,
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

function makeUser(permissions: string[]): MeDto {
  return {
    id: "u-1",
    email: "user@ppe.local",
    fullName: "Test User",
    avatarUrl: null,
    phoneNumber: null,
    role: "SAFETY_OFFICER",
    roleId: "r-1",
    permissions,
    isActive: true,
    twoFactorEnabled: false,
    createdAt: "2026-12-01T00:00:00Z",
  };
}

const origAdapter = apiClient.defaults.adapter;
const origGetIncidents = incidentService.getIncidents;
const origGetIncidentById = incidentService.getIncidentById;
const origSandbox = {
  listLiveVideos: aiSandboxService.listLiveVideos,
  listLiveSessions: aiSandboxService.listLiveSessions,
  getLiveStats: aiSandboxService.getLiveStats,
  stopLiveStream: aiSandboxService.stopLiveStream,
};

afterEach(() => {
  apiClient.defaults.adapter = origAdapter;
  incidentService.getIncidents = origGetIncidents;
  incidentService.getIncidentById = origGetIncidentById;
  aiSandboxService.listLiveVideos = origSandbox.listLiveVideos;
  aiSandboxService.listLiveSessions = origSandbox.listLiveSessions;
  aiSandboxService.getLiveStats = origSandbox.getLiveStats;
  aiSandboxService.stopLiveStream = origSandbox.stopLiveStream;
  clearDeletedIncidentsRegistryForTests();
});

describe("Challenger FE Boundary & Race Probes", () => {
  it("analyticsSummaryToBreakdown handles partial/empty/zero counts cleanly", () => {
    const empty: IncidentAnalyticsSummary = {
      totalIncidents: 0,
      openIncidents: 0,
      resolvedIncidents: 0,
      trueViolations: 0,
      falseAlarms: 0,
      meanTimeToResolveHours: 0,
      severityBreakdown: {
        CRITICAL: { count: 0, resolved: 0, actualMttrMinutes: 0 },
      },
      byViolationType: [
        { violationType: "NO_HELMET", severity: "HIGH", count: 0 },
      ],
      byCamera: [],
      byDate: [],
      byHour: [],
      dailyRollupRows: [],
    };
    const res = analyticsSummaryToBreakdown(empty);
    assert.deepEqual(res.bySeverity, { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 });
    assert.deepEqual(res.byViolationType, {
      NO_HELMET: 0,
      NO_VEST: 0,
      RESTRICTED_AREA: 0,
      MULTI_VIOLATION: 0,
    });
  });

  it("BUG REPRO: analyticsSummaryToBreakdown should normalize mixed-case violationType keys in byViolationType", () => {
    const mixed: IncidentAnalyticsSummary = {
      totalIncidents: 8,
      openIncidents: 8,
      resolvedIncidents: 0,
      trueViolations: 0,
      falseAlarms: 0,
      meanTimeToResolveHours: 0,
      severityBreakdown: {},
      byViolationType: [
        { violationType: "no_helmet", severity: "HIGH", count: 5 },
        { violationType: "No_Vest", severity: "low", count: 3 },
      ],
      byCamera: [],
      byDate: [],
      byHour: [],
      dailyRollupRows: [],
    };
    const res = analyticsSummaryToBreakdown(mixed);
    assert.deepEqual(res.byViolationType, {
      NO_HELMET: 5,
      NO_VEST: 3,
      RESTRICTED_AREA: 0,
      MULTI_VIOLATION: 0,
    });
  });

  it("buildRecordAiPerformancePayload enforces fps/latencyMs bounds, omits non-UUID modelVersionId, and clamps frameCount=0 to 1", () => {
    assert.throws(
      () => buildRecordAiPerformancePayload({ cameraId: CAM_UUID, fps: 0, latencyMs: 10 }),
      /fps must be a positive number/,
    );
    assert.throws(
      () => buildRecordAiPerformancePayload({ cameraId: CAM_UUID, fps: 20, latencyMs: 0 }),
      /latencyMs must be a positive number/,
    );

    const clamped = buildRecordAiPerformancePayload({
      cameraId: CAM_UUID,
      modelVersionId: "yolov8n.pt",
      fps: 300,
      latencyMs: 20_000,
      frameCount: 0,
      statDate: "2026-12-05",
    });

    assert.equal(clamped.fps, 240);
    assert.equal(clamped.latencyMs, 10_000);
    assert.equal(clamped.frameCount, 1);
    assert.equal("modelVersionId" in clamped, false);
  });

  it("batchVerifyIncidentIds chunks >100 IDs (250 -> 100,100,50) and handles partial deletion", async () => {
    const ids = Array.from({ length: 250 }, (_, i) => {
      const hex = i.toString(16).padStart(4, "0");
      return `0194f1a2-3b4c-7d8e-9f01-00000000${hex}`;
    });
    const chunks: number[] = [];
    const existing = await batchVerifyIncidentIds(ids, async (params) => {
      const batch = Array.isArray(params.ids) ? params.ids : [];
      chunks.push(batch.length);
      return {
        items: batch.filter((_, idx) => idx % 2 === 0).map((id) => ({ id })),
        meta: { page: 1, limit: batch.length, total: batch.length, totalPages: 1 },
      };
    });

    assert.deepEqual(chunks, [100, 100, 50]);
    assert.equal(existing.size, 125);
  });

  it("NotificationDetailPanel transitions loading -> deleted with zero 404 detail calls, and unavailable without PPE_INCIDENT_READ", async () => {
    const env = await setupDom();
    const container = env.dom.window.document.getElementById("root")!;
    const root = env.createRoot(container);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });

    let resolveBatch!: (val: any) => void;
    const batchPromise = new Promise((r) => {
      resolveBatch = r;
    });
    const detailCalls: string[] = [];
    const listCalls: unknown[] = [];

    incidentService.getIncidents = (async (params: any) => {
      listCalls.push(params);
      return batchPromise;
    }) as any;
    incidentService.getIncidentById = (async (id: string) => {
      detailCalls.push(id);
      throw new Error("Should never fire GET /incidents/:id for deleted or unverified incident");
    }) as any;

    const notif: NotificationItemDto = {
      id: "n-deleted",
      userId: "u-1",
      incidentId: INC_DELETED,
      templateId: null,
      channel: "IN_APP",
      title: "Cảnh báo vi phạm PPE",
      content: "Thiếu mũ",
      severity: "HIGH",
      status: "SENT",
      isRead: false,
      sentAt: "2026-12-05T10:00:00Z",
      readAt: null,
      createdAt: "2026-12-05T10:00:00Z",
    };

    function Harness({ permissions }: { permissions: string[] }) {
      const authVal: AuthContextValue = {
        user: makeUser(permissions),
        status: "authenticated",
        logout: async () => {},
        setUser: () => {},
      };
      const { statusMap } = useNotificationIncidentExistence([notif]);
      return (
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={authVal}>
            <LocaleProvider>
              <div data-testid="existence-status">{statusMap.get(INC_DELETED) ?? "none"}</div>
              <NotificationDetailPanel
                notification={notif}
                incidentStatus={statusMap.get(INC_DELETED)}
              />
            </LocaleProvider>
          </AuthContext.Provider>
        </QueryClientProvider>
      );
    }

    function Wrapper({ permissions }: { permissions: string[] }) {
      const authVal: AuthContextValue = {
        user: makeUser(permissions),
        status: "authenticated",
        logout: async () => {},
        setUser: () => {},
      };
      return (
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={authVal}>
            <LocaleProvider>
              <Inner notif={notif} />
            </LocaleProvider>
          </AuthContext.Provider>
        </QueryClientProvider>
      );
    }

    function Inner({ notif: item }: { notif: NotificationItemDto }) {
      const { statusMap } = useNotificationIncidentExistence([item]);
      return (
        <>
          <div data-testid="existence-status">{statusMap.get(INC_DELETED) ?? "none"}</div>
          <NotificationDetailPanel
            notification={item}
            incidentStatus={statusMap.get(INC_DELETED)}
          />
        </>
      );
    }
    void Harness;

    try {
      // 1. User lacking PPE_INCIDENT_READ -> unavailable, no deleted banner, no API calls
      await act(async () => {
        root.render(<Wrapper permissions={["NOTIFICATION_READ"]} />);
      });
      assert.equal(container.querySelector('[data-testid="existence-status"]')?.textContent, "unavailable");
      assert.equal(container.querySelector('[data-testid="notification-deleted-incident-banner"]'), null);
      assert.equal(listCalls.length, 0);

      // 2. User with PPE_INCIDENT_READ -> loading initially (no premature deleted banner)
      await act(async () => {
        root.render(<Wrapper permissions={["NOTIFICATION_READ", "PPE_INCIDENT_READ"]} />);
      });
      assert.equal(container.querySelector('[data-testid="existence-status"]')?.textContent, "loading");
      assert.equal(container.querySelector('[data-testid="notification-deleted-incident-banner"]'), null);

      // 3. Batch verify resolves with empty items -> transitions to deleted with 0 GET /incidents/:id calls
      await act(async () => {
        resolveBatch({
          items: [],
          meta: { page: 1, limit: 1, total: 0, totalPages: 0 },
        });
        await Promise.resolve();
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });
      assert.equal(container.querySelector('[data-testid="existence-status"]')?.textContent, "deleted");
      assert.ok(container.querySelector('[data-testid="notification-deleted-incident-banner"]'));
      assert.equal(detailCalls.length, 0);
    } finally {
      await act(async () => {
        root.unmount();
      });
      queryClient.clear();
      env.cleanup();
    }
  });

  it("SustainDecimalInput handles '', '1.', '1.5', '0.5', '999', blur revert, and stopLiveStream ignores stale in-flight stats", async () => {
    const env = await setupDom("http://localhost:3000/ai-metrics/test");
    const container = env.dom.window.document.getElementById("root")!;
    const root = env.createRoot(container);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });

    let resolveInFlightStats!: (val: any) => void;
    let statsCall = 0;

    aiSandboxService.listLiveVideos = async () => [{ filename: "demo.mp4", size_mb: 2 }];
    aiSandboxService.listLiveSessions = async () => [
      { camera_id: "CAM-01", status: "running", dispatch_enabled: false },
    ];
    aiSandboxService.getLiveStats = async (camId) => {
      statsCall += 1;
      if (statsCall === 1) {
        return {
          camera_id: camId,
          status: "running",
          dispatch_enabled: false,
          metrics: { fps: 25, ai_fps_actual: 15, inference_latency_ms: 18 },
        };
      }
      return new Promise((r) => {
        resolveInFlightStats = r;
      });
    };
    aiSandboxService.stopLiveStream = async () => ({ status: "stopped" });

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <AuthContext.Provider
              value={{
                user: makeUser([]),
                status: "authenticated",
                logout: async () => {},
                setUser: () => {},
              }}
            >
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

      // Wait for first poll + second poll (800ms) to become in-flight
      await act(async () => {
        await new Promise((r) => setTimeout(r, 900));
      });
      assert.ok(statsCall >= 2, "Expected second poll to be in-flight before stop");

      const stopBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Dừng Stream"),
      ) as HTMLButtonElement;
      assert.ok(stopBtn);

      aiSandboxService.listLiveSessions = async () => [];
      await act(async () => {
        stopBtn.click();
      });

      // Resolve stale in-flight stats AFTER stop -> must NOT revive running <img>!
      await act(async () => {
        resolveInFlightStats?.({
          camera_id: "CAM-01",
          status: "running",
          dispatch_enabled: false,
          metrics: { fps: 25, ai_fps_actual: 15 },
        });
        await Promise.resolve();
      });
      assert.equal(container.querySelector('img[alt="AI Live MJPEG Stream CAM-01"]'), null);

      // Expand config & probe SustainDecimalInput boundary strings
      const toggleBtn = container.querySelector('button[aria-expanded="false"]') as HTMLButtonElement;
      await act(async () => {
        toggleBtn.click();
      });
      const helmetInput = container.querySelector('input[aria-label="Ngưỡng mũ bảo hộ"]') as HTMLInputElement;
      assert.ok(helmetInput);

      // 1) "0.5" valid min
      await act(async () => {
        setNativeInputValue(helmetInput, "0.5");
        helmetInput.dispatchEvent(new window.FocusEvent("focusout", { bubbles: true }));
      });
      assert.equal(helmetInput.value, "0.5");

      // 2) "999" clamped to 60 on blur
      await act(async () => {
        setNativeInputValue(helmetInput, "999");
        helmetInput.dispatchEvent(new window.FocusEvent("focusout", { bubbles: true }));
      });
      assert.equal(helmetInput.value, "60");

      // 3) "" reverts to fallback (2) on blur
      await act(async () => {
        setNativeInputValue(helmetInput, "");
      });
      assert.equal(helmetInput.value, "");
      await act(async () => {
        helmetInput.dispatchEvent(new window.FocusEvent("focusout", { bubbles: true }));
      });
      assert.equal(helmetInput.value, "2");

      // 4) "1." -> "1.5"
      await act(async () => {
        setNativeInputValue(helmetInput, "1.");
        setNativeInputValue(helmetInput, "1.5");
        helmetInput.dispatchEvent(new window.FocusEvent("focusout", { bubbles: true }));
      });
      assert.equal(helmetInput.value, "1.5");
    } finally {
      await act(async () => {
        root.unmount();
      });
      queryClient.clear();
      env.cleanup();
    }
  });
});
