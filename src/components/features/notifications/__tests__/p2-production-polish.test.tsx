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
import { incidentService } from "@/services/incident.service";
import { notificationService } from "@/services/notification.service";
import { CreateNotificationTemplateModal } from "../modals/create-notification-template-modal";
import { LiveStreamPanel } from "@/components/features/ai-test/live-stream-panel";
import { CameraEvidenceGridCard } from "@/components/features/cameras/detail/camera-evidence-grid-card";
import { extractIncidentEvidencePair } from "@/components/features/cameras/camera-live-helpers";
import { clusterIncidentsByPerson } from "@/lib/incident-cluster-engine";
import type { IncidentItem, MeDto } from "@/types";
import type { ModelInfo } from "@/types/ai-test.types";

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
    sessionStorage: globalThis.sessionStorage,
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
    sessionStorage: dom.window.sessionStorage,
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

function makeAuth(role: string, permissions: string[]): AuthContextValue {
  const user: MeDto = {
    id: "01950000-0000-7000-8000-000000000001",
    email: "officer@ppe.local",
    fullName: "Safety Officer",
    avatarUrl: null,
    phoneNumber: null,
    role,
    roleId: "role-officer",
    permissions,
    isActive: true,
    twoFactorEnabled: false,
    createdAt: "2026-12-01T00:00:00Z",
  };
  return {
    status: "authenticated",
    user,
    setUser: () => {},
    logout: async () => {},
  };
}

const origAdapter = apiClient.defaults.adapter;
const origGetTemplates = notificationService.getTemplates;
const origGetDownloadUrl = incidentService.getEvidenceDownloadUrl;
const origSandbox = {
  listLiveVideos: aiSandboxService.listLiveVideos,
  listLiveSessions: aiSandboxService.listLiveSessions,
  getLiveStats: aiSandboxService.getLiveStats,
};

afterEach(() => {
  apiClient.defaults.adapter = origAdapter;
  notificationService.getTemplates = origGetTemplates;
  incidentService.getEvidenceDownloadUrl = origGetDownloadUrl;
  aiSandboxService.listLiveVideos = origSandbox.listLiveVideos;
  aiSandboxService.listLiveSessions = origSandbox.listLiveSessions;
  aiSandboxService.getLiveStats = origSandbox.getLiveStats;
});

