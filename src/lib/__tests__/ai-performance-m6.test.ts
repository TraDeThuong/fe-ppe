import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import {
  computeAlertQualitySummary,
  resolveAiPerformance,
  resolveCameraAiHealth,
} from "../ai-performance";
import { proxyStudioResource } from "../ai-studio-proxy";
import { __resetApiAuthCache } from "../server-api-auth";
import type {
  AiModelDto,
  AiPerformanceResponse,
  CameraItem,
  CameraStatDto,
  StatisticsSummaryDto,
} from "@/types";

describe("Mục 6 AI Performance & Alert Quality helpers", () => {
  it("includes resolvedCount in reviewedCount and accuracyRate for both global and camera scopes", () => {
    const summary: StatisticsSummaryDto = {
      totalIncidents: 12,
      openIncidents: 2,
      resolvedIncidents: 5,
      trueViolations: 8,
      falseAlarms: 2,
      falseAlarmRate: 20.0,
      complianceRate: 80,
      meanTimeToResolveHours: 1.5,
    };

    const globalResult = computeAlertQualitySummary(summary, [], undefined);
    assert.ok(globalResult);
    assert.equal(globalResult.confirmedCount, 8);
    assert.equal(globalResult.falseAlarmCount, 2);
    assert.equal(globalResult.reviewedCount, 10);
    assert.equal(globalResult.falseAlarmRate, 20.0);
    assert.equal(globalResult.accuracyRate, 80.0);

    const rankings: CameraStatDto[] = [
      {
        cameraId: "cam-1",
        cameraName: "Cổng chính",
        totalViolations: 10,
        confirmedCount: 3,
        resolvedCount: 5,
        falseAlarmCount: 2,
      },
    ];
    const camResult = computeAlertQualitySummary(summary, rankings, "cam-1");
    assert.ok(camResult);
    assert.equal(camResult.reviewedCount, 10);
    assert.equal(camResult.falseAlarmRate, 20.0);
    assert.equal(camResult.accuracyRate, 80.0);
    assert.equal(camResult.openCount, 0);
  });

  it("retains modelVersionId=null rows under All Models, tracks true min/max latency >= P95, and weights e2e by e2eAlertCount", () => {
    const models: AiModelDto[] = [
      {
        id: "mdl-1",
        name: "YOLO11 PPE",
        code: "yolo11-ppe",
        modelType: "OBJECT_DETECTION",
        status: "ACTIVE",
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
        versions: [
          {
            id: "ver-active",
            modelId: "mdl-1",
            version: "3.0.0",
            modelPath: "models/yolo11s.pt",
            framework: "PyTorch",
            inputSize: "640x640",
            status: "DEPLOYED",
            createdAt: "2026-12-01T00:00:00Z",
          },
        ],
      },
    ];

    const perfResponse: AiPerformanceResponse = {
      kind: "rows",
      rows: [
        {
          id: "row-active",
          cameraId: "cam-1",
          modelVersionId: "ver-active",
          statDate: "2026-12-13",
          avgFps: 26,
          avgLatencyMs: 38,
          maxLatencyMs: 660,
          p95LatencyMs: 615.5,
          e2eAlertLatencyMs: 800,
          e2eAlertCount: 1,
          totalFrames: "1000",
        },
        {
          id: "row-legacy",
          cameraId: "cam-2",
          modelVersionId: null,
          statDate: "2026-12-14",
          avgFps: 24,
          avgLatencyMs: 28,
          maxLatencyMs: 90,
          p95LatencyMs: 75,
          e2eAlertLatencyMs: 1400,
          e2eAlertCount: 3,
          totalFrames: "1000",
        },
      ],
    };

    const resolved = resolveAiPerformance(
      perfResponse,
      { modelId: undefined },
      models,
      models[0].versions![0],
    );

    assert.ok(resolved);
    // Phải giữ cả row legacy modelVersionId=null -> totalFrames = 2000
    assert.equal(resolved.totalFramesProcessed, 2000);
    assert.equal(resolved.minLatencyMs, 28);
    assert.equal(resolved.maxLatencyMs, 660);
    assert.ok((resolved.maxLatencyMs ?? 0) >= (resolved.p95LatencyMs ?? 0));
    // (800*1 + 1400*3) / 4 = 1250
    assert.equal(resolved.e2eAlertLatencyMs, 1250);
  });

  it("marks missing cameras as isArchived and uses resolvedCount when computing per-camera falseAlarmRate", () => {
    const cameras: CameraItem[] = [
      {
        id: "cam-live",
        name: "Camera Cổng A",
        code: "CAM-01",
        siteId: "site-1",
        sourceType: "RTSP",
        streamUrl: "rtsp://example/1",
        status: "ONLINE",
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
      },
    ];

    const rankings: CameraStatDto[] = [
      {
        cameraId: "cam-live",
        totalViolations: 5,
        confirmedCount: 1,
        resolvedCount: 3,
        falseAlarmCount: 1,
      },
      {
        cameraId: "cam-archived",
        totalViolations: 2,
        confirmedCount: 0,
        resolvedCount: 2,
        falseAlarmCount: 0,
      },
    ];

    const items = resolveCameraAiHealth(
      {
        kind: "rows",
        rows: [
          {
            id: "r1",
            cameraId: "cam-archived",
            modelVersionId: null,
            statDate: "2026-12-12",
            avgFps: 25,
            avgLatencyMs: 32,
            maxLatencyMs: 50,
            totalFrames: "500",
          },
        ],
      },
      cameras,
      rankings,
      { modelId: undefined },
      [],
      null,
    );

    const liveCam = items.find((i) => i.cameraId === "cam-live");
    const archivedCam = items.find((i) => i.cameraId === "cam-archived");
    assert.ok(liveCam);
    assert.equal(liveCam.isArchived, false);
    assert.equal(liveCam.falseAlarmRate, 20.0); // 1 / (1+3+1) = 20%
    assert.ok(archivedCam);
    assert.equal(archivedCam.isArchived, true);
    assert.equal(archivedCam.falseAlarmRate, 0.0);
  });
});

