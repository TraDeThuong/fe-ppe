import "@/hooks/auth/__tests__/setup";
import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { apiClient } from "@/lib/axios";
import { incidentService } from "@/services/incident.service";

afterEach(() => mock.restoreAll());

describe("incidentService.resolveIncident (#84)", () => {
  it("forwards resolutionAction when provided", async () => {
    const post = mock.method(apiClient, "post", async () => ({ data: { id: "x" } }));
    await incidentService.resolveIncident("x", { resolutionNote: "Đã phát đồ", resolutionAction: "EQUIPMENT_PROVIDED" });
    assert.deepEqual(post.mock.calls[0].arguments[1], { resolutionNote: "Đã phát đồ", resolutionAction: "EQUIPMENT_PROVIDED" });
  });

  it("omits resolutionAction (and unknown fields) when not provided", async () => {
    const post = mock.method(apiClient, "post", async () => ({ data: { id: "x" } }));
    await incidentService.resolveIncident("x", { resolutionNote: "Đã nhắc nhở", correctiveAction: "bỏ qua" });
    assert.deepEqual(post.mock.calls[0].arguments[1], { resolutionNote: "Đã nhắc nhở" });
  });
});
