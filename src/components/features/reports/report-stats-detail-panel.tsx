"use client";

import { useId } from "react";
import { AlertTriangle, CheckCircle2, Clock, ShieldQuestion, X } from "lucide-react";
import { outcomeCountsFromSummary, resolutionRate, trueViolationCount } from "@/lib/metrics/incident-metrics";
import { useLocale } from "@/providers/locale-provider";
import type { StatisticsSummaryDto } from "@/types";

const STAT_DETAILS = {
  totalViolations: { title: "reports.kpi.totalViolations", icon: AlertTriangle },
  complianceRate: { title: "reports.kpi.complianceRate", icon: CheckCircle2 },
  mttr: { title: "reports.kpi.mttr", icon: Clock },
  pendingReview: { title: "reports.kpi.pendingReview", icon: ShieldQuestion },
} as const;

const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;

export type ReportStatKey = keyof typeof STAT_DETAILS;

export interface ReportStatsDetailPanelProps {
  activeStat: ReportStatKey;
  summary?: StatisticsSummaryDto | null;
  loading?: boolean;
  onClose: () => void;
}

export function ReportStatsDetailPanel({
  activeStat,
  summary,
  loading = false,
  onClose,
}: ReportStatsDetailPanelProps) {
  const { t, locale } = useLocale();
  const titleId = useId();
  const { title, icon: Icon } = STAT_DETAILS[activeStat];

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-xl border border-border/50 bg-surface/95 p-3.5 shadow-[6px_6px_14px_var(--shadow-dark),-6px_-6px_14px_var(--shadow-light)] dark:bg-card/95 sm:rounded-2xl sm:p-5 animate-in fade-in slide-in-from-top-2"
    >
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-border/40 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <h3 id={titleId} className="text-sm font-bold text-foreground">
            {t(title)}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/40 text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
          aria-label={t("reports.detail.closeAria")}
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      {loading ? (
        <p role="status" className="text-xs text-muted-foreground">{t("common.loading")}</p>
      ) : summary ? (
        <StatSummary activeStat={activeStat} summary={summary} />
      ) : (
        <p className="text-xs text-muted-foreground">
          {locale === "vi-VN" ? "Chưa có dữ liệu thống kê." : "No statistics available."}
        </p>
      )}
    </section>
  );
}

