"use client";

import { useState } from "react";
import { Activity, ChevronDown, ChevronUp, Cpu, Gauge, ShieldCheck } from "lucide-react";
import { StatsCard } from "@/components/ui/stats-cards";
import { useLocale } from "@/providers/locale-provider";
import type { AlertQualitySummary } from "@/lib/ai-performance";
import type { AiPerformanceDto } from "@/types";
import { AiMetricsStatsDetailPanel, type AiMetricStatKey } from "./ai-metrics-stats-detail-panel";

export interface AiMetricsKpiSummaryProps {
  performance?: AiPerformanceDto | null;
  alertQuality?: AlertQualitySummary | null;
  loading?: boolean;
  selectedStat?: AiMetricStatKey | null;
  onSelectStat?: (stat: AiMetricStatKey | null) => void;
  onNavigateToGovernance?: () => void;
}

function formatFramesCount(total: number): string {
  if (!Number.isFinite(total) || total <= 0) return "0";
  if (total >= 1_000_000) return `${(total / 1_000_000).toFixed(2)}M`;
  if (total >= 1_000) return `${(total / 1_000).toFixed(1)}K`;
  return total.toLocaleString();
}

export function AiMetricsKpiSummary({
  performance,
  alertQuality,
  loading = false,
  selectedStat: propSelectedStat,
  onSelectStat,
  onNavigateToGovernance,
}: AiMetricsKpiSummaryProps) {
  const { t } = useLocale();

  const [internalSelectedStat, setInternalSelectedStat] = useState<AiMetricStatKey | null>(null);

  const activeStat = propSelectedStat !== undefined ? propSelectedStat : internalSelectedStat;

  const handleToggle = (key: AiMetricStatKey) => {
    const next = activeStat === key ? null : key;
    if (onSelectStat) {
      onSelectStat(next);
    } else {
      setInternalSelectedStat(next);
    }
  };

  const accuracyFormatted = alertQuality?.accuracyRate != null
    ? `${alertQuality.accuracyRate.toFixed(1)}%`
    : "—";
  const latencyFormatted = performance?.averageLatencyMs != null
    ? `${performance.averageLatencyMs.toFixed(1)} ms`
    : "—";
  const p95Formatted = performance?.p95LatencyMs != null
    ? `${performance.p95LatencyMs.toFixed(1)} ms`
    : "—";
  const e2eFormatted = performance?.e2eAlertLatencyMs != null
    ? `${performance.e2eAlertLatencyMs.toFixed(1)} ms`
    : "—";
  const fpsFormatted = performance?.averageFps != null
    ? `${performance.averageFps.toFixed(1)} FPS`
    : "—";
  const samplesFormatted = performance?.totalFramesProcessed != null
    ? formatFramesCount(performance.totalFramesProcessed)
    : "—";

  const sunkenClass =
    "!translate-y-1.5 !shadow-[inset_6px_6px_14px_var(--shadow-dark),inset_-6px_-6px_14px_var(--shadow-light),inset_2px_2px_4px_rgba(0,0,0,0.18)] dark:!shadow-[inset_6px_6px_16px_rgba(0,0,0,0.7),inset_-4px_-4px_10px_rgba(255,255,255,0.03)] hover:!translate-y-1.5 hover:!shadow-[inset_6px_6px_14px_var(--shadow-dark),inset_-6px_-6px_14px_var(--shadow-light),inset_2px_2px_4px_rgba(0,0,0,0.18)]";

  const renderToggleLabel = (isActive: boolean) => (
    <span className="flex shrink-0 whitespace-nowrap items-center text-[10px] font-semibold transition-colors gap-0.5">
      {isActive ? (
        <span className="flex items-center text-primary font-bold gap-0.5">
          {t("aiMetrics.stats.collapse")} <ChevronUp className="h-3 w-3" />
        </span>
      ) : (
        <span className="flex items-center text-muted-foreground hover:text-foreground gap-0.5">
          {t("aiMetrics.stats.viewDetail")} <ChevronDown className="h-3 w-3" />
        </span>
      )}
    </span>
  );

  return (
    <div className="space-y-4">
      {/* Bento Grid 4 Stats Cards - 2x2 trên Mobile, 4 cột trên Desktop */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        {/* 1. Độ tin cậy cảnh báo thực tế */}
        <StatsCard
          title={t("aiMetrics.kpi.accuracy")}
          value={loading ? "..." : accuracyFormatted}
          icon={ShieldCheck}
          variant="soft-extruded"
          tone="primary"
          showGlow={false}
          onClick={() => handleToggle("accuracy")}
          className={`transition-all duration-200 cursor-pointer ${
            activeStat === "accuracy" || activeStat === "map50" ? sunkenClass : "hover:border-primary/30"
          }`}
          footer={
            <div className="flex flex-col gap-1 w-full text-left">
              <p className="leading-snug text-[11px] font-medium text-muted-foreground">
                {t("aiMetrics.kpi.accuracyDesc")}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 w-full">
                {renderToggleLabel(activeStat === "accuracy" || activeStat === "map50")}
                {alertQuality && (
                  <span className="font-mono text-[10px] font-semibold text-muted-foreground tabular-nums">
                    {alertQuality.reviewedCount > 0 ? (
                      <>
                        {t("aiMetrics.kpi.trueShort")}:{" "}
                        <strong className="text-foreground">{alertQuality.confirmedCount}</strong> ·{" "}
                        {t("aiMetrics.kpi.falseShort")}:{" "}
                        <strong className="text-foreground">{alertQuality.falseAlarmCount}</strong>
                      </>
                    ) : alertQuality.totalAlerts > 0 ? (
                      <span>
                        {t("aiMetrics.kpi.pendingShort", { count: alertQuality.totalAlerts })}
                      </span>
                    ) : null}
                  </span>
                )}
              </div>
            </div>
          }
        />

        {/* 2. Độ trễ suy luận */}
        <StatsCard
          title={t("aiMetrics.kpi.latency")}
          value={loading ? "..." : latencyFormatted}
          icon={Gauge}
          variant="soft-extruded"
          tone="primary"
          showGlow={false}
          onClick={() => handleToggle("latency")}
          className={`transition-all duration-200 cursor-pointer ${
            activeStat === "latency" ? sunkenClass : "hover:border-primary/30"
          }`}
          footer={
            <div className="flex flex-col gap-1 w-full text-left">
              <p className="leading-snug text-[11px] font-medium text-muted-foreground">
                {t("aiMetrics.kpi.latencyDesc")}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 w-full">
                {renderToggleLabel(activeStat === "latency")}
                <span className="font-mono text-[10px] font-semibold text-muted-foreground tabular-nums">
                  P95: <strong className="text-foreground">{loading ? "..." : p95Formatted}</strong>
                </span>
              </div>
            </div>
          }
        />

        {/* 3. Tốc độ khung hình (FPS) */}
        <StatsCard
          title={t("aiMetrics.kpi.fps")}
          value={loading ? "..." : fpsFormatted}
          icon={Activity}
          variant="soft-extruded"
          tone="primary"
          showGlow={false}
          onClick={() => handleToggle("fps")}
          className={`transition-all duration-200 cursor-pointer ${
            activeStat === "fps" ? sunkenClass : "hover:border-primary/30"
          }`}
          footer={
            <div className="flex flex-col gap-1 w-full text-left">
              <p className="leading-snug text-[11px] font-medium text-muted-foreground">
                {t("aiMetrics.kpi.fpsDesc")}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 w-full">
                {renderToggleLabel(activeStat === "fps")}
                <span className="font-mono text-[10px] font-semibold text-muted-foreground tabular-nums">
                  E2E: <strong className="text-foreground">{loading ? "..." : e2eFormatted}</strong>
                </span>
              </div>
            </div>
          }
        />

        {/* 4. Tổng lượt suy luận */}
        <StatsCard
          title={t("aiMetrics.kpi.samples")}
          value={loading ? "..." : samplesFormatted}
          icon={Cpu}
          variant="soft-extruded"
          tone="primary"
          showGlow={false}
          onClick={() => handleToggle("samples")}
          className={`transition-all duration-200 cursor-pointer ${
            activeStat === "samples" ? sunkenClass : "hover:border-primary/30"
          }`}
          footer={
            <div className="flex flex-col gap-1 w-full text-left">
              <p className="leading-snug text-[11px] font-medium text-muted-foreground">
                {t("aiMetrics.kpi.samplesDesc")}
              </p>
              <div className="flex items-center justify-between gap-2 w-full">
                {renderToggleLabel(activeStat === "samples")}
              </div>
            </div>
          }
        />
      </div>

      {/* Khung thông tin chi tiết mở rộng ngay dưới stats */}
      {activeStat && (
        <AiMetricsStatsDetailPanel
          activeStat={activeStat}
          performance={performance}
          alertQuality={alertQuality}
          onSelectStat={(stat) => {
            if (onSelectStat) {
              onSelectStat(stat);
            } else {
              setInternalSelectedStat(stat);
            }
          }}
          onClose={() => handleToggle(activeStat)}
          onNavigateToGovernance={onNavigateToGovernance}
        />
      )}
    </div>
  );
}