describe("proxyStudioResource security & /live/config mapping", () => {
  const originalFetch = globalThis.fetch;
  const originalSandboxUrl = process.env.AI_SANDBOX_URL;
  const originalAiUrl = process.env.AI_ENGINE_URL;
  const originalApiUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
  const originalGwSecret = process.env.GATEWAY_INTERNAL_SECRET;

  let authMeStatus = 200;
  let authMePerms: string[] = ["PPE_AI_METRICS_READ", "PPE_MODEL_MANAGE"];
  let downstreamHandler: typeof fetch = async () =>
    new Response(JSON.stringify({ ok: true }), { status: 200 });

  beforeEach(() => {
    __resetApiAuthCache();
    authMeStatus = 200;
    authMePerms = ["PPE_AI_METRICS_READ", "PPE_MODEL_MANAGE"];
    delete process.env.AI_SANDBOX_URL;
    process.env.AI_ENGINE_URL = "http://ai-engine.internal:8000";
    process.env.NEXT_PUBLIC_API_BASE_URL = "http://gateway.internal/api/v1";
    process.env.GATEWAY_INTERNAL_SECRET = "gw-secret-test";

    globalThis.fetch = (async (url, init) => {
      if (String(url).endsWith("/auth/me")) {
        if (authMeStatus !== 200) {
          return new Response(JSON.stringify({ code: "UNAUTHORIZED" }), {
            status: authMeStatus,
          });
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              id: "u1",
              role: "SAFETY_MANAGER",
              permissions: authMePerms,
              isActive: true,
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return downstreamHandler(url, init);
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalSandboxUrl === undefined) delete process.env.AI_SANDBOX_URL;
    else process.env.AI_SANDBOX_URL = originalSandboxUrl;
    if (originalAiUrl === undefined) delete process.env.AI_ENGINE_URL;
    else process.env.AI_ENGINE_URL = originalAiUrl;
    if (originalApiUrl === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
    else process.env.NEXT_PUBLIC_API_BASE_URL = originalApiUrl;
    if (originalGwSecret === undefined) delete process.env.GATEWAY_INTERNAL_SECRET;
    else process.env.GATEWAY_INTERNAL_SECRET = originalGwSecret;
  });

  it("rejects unauthenticated requests with 401 before path allowlist checks", async () => {
    authMeStatus = 401;
    const req = new NextRequest("http://localhost:3000/api/ai-test/studio/unknown-path");
    const res = await proxyStudioResource(req, ["unknown-path"]);
    assert.equal(res.status, 401);
  });

  it("returns 404 for disallowed studio subpaths or methods once authenticated", async () => {
    const req = new NextRequest("http://localhost:3000/api/ai-test/studio/live/cam-1/unknown", {
      headers: { authorization: "Bearer token-123" },
    });
    const res = await proxyStudioResource(req, ["live", "cam-1", "unknown"]);
    assert.equal(res.status, 404);
  });

  it("forwards x-gateway-secret on engine fallback and maps 404 /live/config to 200 supported=false", async () => {
    let seenGatewaySecret: string | null = null;
    downstreamHandler = async (_url, init) => {
      seenGatewaySecret = new Headers(init?.headers).get("x-gateway-secret");
      return new Response(JSON.stringify({ detail: "Not found" }), { status: 404 });
    };

    const req = new NextRequest("http://localhost:3000/api/ai-test/studio/live/config", {
      headers: { authorization: "Bearer token-123" },
    });
    const res = await proxyStudioResource(req, ["live", "config"]);
    assert.equal(res.status, 200);
    assert.equal(seenGatewaySecret, "gw-secret-test");
    const body = (await res.json()) as {
      supported: boolean;
      offline_jobs_supported: boolean;
    };
    assert.equal(body.supported, false);
    assert.equal(body.offline_jobs_supported, false);
  });

  it("routes loopback AI_ENGINE_URL via gatewayOrigin when GATEWAY_INTERNAL_SECRET is unset", async () => {
    delete process.env.GATEWAY_INTERNAL_SECRET;
    process.env.AI_ENGINE_URL = "http://127.0.0.1:8000";
    process.env.NEXT_PUBLIC_API_BASE_URL = "http://gateway.internal/api/v1";

    let seenUrl = "";
    let seenGatewaySecret: string | null = "unexpected";
    downstreamHandler = async (url, init) => {
      seenUrl = String(url);
      seenGatewaySecret = new Headers(init?.headers).get("x-gateway-secret");
      return new Response(JSON.stringify([]), { status: 200 });
    };

    const req = new NextRequest("http://localhost:3000/api/ai-test/studio/models", {
      headers: { authorization: "Bearer token-123" },
    });
    const res = await proxyStudioResource(req, ["models"]);
    assert.equal(res.status, 200);
    assert.equal(seenUrl, "http://gateway.internal/api/models");
    assert.equal(seenGatewaySecret, null);
  });
});