function StatSummary({
  activeStat,
  summary,
}: {
  activeStat: ReportStatKey;
  summary: StatisticsSummaryDto;
}) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const formatCount = (value: number) => value.toLocaleString(locale);
  const counts = outcomeCountsFromSummary(summary);
  const trueViolationsTotal = trueViolationCount(counts);
  const rate = resolutionRate(counts);
  const confirmedActive = {
    label: isVietnamese ? "Đang chờ xử lý" : "Active confirmed",
    value: formatCount(counts.confirmed),
  };
  const resolved = {
    label: isVietnamese ? "Đã khắc phục" : "Resolved incidents",
    value: formatCount(counts.resolved),
  };
  const falseAlarms = {
    label: isVietnamese ? "Cảnh báo sai" : "False alarms",
    value: formatCount(counts.dismissed),
  };

  const rows = {
    totalViolations: [
      { label: isVietnamese ? "Vi phạm thực tế" : "Verified breaches", value: formatCount(trueViolationsTotal) },
      confirmedActive,
      resolved,
      { label: t("reports.kpi.pendingReview"), value: formatCount(counts.pending) },
      falseAlarms,
    ],
    complianceRate: [
      {
        label: isVietnamese ? "Tỷ lệ khắc phục" : "Resolution rate",
        value: rate === null ? "—" : `${rate.toFixed(1)}%`,
      },
      resolved,
      confirmedActive,
      {
        label: isVietnamese ? "Tỷ lệ tuân thủ HSE" : "HSE compliance rate",
        value: `${summary.complianceRate.toFixed(1)}%`,
      },
    ],
    pendingReview: [
      { label: isVietnamese ? "Vi phạm thực tế" : "Verified breaches", value: formatCount(trueViolationsTotal) },
      falseAlarms,
    ],
    mttr: [
      resolved,
      {
        label: isVietnamese ? "MTTR trung bình" : "Mean MTTR",
        value:
          summary.resolvedIncidents > 0 && summary.meanTimeToResolveHours > 0
            ? `${summary.meanTimeToResolveHours.toFixed(2)} ${isVietnamese ? "giờ" : "hrs"}`
            : "—",
      },
    ],
  }[activeStat];

  const slaRows =
    activeStat === "mttr" && summary.severityBreakdown
      ? SEVERITIES.map((severity) => {
          const entry = summary.severityBreakdown?.[severity];
          if (!entry) return null;
          const hasResolvedMttr = entry.resolved > 0 && entry.actualMttrMinutes > 0;
          const metSla = hasResolvedMttr && entry.actualMttrMinutes <= entry.targetSlaMinutes;
          return {
            severity,
            label: t(`incidents.severity.${severity.toLowerCase()}`),
            count: entry.count,
            resolved: entry.resolved,
            targetSlaMinutes: entry.targetSlaMinutes,
            actualMttrMinutes: entry.actualMttrMinutes,
            hasResolvedMttr,
            metSla,
          };
        }).filter((row): row is NonNullable<typeof row> => Boolean(row && (row.count > 0 || row.resolved > 0)))
      : [];

  return (
    <div className="space-y-3">
      <dl className="flex flex-wrap gap-2.5">
        {rows.map(({ label, value }) => (
          <div key={label} className="min-w-32 flex-1 rounded-xl border border-border/50 bg-background/60 px-3 py-2">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-sm font-bold tabular-nums text-foreground">{value}</dd>
          </div>
        ))}
      </dl>

      {slaRows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-border/50 bg-background/50">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border/40 text-[11px] text-muted-foreground">
                <th className="px-3 py-2 font-bold">{isVietnamese ? "Mức độ" : "Severity"}</th>
                <th className="px-3 py-2 font-bold text-right">{isVietnamese ? "Tổng vụ" : "Total"}</th>
                <th className="px-3 py-2 font-bold text-right">{isVietnamese ? "Đã xử lý" : "Resolved"}</th>
                <th className="px-3 py-2 font-bold text-right">{isVietnamese ? "Mục tiêu SLA" : "Target SLA"}</th>
                <th className="px-3 py-2 font-bold text-right">{isVietnamese ? "Thực tế" : "Actual"}</th>
                <th className="px-3 py-2 font-bold text-right">{isVietnamese ? "Đánh giá" : "SLA Status"}</th>
              </tr>
            </thead>
            <tbody>
              {slaRows.map((row) => (
                <tr key={row.severity} className="border-b border-border/25 last:border-b-0">
                  <td className="px-3 py-2 font-semibold text-foreground">{row.label}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-foreground">{formatCount(row.count)}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-foreground">{formatCount(row.resolved)}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-muted-foreground">
                    {row.targetSlaMinutes} {isVietnamese ? "phút" : "min"}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-foreground">
                    {row.hasResolvedMttr
                      ? `${row.actualMttrMinutes.toLocaleString(locale, { maximumFractionDigits: 1 })} ${isVietnamese ? "phút" : "min"}`
                      : "—"}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {!row.hasResolvedMttr ? (
                      <span className="inline-flex rounded-md bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                        {isVietnamese ? "Chưa có mẫu" : "No sample"}
                      </span>
                    ) : row.metSla ? (
                      <span className="inline-flex rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                        {isVietnamese ? "Đạt SLA" : "Within SLA"}
                      </span>
                    ) : (
                      <span className="inline-flex rounded-md bg-danger/15 px-2 py-0.5 text-[10px] font-bold text-danger">
                        {isVietnamese ? "Vượt SLA" : "Breached"}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
