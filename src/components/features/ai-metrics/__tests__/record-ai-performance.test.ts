import "@/hooks/auth/__tests__/setup";
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { apiClient } from "@/lib/axios";
import {
  aiMetricsService,
  buildRecordAiPerformancePayload,
  isValidUuid,
} from "@/services/ai-metrics.service";
import { reportingService } from "@/services/reporting.service";

const originalAdapter = apiClient.defaults.adapter;

afterEach(() => {
  apiClient.defaults.adapter = originalAdapter;
});

const CAM_UUID = "0194f1a2-3b4c-7d8e-9f01-23456789abcd";
const MODEL_VERSION_UUID = "0194f1a2-3b4c-7d8e-9f01-abcdef123456";

describe("recordAiPerformance contract & clamping (R2)", () => {
  it("validates UUIDs strictly and omits non-UUID modelVersionId so BE does not 404", () => {
    assert.equal(isValidUuid(CAM_UUID), true);
    assert.equal(isValidUuid("CAM-01"), false);
    assert.equal(isValidUuid("best.pt"), false);

    const payloadWithoutModel = buildRecordAiPerformancePayload({
      cameraId: ` ${CAM_UUID} `,
      modelVersionId: "best.pt",
      fps: 24.5,
      latencyMs: 18.2,
      frameCount: 30,
      statDate: "2026-12-05",
    });

    assert.equal(payloadWithoutModel.cameraId, CAM_UUID);
    assert.equal(Object.hasOwn(payloadWithoutModel, "modelVersionId"), false);
    assert.equal(payloadWithoutModel.statDate, "2026-12-05");
    assert.equal(payloadWithoutModel.fps, 24.5);
    assert.equal(payloadWithoutModel.latencyMs, 18.2);
    assert.equal(payloadWithoutModel.frameCount, 30);

    const payloadWithModel = buildRecordAiPerformancePayload({
      cameraId: CAM_UUID,
      modelVersionId: MODEL_VERSION_UUID,
      fps: 25,
      latencyMs: 15,
    });
    assert.equal(payloadWithModel.modelVersionId, MODEL_VERSION_UUID);
    assert.match(payloadWithModel.statDate ?? "", /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(payloadWithModel.frameCount, 1);
  });

  it("clamps fps, latencyMs, optional latencies, and frameCount within reporting-service bounds and rejects invalid inputs", () => {
    const clamped = buildRecordAiPerformancePayload({
      cameraId: CAM_UUID,
      statDate: "2026-12-05",
      fps: 500,
      latencyMs: 25_000,
      p95LatencyMs: 90_000,
      e2eAlertLatencyMs: 75_000,
      frameCount: 5_000_000,
    });

    assert.equal(clamped.fps, 240);
    assert.equal(clamped.latencyMs, 10_000);
    assert.equal(clamped.p95LatencyMs, 60_000);
    assert.equal(clamped.e2eAlertLatencyMs, 60_000);
    assert.equal(clamped.frameCount, 1_000_000);

    assert.throws(() =>
      buildRecordAiPerformancePayload({
        cameraId: "CAM-01",
        fps: 24,
        latencyMs: 15,
      }),
    );
    assert.throws(() =>
      buildRecordAiPerformancePayload({
        cameraId: CAM_UUID,
        fps: 0,
        latencyMs: 15,
      }),
    );
    assert.throws(() =>
      buildRecordAiPerformancePayload({
        cameraId: CAM_UUID,
        fps: 24,
        latencyMs: 0,
      }),
    );
    assert.throws(() =>
      buildRecordAiPerformancePayload({
        cameraId: CAM_UUID,
        statDate: "2026-02-30",
        fps: 24,
        latencyMs: 15,
      }),
    );
  });

  it("posts sanitized payload via aiMetricsService.recordAiPerformance and reportingService.recordAiPerformance", async () => {
    const posted: Array<{ url?: string; method?: string; body: unknown }> = [];
    apiClient.defaults.adapter = async (config) => {
      posted.push({
        url: config.url,
        method: config.method,
        body: typeof config.data === "string" ? JSON.parse(config.data) : config.data,
      });
      return {
        status: 201,
        statusText: "Created",
        headers: {},
        config,
        data: {
          success: true,
          data: {
            id: "stat-1",
            cameraId: CAM_UUID,
            modelVersionId: null,
            statDate: "2026-12-05",
            avgFps: 24.5,
            avgLatencyMs: 18.2,
            maxLatencyMs: 18.2,
            totalFrames: "120",
          },
        },
      };
    };

    const res1 = await aiMetricsService.recordAiPerformance({
      cameraId: CAM_UUID,
      modelVersionId: "not-a-uuid",
      statDate: "2026-12-05",
      fps: 24.5,
      latencyMs: 18.2,
      frameCount: 120,
    });
    assert.equal(res1.id, "stat-1");

    const res2 = await reportingService.recordAiPerformance({
      cameraId: CAM_UUID,
      modelVersionId: MODEL_VERSION_UUID,
      statDate: "2026-12-05",
      fps: 24.5,
      latencyMs: 18.2,
      frameCount: 120,
    });
    assert.equal(res2.cameraId, CAM_UUID);

    assert.equal(posted.length, 2);
    assert.equal(posted[0].url, "/statistics/record-ai-performance");
    assert.equal(posted[0].method, "post");
    assert.deepEqual(posted[0].body, {
      cameraId: CAM_UUID,
      statDate: "2026-12-05",
      fps: 24.5,
      latencyMs: 18.2,
      frameCount: 120,
    });
    assert.deepEqual(posted[1].body, {
      cameraId: CAM_UUID,
      modelVersionId: MODEL_VERSION_UUID,
      statDate: "2026-12-05",
      fps: 24.5,
      latencyMs: 18.2,
      frameCount: 120,
    });
  });
});
