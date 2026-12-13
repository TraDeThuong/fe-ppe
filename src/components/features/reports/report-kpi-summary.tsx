"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ShieldQuestion,
} from "lucide-react";
import { StatsCard } from "@/components/ui/stats-cards";
import { useLocale } from "@/providers/locale-provider";
import {
  falseAlarmRate as computeFalseAlarmRate,
  outcomeCountsFromSummary,
  resolutionRate as computeResolutionRate,
  trueViolationCount,
} from "@/lib/metrics/incident-metrics";
import type { StatisticsSummaryDto } from "@/types";
import {
  ReportStatsDetailPanel,
  type ReportStatKey,
} from "./report-stats-detail-panel";

export interface ReportKpiSummaryProps {
  summary?: StatisticsSummaryDto | null;
  loading?: boolean;
  selectedStat?: ReportStatKey | null;
  onSelectStat?: (stat: ReportStatKey | null) => void;
}

export function ReportKpiSummary({
  summary,
  loading = false,
  selectedStat: propSelectedStat,
  onSelectStat,
}: ReportKpiSummaryProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";

  const [internalSelectedStat, setInternalSelectedStat] =
    useState<ReportStatKey | null>(null);

  const activeStat =
    propSelectedStat !== undefined ? propSelectedStat : internalSelectedStat;

  const handleToggle = (key: ReportStatKey) => {
    const next = activeStat === key ? null : key;
    if (onSelectStat) {
      onSelectStat(next);
    } else {
      setInternalSelectedStat(next);
    }
  };

  const counts = summary
    ? outcomeCountsFromSummary(summary)
    : { total: 0, pending: 0, confirmed: 0, resolved: 0, dismissed: 0 };
  const totalIncidents = counts.total;
  const trueViolationsCount = trueViolationCount(counts);
  const resolvedRateValue = summary ? computeResolutionRate(counts) : null;
  const resolutionRateLabel =
    resolvedRateValue === null ? "—" : `${resolvedRateValue.toFixed(1)}%`;
  const hasMttr = Boolean(summary && summary.resolvedIncidents > 0 && summary.meanTimeToResolveHours > 0);
  const mttr = hasMttr
    ? `${summary!.meanTimeToResolveHours.toFixed(1)} ${isVietnamese ? "giờ" : "hrs"}`
    : "—";
  const pendingReviewCount = summary?.openIncidents ?? 0;
  // Công thức chung (lib/metrics): bác bỏ / (vi phạm thật + bác bỏ) — khớp Dashboard và Công trường.
  const falseAlarmRate = summary ? computeFalseAlarmRate(counts) : null;
  const totalDescription = summary
    ? isVietnamese
      ? `${trueViolationsCount} vi phạm thực · ${counts.dismissed} cảnh báo sai`
      : `${trueViolationsCount} real breaches · ${counts.dismissed} false alarms`
    : t("reports.kpi.totalViolationsDesc");
  const resolutionDescription = summary
    ? isVietnamese
      ? `${counts.resolved}/${trueViolationsCount} vi phạm thực đã xử lý`
      : `${counts.resolved}/${trueViolationsCount} real breaches resolved`
    : t("reports.kpi.complianceRateDesc");

  // Hiệu ứng chìm sâu (neumorphic sunken) khi card được chọn:
  // - Chìm xuống dưới (translate-y-1.5)
  // - Đổ bóng âm sâu 2 lớp (deep inset shadow)
  // - Tuyệt đối KHÔNG có màu viền hay ring bao quanh
  // - Khi hover vẫn giữ nguyên trạng thái chìm sâu
  const sunkenClass =
    "!translate-y-1.5 !shadow-[inset_6px_6px_14px_var(--shadow-dark),inset_-6px_-6px_14px_var(--shadow-light),inset_2px_2px_4px_rgba(0,0,0,0.18)] dark:!shadow-[inset_6px_6px_16px_rgba(0,0,0,0.7),inset_-4px_-4px_10px_rgba(255,255,255,0.03)] hover:!translate-y-1.5 hover:!shadow-[inset_6px_6px_14px_var(--shadow-dark),inset_-6px_-6px_14px_var(--shadow-light),inset_2px_2px_4px_rgba(0,0,0,0.18)]";

  return (
    <div className="space-y-4">
      {/* Bento Grid 4 Stats Cards - 2x2 trên Mobile, 4 cột trên Desktop */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        {/* 1. Tổng sự cố */}
        <StatsCard
          title={t("reports.kpi.totalViolations")}
          value={loading ? "..." : totalIncidents}
          icon={AlertTriangle}
          variant="soft-extruded"
          tone="primary"
          showGlow={false}
          description={totalDescription}
          onClick={() => handleToggle("totalViolations")}
          className={`transition-all duration-200 cursor-pointer ${
            activeStat === "totalViolations"
              ? sunkenClass
              : "hover:border-primary/30"
          }`}
          footer={
            <span className="flex items-center text-[10px] font-semibold transition-colors gap-0.5">
              {activeStat === "totalViolations" ? (
                <span className="flex items-center text-primary font-bold gap-0.5">
                  {t("reports.stats.collapse")} <ChevronUp className="h-3 w-3" />
                </span>
              ) : (
                <span className="flex items-center text-muted-foreground hover:text-foreground gap-0.5">
                  {t("reports.stats.viewDetail")} <ChevronDown className="h-3 w-3" />
                </span>
              )}
            </span>
          }
        />

        {/* 2. Tỷ lệ khắc phục */}
        <StatsCard
          title={t("reports.kpi.complianceRate")}
          value={loading ? "..." : resolutionRateLabel}
          icon={CheckCircle2}
          variant="soft-extruded"
          tone="primary"
          showGlow={false}
          description={resolutionDescription}
          onClick={() => handleToggle("complianceRate")}
          className={`transition-all duration-200 cursor-pointer ${
            activeStat === "complianceRate"
              ? sunkenClass
              : "hover:border-primary/30"
          }`}
          footer={
            <span className="flex items-center text-[10px] font-semibold transition-colors gap-0.5">
              {activeStat === "complianceRate" ? (
                <span className="flex items-center text-primary font-bold gap-0.5">
                  {t("reports.stats.collapse")} <ChevronUp className="h-3 w-3" />
                </span>
              ) : (
                <span className="flex items-center text-muted-foreground hover:text-foreground gap-0.5">
                  {t("reports.stats.viewDetail")} <ChevronDown className="h-3 w-3" />
                </span>
              )}
            </span>
          }
        />

        {/* 3. Thời gian khắc phục trung bình (MTTR) */}
        <StatsCard
          title={t("reports.kpi.mttr")}
          value={loading ? "..." : mttr}
          icon={Clock}
          variant="soft-extruded"
          tone="primary"
          showGlow={false}
          description={t("reports.kpi.mttrDesc")}
          onClick={() => handleToggle("mttr")}
          className={`transition-all duration-200 cursor-pointer ${
            activeStat === "mttr" ? sunkenClass : "hover:border-primary/30"
          }`}
          footer={
            <span className="flex items-center text-[10px] font-semibold transition-colors gap-0.5">
              {activeStat === "mttr" ? (
                <span className="flex items-center text-primary font-bold gap-0.5">
                  {t("reports.stats.collapse")} <ChevronUp className="h-3 w-3" />
                </span>
              ) : (
                <span className="flex items-center text-muted-foreground hover:text-foreground gap-0.5">
                  {t("reports.stats.viewDetail")} <ChevronDown className="h-3 w-3" />
                </span>
              )}
            </span>
          }
        />

        {/* 4. Chờ thẩm duyệt & Cảnh báo sai */}
        <StatsCard
          title={t("reports.kpi.pendingReview")}
          value={loading ? "..." : pendingReviewCount}
          icon={ShieldQuestion}
          variant="soft-extruded"
          tone={pendingReviewCount > 0 ? "warning" : "primary"}
          showGlow={false}
          description={
            falseAlarmRate === null
              ? t("reports.kpi.pendingReviewDesc")
              : isVietnamese
                ? `${falseAlarmRate.toFixed(1)}% tỷ lệ cảnh báo sai`
                : `${falseAlarmRate.toFixed(1)}% false alarm rate`
          }
          onClick={() => handleToggle("pendingReview")}
          className={`transition-all duration-200 cursor-pointer ${
            activeStat === "pendingReview"
              ? sunkenClass
              : "hover:border-primary/30"
          }`}
          footer={
            <span className="flex items-center text-[10px] font-semibold transition-colors gap-0.5">
              {activeStat === "pendingReview" ? (
                <span className="flex items-center text-primary font-bold gap-0.5">
                  {t("reports.stats.collapse")} <ChevronUp className="h-3 w-3" />
                </span>
              ) : (
                <span className="flex items-center text-muted-foreground hover:text-foreground gap-0.5">
                  {t("reports.stats.viewDetail")} <ChevronDown className="h-3 w-3" />
                </span>
              )}
            </span>
          }
        />
      </div>

      {/* Khung thông tin chi tiết mở rộng ngay dưới stats */}
      {activeStat && (
        <ReportStatsDetailPanel
          activeStat={activeStat}
          summary={summary}
          loading={loading}
          onClose={() => handleToggle(activeStat)}
        />
      )}
    </div>
  );
}
