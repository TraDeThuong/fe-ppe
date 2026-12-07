import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  falseAlarmRate,
  incidentOutcomeOf,
  outcomeCountsFromStatusCounts,
  outcomeCountsFromSummary,
  resolutionRate,
  reviewedCount,
} from "../metrics/incident-metrics";
import { getAwaitingAcceptanceCount } from "../incident-list-scope";

describe("incident-metrics", () => {
  const summary = {
    totalIncidents: 100,
    openIncidents: 40,
    trueViolations: 50, // CONFIRMED (20) + RESOLVED/CLOSED (30)
    resolvedIncidents: 30, // RESOLVED + CLOSED(resolvedAt != null)
    falseAlarms: 10,
    falseAlarmRate: 16.67, // 10 / (50 + 10)
    complianceRate: 80,
    meanTimeToResolveHours: 1,
    severityBreakdown: {
      CRITICAL: { count: 0, pending: 0, confirmed: 0, resolved: 0, dismissed: 0, targetSlaMinutes: 15, actualMttrMinutes: 0 },
      HIGH: { count: 0, pending: 0, confirmed: 0, resolved: 0, dismissed: 0, targetSlaMinutes: 30, actualMttrMinutes: 0 },
      MEDIUM: { count: 100, pending: 40, confirmed: 20, resolved: 30, dismissed: 10, targetSlaMinutes: 60, actualMttrMinutes: 40 },
      LOW: { count: 0, pending: 0, confirmed: 0, resolved: 0, dismissed: 0, targetSlaMinutes: 120, actualMttrMinutes: 0 },
    },
  };

  it("tỷ lệ cảnh báo sai tính cả sự cố đã xử lý vào mẫu số (khác BE)", () => {
    const outcome = outcomeCountsFromSummary(summary);
    assert.equal(reviewedCount(outcome), 60);
    assert.equal(falseAlarmRate(outcome), (10 / 60) * 100);
    assert.equal(resolutionRate(outcome), 60);
  });

  it("status-counts và summary cùng dữ liệu cho ra cùng tỷ lệ", () => {
    const fromCounts = outcomeCountsFromStatusCounts({
      total: 100, pendingReview: 40, confirmed: 20, critical: 3, resolved: 30, closed: 12, dismissed: 10,
    });
    assert.equal(falseAlarmRate(fromCounts), falseAlarmRate(outcomeCountsFromSummary(summary)));
  });

  it("không có sự cố được duyệt thì trả null thay vì 0", () => {
    const empty = outcomeCountsFromSummary({
      ...summary,
      trueViolations: 0,
      resolvedIncidents: 0,
      falseAlarms: 0,
      severityBreakdown: undefined,
    });
    assert.equal(falseAlarmRate(empty), null);
    assert.equal(resolutionRate(empty), null);
  });

  it("M1-01: khi thiếu severityBreakdown, confirmed = max(0, trueViolations - resolvedIncidents)", () => {
    const derived = outcomeCountsFromSummary({
      totalIncidents: 10,
      openIncidents: 2,
      trueViolations: 7,
      resolvedIncidents: 5,
      falseAlarms: 1,
      falseAlarmRate: 12.5,
      complianceRate: 71.4,
      meanTimeToResolveHours: 0.5,
    });
    assert.equal(derived.confirmed, 2);
    assert.equal(derived.resolved, 5);
    assert.equal(derived.dismissed, 1);
    assert.equal(Math.round((resolutionRate(derived) ?? 0) * 10) / 10, 71.4);
  });

  it("CLOSED: ưu tiên lịch sử, thiếu lịch sử thì dựa vào resolvedAt", () => {
    const history = (oldStatus: string) => [{ oldStatus, newStatus: "CLOSED", changedAt: "2026-11-20T00:00:00Z" }];
    assert.equal(incidentOutcomeOf({ status: "CLOSED", statusHistory: history("DISMISSED"), resolvedAt: "x" }), "dismissed");
    assert.equal(incidentOutcomeOf({ status: "CLOSED", statusHistory: history("RESOLVED") }), "resolved");
    assert.equal(incidentOutcomeOf({ status: "CLOSED", resolvedAt: "2026-11-20T00:00:00Z" }), "resolved");
    assert.equal(incidentOutcomeOf({ status: "CLOSED" }), "dismissed");
    assert.equal(incidentOutcomeOf({ status: "PENDING_REVIEW" }), "pending");
  });

  it("M1-01: getAwaitingAcceptanceCount ưu tiên awaitingAcceptance khi CLOSED từ DISMISSED vượt quá RESOLVED", () => {
    assert.equal(
      getAwaitingAcceptanceCount({
        total: 5,
        pendingReview: 0,
        confirmed: 0,
        critical: 0,
        resolved: 2,
        awaitingAcceptance: 2,
        closed: 3,
        dismissed: 3,
      }),
      2,
    );
  });
});
