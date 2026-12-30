"use client";

import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useLocale } from "@/providers/locale-provider";
import { useRuleCatalog } from "@/providers/rule-catalog-provider";
import { AnimatedNumber } from "@/components/ui/animated-number";
import type { AlertQualitySummary } from "@/lib/ai-performance";
import type { ViolationTypeStatDto } from "@/types";
import { AiCardHelpButton } from "./ai-metrics-guide-modal";

export interface AlertQualityCardProps {
  alertQuality?: AlertQualitySummary | null;
  violationStats?: ViolationTypeStatDto[];
  canReadReporting?: boolean;
  canTestModel?: boolean;
  loading?: boolean;
  className?: string;
  onOpenGuide?: () => void;
}

function getViolationBadgeMeta(type: string): { key: string; dotClass: string } {
  switch (type.toUpperCase()) {
    case "NO_HELMET":
      return { key: "aiMetrics.violations.noHelmet", dotClass: "bg-amber-500" };
    case "NO_VEST":
      return { key: "aiMetrics.violations.noVest", dotClass: "bg-amber-500" };
    case "RESTRICTED_AREA":
      return { key: "aiMetrics.violations.restrictedArea", dotClass: "bg-danger" };
    case "NO_GLOVES":
      return { key: "aiMetrics.violations.noGloves", dotClass: "bg-amber-500" };
    case "NO_BOOTS":
      return { key: "aiMetrics.violations.noBoots", dotClass: "bg-primary" };
    default:
      return { key: "", dotClass: "bg-primary" };
  }
}

