import "@/hooks/auth/__tests__/setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FeedbackDatasetItem } from "@/types";
import { serializeFeedbackDatasetToCsv } from "../export-feedback-dataset-modal";

const baseItem: FeedbackDatasetItem = {
  incidentId: "inc-1",
  label: "TRUE_VIOLATION",
  status: "CONFIRMED",
  violationType: "NO_HELMET",
  confidence: 0.92,
  trackId: 1,
  siteId: "site-1",
  cameraId: "cam-1",
  detectedAt: "2026-12-01T10:00:00.000Z",
  reviewedBy: "user-1",
  reviewedAt: "2026-12-01T10:05:00.000Z",
  reviewReason: "OK",
  snapshotStorageKey: "evidences/site-1/snap.jpg",
  aiDetections: null,
};

describe("serializeFeedbackDatasetToCsv", () => {
  it("vô hiệu hóa CSV formula injection cho =, +, -, @, \\t và \\r", () => {
    const payloads = [
      "=CMD('calc')",
      "+SUM(1,2)",
      "-2+3",
      "@SUM(A1)",
      "\t=1+1",
      "\r=1+1",
    ];

    const csv = serializeFeedbackDatasetToCsv(
      payloads.map((reason, idx) => ({
        ...baseItem,
        incidentId: `inc-${idx}`,
        reviewReason: reason,
      })),
    );

    assert.ok(csv.startsWith("\uFEFF"));
    const lines = csv.slice(1).split("\r\n");
    assert.equal(lines.length, payloads.length + 1);

    assert.ok(lines[1].includes(`"'=CMD('calc')"`));
    assert.ok(lines[2].includes(`"'+SUM(1,2)"`));
    assert.ok(lines[3].includes(`"'-2+3"`));
    assert.ok(lines[4].includes(`"'@SUM(A1)"`));
    assert.ok(lines[5].includes(`"'\t=1+1"`));
    assert.ok(lines[6].includes(`"'\r=1+1"`));
  });

  it("giữ nguyên giá trị số và chuỗi thông thường", () => {
    const csv = serializeFeedbackDatasetToCsv([baseItem]);
    const [, dataRow] = csv.slice(1).split("\r\n");
    assert.ok(dataRow.includes(",0.92,"));
    assert.ok(dataRow.includes(",OK,"));
  });
});