describe("P2 Production Polish Guards", () => {
  it("CreateNotificationTemplateModal makes 0 /notifications/templates calls when closed or when user lacks template permissions", async () => {
    const env = await setupDom("http://localhost:3000/notifications");
    const container = env.dom.window.document.getElementById("root")!;
    const root = env.createRoot(container);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });

    let templateCalls = 0;
    notificationService.getTemplates = async () => {
      templateCalls += 1;
      return { data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 1 } };
    };

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <AuthContext.Provider value={makeAuth("SAFETY_OFFICER", ["NOTIFICATION_READ"])}>
              <LocaleProvider>
                <CreateNotificationTemplateModal open={false} onOpenChange={() => {}} />
              </LocaleProvider>
            </AuthContext.Provider>
          </QueryClientProvider>,
        );
      });
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <AuthContext.Provider value={makeAuth("SAFETY_OFFICER", ["NOTIFICATION_READ"])}>
              <LocaleProvider>
                <CreateNotificationTemplateModal open={true} onOpenChange={() => {}} />
              </LocaleProvider>
            </AuthContext.Provider>
          </QueryClientProvider>,
        );
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 30));
      });
      assert.equal(templateCalls, 0);
    } finally {
      await act(async () => {
        root.unmount();
      });
      queryClient.clear();
      env.cleanup();
    }
  });

  it("LiveStreamPanel stays on Sandbox mode badge while idle even when server dispatchEnabled is true", async () => {
    const env = await setupDom("http://localhost:3000/ai-metrics/test");
    const container = env.dom.window.document.getElementById("root")!;
    const root = env.createRoot(container);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });

    aiSandboxService.listLiveVideos = async () => [];
    aiSandboxService.listLiveSessions = async () => [];

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <AuthContext.Provider value={makeAuth("ADMIN", [])}>
              <LocaleProvider>
                <LiveStreamPanel
                  models={MOCK_MODELS}
                  dispatchEnabled={true}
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

      const badge = container.querySelector('[data-testid="sandbox-dispatch-mode-badge"]');
      assert.ok(badge);
      assert.ok(badge.textContent?.includes("Sandbox (Test"));
      assert.equal(badge.textContent?.includes("Production 24/7"), false);
    } finally {
      await act(async () => {
        root.unmount();
      });
      queryClient.clear();
      env.cleanup();
    }
  });

  it("CameraEvidenceGridCard resolves presigned Before/After URLs when list items only contain private storageKeys", async () => {
    const env = await setupDom("http://localhost:3000/cameras/cam-1");
    const container = env.dom.window.document.getElementById("root")!;
    const root = env.createRoot(container);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });

    const requestedUrls: Array<{ id: string; action?: string }> = [];
    incidentService.getEvidenceDownloadUrl = async (id, params) => {
      requestedUrls.push({ id, action: params?.action });
      return {
        downloadUrl: `https://signed.example.com/${id}.jpg?sig=ok`,
        expiresAt: "2026-12-06T01:00:00.000Z",
      };
    };

    const incident: IncidentItem = {
      id: "01950000-0000-7000-8000-000000000999",
      siteId: "01950000-0000-7000-8000-000000000100",
      cameraId: "01950000-0000-7000-8000-000000000200",
      violationType: "NO_HELMET",
      severity: "HIGH",
      status: "PENDING_REVIEW",
      trackId: 7,
      detectedAt: "2026-12-06T00:26:00.000Z",
      createdAt: "2026-12-06T00:26:00.000Z",
      updatedAt: "2026-12-06T00:26:00.000Z",
      evidences: [
        {
          id: "01950000-0000-7000-8000-000000000e01",
          incidentId: "01950000-0000-7000-8000-000000000999",
          cameraId: "01950000-0000-7000-8000-000000000200",
          evidenceType: "SNAPSHOT",
          storageKey: "evidences/site/cam/after.jpg",
          fileName: "after.jpg",
          mimeType: "image/jpeg",
          fileSize: 1234,
          capturedAt: "2026-12-06T00:26:00.000Z",
          createdAt: "2026-12-06T00:26:00.000Z",
        },
        {
          id: "01950000-0000-7000-8000-000000000e02",
          incidentId: "01950000-0000-7000-8000-000000000999",
          cameraId: "01950000-0000-7000-8000-000000000200",
          evidenceType: "REFERENCE_SNAPSHOT",
          storageKey: "evidences/site/cam/before_ref.jpg",
          fileName: "before_ref.jpg",
          mimeType: "image/jpeg",
          fileSize: 1234,
          capturedAt: "2026-12-06T00:25:58.000Z",
          createdAt: "2026-12-06T00:25:58.000Z",
        },
      ],
    };

    const prevPublicBase = process.env.NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL;
    process.env.NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL = "";

    const pair = extractIncidentEvidencePair(incident, "CAM-01");
    assert.equal(pair.primaryUrl, "");

    const cluster = clusterIncidentsByPerson([incident])[0];
    assert.ok(cluster);

    let inspectedItemUrl: string | undefined;

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <AuthContext.Provider value={makeAuth("SAFETY_OFFICER", ["EVIDENCE_READ"])}>
              <LocaleProvider>
                <CameraEvidenceGridCard
                  cluster={cluster}
                  pair={pair}
                  cameraCode="CAM-01"
                  onInspectResolvedItem={(item) => {
                    inspectedItemUrl = item.primaryUrl;
                  }}
                />
              </LocaleProvider>
            </AuthContext.Provider>
          </QueryClientProvider>,
        );
      });

      await act(async () => {
        await new Promise((r) => setTimeout(r, 60));
      });

      assert.equal(requestedUrls.length, 2);
      const imgs = Array.from(container.querySelectorAll("img"));
      assert.equal(imgs.length, 2);
      assert.ok(imgs.some((img) => img.getAttribute("src")?.includes("01950000-0000-7000-8000-000000000e01")));
      assert.ok(imgs.some((img) => img.getAttribute("src")?.includes("01950000-0000-7000-8000-000000000e02")));
      assert.equal(container.textContent?.includes("Chưa có ảnh đính kèm"), false);

      const zoomBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("B/A"),
      ) as HTMLButtonElement;
      assert.ok(zoomBtn);
      await act(async () => {
        zoomBtn.click();
      });
      assert.ok(inspectedItemUrl?.includes("01950000-0000-7000-8000-000000000e01"));
    } finally {
      if (prevPublicBase === undefined) {
        delete process.env.NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL;
      } else {
        process.env.NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL = prevPublicBase;
      }
      await act(async () => {
        root.unmount();
      });
      queryClient.clear();
      env.cleanup();
    }
  });
});