export function AlertQualityCard({
  alertQuality,
  violationStats = [],
  canReadReporting = true,
  canTestModel = false,
  loading = false,
  className = "",
  onOpenGuide,
}: AlertQualityCardProps) {
  const { t, locale } = useLocale();
  const { getViolationLabel } = useRuleCatalog();

  const shellShadow =
    "shadow-[0_2px_0_rgba(255,255,255,0.8)_inset,0_-2px_0_rgba(0,0,0,0.025)_inset,8px_10px_18px_var(--shadow-dark),-8px_-8px_18px_var(--shadow-light)]";

  if (loading) {
    return (
      <section
        aria-busy="true"
        className={`relative flex flex-col justify-between overflow-hidden rounded-[26px] border border-border/40 bg-surface p-4 sm:p-5 min-h-[420px] lg:min-h-[540px] lg:max-h-[640px] ${shellShadow} ${className}`}
      >
        <div className="flex animate-pulse items-center gap-3 shrink-0">
          <div className="h-11 w-11 rounded-2xl bg-muted/70" />
          <div className="space-y-2">
            <div className="h-4 w-44 rounded-full bg-muted/70" />
            <div className="h-3 w-32 rounded-full bg-muted/50" />
          </div>
        </div>
        <div className="my-3.5 h-px bg-border/40 shrink-0" />
        <div className="flex-1 min-h-0 animate-pulse rounded-2xl bg-muted/40 shadow-[inset_3px_3px_8px_var(--shadow-dark),inset_-3px_-3px_8px_var(--shadow-light)]" />
        <div className="mt-3.5 h-7 rounded-xl bg-muted/30 shrink-0 border-t border-border/30 pt-2" />
      </section>
    );
  }

  const totalAlerts = alertQuality?.totalAlerts ?? 0;
  const confirmedCount = alertQuality?.confirmedCount ?? 0;
  const falseAlarmCount = alertQuality?.falseAlarmCount ?? 0;
  const reviewedCount = alertQuality?.reviewedCount ?? 0;
  const accuracyRate = alertQuality?.accuracyRate ?? null;
  const falseAlarmRate = alertQuality?.falseAlarmRate ?? null;
  const pendingOrOtherCount = Math.max(0, totalAlerts - reviewedCount);

  const sortedViolations = [...violationStats]
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count);

  const confirmedBarPct =
    reviewedCount > 0 ? Math.min(100, Math.max(0, (confirmedCount / reviewedCount) * 100)) : 0;
  const falseAlarmBarPct =
    reviewedCount > 0 ? Math.min(100, Math.max(0, 100 - confirmedBarPct)) : 0;

  return (
    <section
      className={`relative isolate flex flex-col justify-between overflow-hidden rounded-[26px] border border-border/40 bg-surface p-4 sm:p-5 min-h-[420px] lg:min-h-[540px] lg:max-h-[640px] ${shellShadow} ${className}`}
    >
      {/* Top highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-0 h-px bg-white/90 dark:bg-white/15"
      />

      {/* Header */}
      <header className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] border border-border/40 bg-surface text-primary shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,4px_5px_9px_var(--shadow-dark),-4px_-4px_9px_var(--shadow-light)]">
            <ShieldCheck className="h-5 w-5 stroke-[2.2]" />
          </div>

          <div className="min-w-0">
            <h4 className="truncate text-sm font-extrabold tracking-[-0.025em] text-foreground sm:text-[15px]">
              {t("aiMetrics.alertQuality.title")}
            </h4>
            <p className="mt-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
              {t("aiMetrics.alertQuality.subtitle")}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {canReadReporting && (
            <div className="flex items-center gap-1.5 rounded-xl border border-border/40 bg-surface px-2.5 py-1.5 text-xs font-bold text-foreground shadow-[2px_3px_5px_var(--shadow-dark),-2px_-2px_5px_var(--shadow-light)]">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              <span className="tabular-nums">
                <AnimatedNumber value={reviewedCount} />
              </span>
              <span className="text-[11px] font-medium text-muted-foreground">
                {t("aiMetrics.alertQuality.reviewedLabel")}
              </span>
            </div>
          )}
          {onOpenGuide && <AiCardHelpButton onClick={onOpenGuide} />}
        </div>
      </header>

      <div className="my-3 h-px bg-border/60 shadow-[0_1px_0_rgba(255,255,255,0.6)] dark:shadow-none shrink-0" />

      {/* Main body */}
      {!canReadReporting ? (
        <div className="flex flex-1 min-h-0 flex-col items-center justify-center gap-3 rounded-2xl border border-border/30 bg-surface/50 p-6 text-center shadow-[inset_3px_3px_8px_var(--shadow-dark),inset_-3px_-3px_8px_var(--shadow-light)]">
          <Lock className="h-7 w-7 text-muted-foreground/60" />
          <div className="space-y-1 max-w-[300px]">
            <p className="text-sm font-bold text-foreground">
              {t("aiMetrics.alertQuality.permissionTitle")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("aiMetrics.alertQuality.permissionDesc")}
            </p>
          </div>
        </div>
      ) : totalAlerts === 0 && sortedViolations.length === 0 ? (
        <div className="flex flex-1 min-h-0 flex-col items-center justify-center gap-3.5 rounded-2xl border border-border/30 bg-surface/50 p-6 text-center shadow-[inset_3px_3px_8px_var(--shadow-dark),inset_-3px_-3px_8px_var(--shadow-light)]">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border/40 bg-surface shadow-[3px_4px_8px_var(--shadow-dark),-3px_-3px_8px_var(--shadow-light)]">
            <ShieldAlert className="h-6 w-6 text-muted-foreground/60" />
          </div>
          <div className="space-y-1 max-w-[300px]">
            <p className="text-sm font-bold text-foreground">
              {t("aiMetrics.alertQuality.noData")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("aiMetrics.alertQuality.noDataDesc")}
            </p>
          </div>
          {canTestModel && (
            <Link
              href="/ai-metrics/test"
              className="inline-flex items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-1.5 text-xs font-bold text-primary transition-all hover:bg-primary/20 shadow-[2px_3px_6px_var(--shadow-dark),-2px_-2px_6px_var(--shadow-light)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {t("aiMetrics.activeBanner.testModelBtn")}
            </Link>
          )}
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
          {/* Precision / False Alarm Ratio Chamber */}
          <div className="shrink-0 rounded-[20px] border border-border/30 bg-background/35 p-3 sm:p-3.5 shadow-[inset_4px_4px_9px_var(--shadow-dark),inset_-4px_-4px_9px_var(--shadow-light)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  {alertQuality?.scope === "camera"
                    ? t("aiMetrics.alertQuality.precisionScopeCamera")
                    : t("aiMetrics.alertQuality.precisionScopeSite")}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {reviewedCount > 0
                    ? t("aiMetrics.alertQuality.basedOnReviewed", {
                        count: reviewedCount.toLocaleString(locale),
                      })
                    : t("aiMetrics.alertQuality.noneReviewedYet")}
                </p>
              </div>
              <div className="text-right">
                <span className="text-lg font-black tabular-nums text-foreground">
                  {accuracyRate !== null ? (
                    <>
                      <AnimatedNumber value={accuracyRate} decimals={1} />%
                    </>
                  ) : (
                    "—"
                  )}
                </span>
                {falseAlarmRate !== null && (
                  <p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                    {t("aiMetrics.alertQuality.falseAlarmRateLabel")}: {falseAlarmRate.toFixed(1)}%
                  </p>
                )}
              </div>
            </div>

            {/* Split Bar */}
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface shadow-[inset_2px_2px_4px_var(--shadow-dark)] flex">
              {reviewedCount > 0 ? (
                <>
                  <div
                    className="h-full bg-primary transition-[width] duration-500"
                    style={{ width: `${confirmedBarPct}%` }}
                  />
                  <div
                    className="h-full bg-amber-500 transition-[width] duration-500"
                    style={{ width: `${falseAlarmBarPct}%` }}
                  />
                </>
              ) : (
                <div className="h-full w-full bg-muted/50" />
              )}
            </div>

            {/* 3 Summary Pills */}
            <div className="grid grid-cols-3 gap-2 pt-0.5">
              <div className="rounded-xl border border-primary/25 bg-primary/[0.08] px-2.5 py-2">
                <div className="flex items-center gap-1 text-[10px] font-semibold text-primary">
                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                  <span className="truncate">{t("aiMetrics.alertQuality.confirmedPill")}</span>
                </div>
                <p className="mt-0.5 text-sm font-black tabular-nums text-foreground">
                  <AnimatedNumber value={confirmedCount} format={(v) => v.toLocaleString(locale)} />
                </p>
              </div>

              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-2">
                <div className="flex items-center gap-1 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  <span className="truncate">{t("aiMetrics.alertQuality.falseAlarmPill")}</span>
                </div>
                <p className="mt-0.5 text-sm font-black tabular-nums text-foreground">
                  <AnimatedNumber value={falseAlarmCount} format={(v) => v.toLocaleString(locale)} />
                </p>
              </div>

              <div className="rounded-xl border border-border/40 bg-surface/60 px-2.5 py-2">
                <div className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
                  <Clock className="h-3 w-3 shrink-0" />
                  <span className="truncate">{t("aiMetrics.alertQuality.pendingPill")}</span>
                </div>
                <p className="mt-0.5 text-sm font-black tabular-nums text-foreground">
                  <AnimatedNumber value={pendingOrOtherCount} format={(v) => v.toLocaleString(locale)} />
                </p>
              </div>
            </div>
          </div>

          {/* Violation Type Distribution */}
          <div className="flex-1 min-h-0 flex flex-col rounded-[20px] border border-border/30 bg-background/25 p-3 shadow-[inset_3px_3px_7px_var(--shadow-dark),inset_-3px_-3px_7px_var(--shadow-light)]">
            <div className="mb-2 flex items-center justify-between gap-2 shrink-0 px-0.5">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-foreground">
                  {t("aiMetrics.alertQuality.violationDistTitle")}
                </p>
                {alertQuality?.scope === "camera" && (
                  <p className="text-[10px] text-muted-foreground">
                    {t("aiMetrics.alertQuality.violationCameraNote")}
                  </p>
                )}
              </div>
              <span className="shrink-0 text-[10px] font-semibold text-muted-foreground tabular-nums">
                {t("aiMetrics.alertQuality.violationTypesCount", { count: sortedViolations.length })}
              </span>
            </div>

            {sortedViolations.length === 0 ? (
              <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
                {t("aiMetrics.alertQuality.noViolationsPeriod")}
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1 [scrollbar-width:thin]">
                {sortedViolations.map((item) => {
                  const meta = getViolationBadgeMeta(item.violationType);
                  const displayLabel = meta.key
                    ? t(meta.key)
                    : getViolationLabel(item.violationType);
                  const pct = Number.isFinite(item.percentage) ? Math.min(100, Math.max(0, item.percentage)) : 0;
                  return (
                    <div
                      key={item.violationType}
                      className="rounded-xl border border-border/35 bg-surface px-3 py-2 shadow-[2px_3px_5px_var(--shadow-dark),-2px_-2px_5px_var(--shadow-light)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`} />
                          <span className="truncate text-xs font-bold text-foreground">
                            {displayLabel}
                          </span>
                        </div>
                        <div className="shrink-0 text-right font-mono text-xs font-extrabold text-foreground tabular-nums">
                          {item.count.toLocaleString(locale)}{" "}
                          <span className="text-[10px] font-semibold text-muted-foreground">
                            {`(${pct.toFixed(1)}%)`}
                          </span>
                        </div>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-background/80 shadow-[inset_1px_1px_2px_var(--shadow-dark)]">
                        <div
                          className="h-full rounded-full bg-primary transition-[width] duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 pt-2.5 border-t border-border/30 shrink-0">
        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
          <span>{t("aiMetrics.alertQuality.footerNote")}</span>
        </div>

        <span className="rounded-lg border border-border/30 bg-surface px-2 py-0.5 text-[9px] font-black tracking-widest text-muted-foreground uppercase shadow-[2px_2px_4px_var(--shadow-dark),-1px_-1px_3px_var(--shadow-light)]">
          LIVE QUALITY
        </span>
      </footer>
    </section>
  );
}
