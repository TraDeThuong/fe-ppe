import "@/hooks/auth/__tests__/setup";
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import React from "react";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/axios";
import { incidentService } from "@/services/incident.service";
import type { ExportYoloDatasetPayload, ExportYoloDatasetResponse } from "@/types";
import { ExportFeedbackDatasetModal } from "../export-feedback-dataset-modal";
import { renderWithDom } from "./render-with-dom";

function makeAuth(role: string, permissions: string[]): AuthContextValue {
  return {
    status: "authenticated",
    user: {
      id: "user-1",
      email: "test@ppe.local",
      role,
      permissions,
      siteIds: ["site-1"],
    } as never,
    setUser: () => {},
    logout: async () => {},
  };
}

describe("ExportFeedbackDatasetModal YOLO ZIP mode", () => {
  beforeEach(() => {
    apiClient.get = (async () => ({
      data: [],
      meta: {
        page: 1,
        limit: 1,
        total: 12,
        totalPages: 12,
        rawFrameCount: 8,
        missingRawFrameCount: 4,
      },
    })) as never;
  });

  it("hides YOLO ZIP option for users without PPE_MODEL_MANAGE", async () => {
    const auth = makeAuth("SAFETY_OFFICER", ["PPE_INCIDENT_READ"]);
    await renderWithDom(
      <AuthContext.Provider value={auth}>
        <ExportFeedbackDatasetModal open={true} onOpenChange={() => {}} siteId="site-1" />
      </AuthContext.Provider>,
      async ({ body }) => {
        const yoloBtn = Array.from(body.querySelectorAll("button")).find((b) =>
          b.textContent?.includes("YOLO ZIP"),
        );
        assert.equal(yoloBtn, undefined);
      },
    );
  });

  it("shows raw_frame readiness and submits exportYoloDataset with advanced options", async (t) => {
    let capturedPayload: ExportYoloDatasetPayload | null = null;
    const mockResp: ExportYoloDatasetResponse = {
      exportId: "exp-1",
      bucket: "ppe-datasets",
      storageKey: "exports/2026/12/test.zip",
      fileName: "test.zip",
      downloadUrl: "http://localhost:9000/ppe-datasets/exports/2026/12/test.zip?sig=ok",
      expiresInSeconds: 3600,
      fileSize: 2048,
      checksum: "a".repeat(64),
      includedCount: 8,
      falseAlarmCount: 3,
      trueViolationCount: 5,
      rawFrameCount: 8,
      snapshotFallbackCount: 0,
      skippedMissingRawCount: 4,
      skippedStorageErrorCount: 0,
      totalMatched: 12,
      classNames: ["person", "helmet", "safety_vest"],
      emptyFalseAlarmLabels: true,
      includeSnapshotFallback: true,
      exportedAt: "2026-12-31T09:00:00.000Z",
    };

    t.mock.method(incidentService, "exportYoloDataset", async (payload: ExportYoloDatasetPayload) => {
      capturedPayload = payload;
      return mockResp;
    });

    const auth = makeAuth("ADMIN", ["PPE_MODEL_MANAGE", "PPE_INCIDENT_READ"]);
    await renderWithDom(
      <AuthContext.Provider value={auth}>
        <ExportFeedbackDatasetModal open={true} onOpenChange={() => {}} siteId="site-1" />
      </AuthContext.Provider>,
      async ({ body, window, act }) => {
        t.mock.method(window.HTMLAnchorElement.prototype, "click", () => {});

        const yoloBtn = Array.from(body.querySelectorAll("button")).find((b) =>
          b.textContent?.includes("YOLO ZIP"),
        );
        assert.ok(yoloBtn, "YOLO ZIP button should be visible for ADMIN");
        await act(() => {
          yoloBtn.click();
        });

        assert.match(body.textContent ?? "", /8 \/ 12/);
        assert.match(body.textContent ?? "", /4 sự cố cũ chưa có ảnh gốc raw_frame/);

        const checkboxes = Array.from(
          body.querySelectorAll<HTMLInputElement>("input[type='checkbox']"),
        );
        assert.equal(checkboxes.length, 2);
        await act(() => {
          checkboxes[0].click();
          checkboxes[1].click();
        });

        const submitBtn = Array.from(body.querySelectorAll("button")).find(
          (b) => b.type === "submit",
        );
        assert.ok(submitBtn);
        await act(() => {
          submitBtn.click();
        });

        assert.equal(capturedPayload?.siteId, "site-1");
        assert.equal(capturedPayload?.emptyFalseAlarmLabels, true);
        assert.equal(capturedPayload?.includeSnapshotFallback, true);
        assert.equal(capturedPayload?.maxSamples, 500);
        assert.match(body.textContent ?? "", /Đã đóng gói 8 mẫu/);
        assert.match(body.textContent ?? "", /ppe-datasets\/exports\/2026\/12\/test\.zip/);
      },
    );
  });
});
