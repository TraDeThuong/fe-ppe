import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aggregateDashboard } from "@/lib/dashboard-data";
import {
  analyticsPeriod,
  buildSiteAnalyticsFromStatistics,
} from "@/lib/site-analytics-data";
import { resolveRuleMetaFromCatalog } from "@/providers/rule-catalog-provider";
import { isRuleSupportedByModel } from "@/components/features/safety-rules/rule-config-editor-list";
import { FALLBACK_RULE_CATALOG } from "@/types/rule-catalog.types";
import type { IncidentItem } from "@/types";

describe("Phase 2 — Dynamic Rule Catalog, ModelCapability & Zero 'OTHER' Swallowing", () => {
  it("aggregateDashboard preserves dynamic violation codes instead of collapsing them into OTHER", () => {
    const sampleIncidents: IncidentItem[] = [
      {
        id: "inc-1",
        siteId: "site-1",
        cameraId: "cam-1",
        violationType: "NO_GLOVES",
        severity: "MEDIUM",
        status: "CONFIRMED",
        detectedAt: "2026-12-29T08:00:00.000Z",
        createdAt: "2026-12-29T08:00:00.000Z",
        updatedAt: "2026-12-29T08:00:00.000Z",
      },
      {
        id: "inc-2",
        siteId: "site-1",
        cameraId: "cam-1",
        violationType: "NO_GOGGLES",
        severity: "MEDIUM",
        status: "PENDING_REVIEW",
        detectedAt: "2026-12-29T09:00:00.000Z",
        createdAt: "2026-12-29T09:00:00.000Z",
        updatedAt: "2026-12-29T09:00:00.000Z",
      },
    ];

    const analytics = aggregateDashboard(sampleIncidents, { mode: "raw" });
    const distKeys = analytics.distribution.map((d) => d.key);
    assert.ok(distKeys.includes("NO_GLOVES"), "NO_GLOVES must appear in distribution");
    assert.ok(distKeys.includes("NO_GOGGLES"), "NO_GOGGLES must appear in distribution");
    assert.equal(distKeys.includes("OTHER"), false, "Must not collapse dynamic codes into OTHER");
  });

  it("buildSiteAnalyticsFromStatistics preserves dynamic violation codes instead of collapsing into OTHER", () => {
    const res = buildSiteAnalyticsFromStatistics({
      summary: {
        totalIncidents: 3,
        openIncidents: 1,
        resolvedIncidents: 2,
        trueViolations: 3,
        falseAlarms: 0,
        falseAlarmRate: 0,
        complianceRate: 100,
        meanTimeToResolveHours: 1,
        severityBreakdown: {
          CRITICAL: { count: 0, resolved: 0, targetSlaMinutes: 15, actualMttrMinutes: 0 },
          HIGH: { count: 1, resolved: 1, targetSlaMinutes: 30, actualMttrMinutes: 20 },
          MEDIUM: { count: 2, resolved: 1, targetSlaMinutes: 60, actualMttrMinutes: 40 },
          LOW: { count: 0, resolved: 0, targetSlaMinutes: 120, actualMttrMinutes: 0 },
        },
      },
      trends: [],
      distribution: [
        {
          violationType: "NO_GLOVES",
          count: 2,
          percentage: 66.7,
          severityBreakdown: { LOW: 0, NORMAL: 0, MEDIUM: 2, HIGH: 0, CRITICAL: 0 },
        },
        {
          violationType: "NO_HELMET",
          count: 1,
          percentage: 33.3,
          severityBreakdown: { LOW: 0, NORMAL: 0, MEDIUM: 0, HIGH: 1, CRITICAL: 0 },
        },
      ],
      cameras: [],
      period: analyticsPeriod("2026-12-28", "2026-12-29")!,
      groupBy: "DAY",
    });

    assert.equal(res.distribution.find((d) => d.type === "NO_GLOVES")?.count, 2);
    assert.equal(res.distribution.find((d) => d.type === "OTHER"), undefined);
  });

  it("isRuleSupportedByModel locks unsupported rules and allows supported ones", () => {
    const caps = {
      modelFamily: "YOLO11",
      task: "OBJECT_DETECTION",
      supportedClasses: ["person", "helmet", "safety_vest", "safety_gloves"],
      supportedRuleCodes: ["NO_HELMET", "NO_VEST", "RESTRICTED_AREA", "NO_GLOVES"],
    };
    assert.equal(isRuleSupportedByModel("NO_GLOVES", caps), true);
    assert.equal(isRuleSupportedByModel("NO_GOGGLES", caps), false);
    assert.equal(isRuleSupportedByModel("NO_BOOTS", caps), false);
    assert.equal(isRuleSupportedByModel("NO_GOGGLES", null), true);
  });

  it("resolveRuleMetaFromCatalog resolves VI/EN labels, icon, and colorHex including archived rules", () => {
    const map = new Map(
      FALLBACK_RULE_CATALOG.map((item) => [
        item.code,
        item.code === "NO_BOOTS" ? { ...item, isArchived: true } : { ...item },
      ]),
    );
    const vi = resolveRuleMetaFromCatalog("NO_GLOVES", map, "vi-VN");
    assert.equal(vi.displayName, "Thiếu găng tay bảo hộ");
    assert.equal(vi.icon, "Hand");
    assert.equal(vi.colorHex, "#8b5cf6");

    const enArchived = resolveRuleMetaFromCatalog("NO_BOOTS", map, "en-US");
    assert.equal(enArchived.displayName, "No Safety Boots");
    assert.equal(enArchived.isArchived, true);
  });
});
