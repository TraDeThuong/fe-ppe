"use client";

import { useMemo } from "react";
import {
  Activity,
  CheckCircle2,
  ChevronRight,
  Cpu,
  Gauge,
  HelpCircle,
  Layers,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useLocale } from "@/providers/locale-provider";
import { AnimatedMetricValue } from "@/components/ui/animated-number";
import type { AlertQualitySummary } from "@/lib/ai-performance";
import type { AiPerformanceDto } from "@/types";

export type AiMetricStatKey = "accuracy" | "map50" | "latency" | "fps" | "samples";

export interface AiMetricsStatsDetailPanelProps {
  activeStat: AiMetricStatKey;
  performance?: AiPerformanceDto | null;
  alertQuality?: AlertQualitySummary | null;
  onSelectStat: (stat: AiMetricStatKey) => void;
  onClose: () => void;
  onNavigateToGovernance?: () => void;
}

function formatFramesCount(total: number): string {
  if (!Number.isFinite(total) || total <= 0) return "0";
  if (total >= 1_000_000) return `${(total / 1_000_000).toFixed(2)}M`;
  if (total >= 1_000) return `${(total / 1_000).toFixed(1)}K`;
  return total.toLocaleString();
}

export function AiMetricsStatsDetailPanel({
  activeStat,
  performance,
  alertQuality,
  onSelectStat,
  onClose,
  onNavigateToGovernance,
}: AiMetricsStatsDetailPanelProps) {
  const { t } = useLocale();

  // Giá trị định dạng thực tế từ API
  const accuracyNum = alertQuality?.accuracyRate ?? 0;
  const accuracyFormatted = alertQuality?.accuracyRate != null
    ? `${alertQuality.accuracyRate.toFixed(1)}%`
    : "—";
  const reviewedCount = alertQuality?.reviewedCount ?? 0;

  const latencyFormatted = performance?.averageLatencyMs != null
    ? `${performance.averageLatencyMs.toFixed(1)} ms`
    : "—";
  const latencyNum = performance?.averageLatencyMs ?? 0;
  const p95Formatted = performance?.p95LatencyMs != null
    ? `${performance.p95LatencyMs.toFixed(1)} ms`
    : "—";
  const e2eFormatted = performance?.e2eAlertLatencyMs != null
    ? `${performance.e2eAlertLatencyMs.toFixed(1)} ms`
    : "—";

  const fpsFormatted = performance?.averageFps != null
    ? `${performance.averageFps.toFixed(1)} FPS`
    : "—";
  const fpsNum = performance?.averageFps ?? 0;

  const samplesCount = performance?.totalFramesProcessed ?? 0;
  const samplesFormatted = performance?.totalFramesProcessed != null
    ? formatFramesCount(samplesCount)
    : "—";

  // Cấu hình hiển thị theo từng loại stat
  const config = useMemo(() => {
    switch (activeStat) {
      case "accuracy":
      case "map50": {
        const hasReviewed = reviewedCount > 0 && alertQuality?.accuracyRate != null;
        const isStrong = hasReviewed && accuracyNum >= 90;
        const isGood = hasReviewed && accuracyNum >= 85;
        const statusText = !hasReviewed
          ? t("aiMetrics.stats.statusNoData")
          : isStrong
            ? t("aiMetrics.stats.statusExcellent")
            : isGood
              ? t("aiMetrics.stats.statusGood")
              : t("aiMetrics.stats.statusWarning");
        return {
          icon: ShieldCheck,
          title: t("aiMetrics.detail.accuracy.title"),
          subtitle: t("aiMetrics.detail.accuracy.subtitle"),
          value: accuracyFormatted,
          statusText,
          statusColor: !hasReviewed
            ? "text-muted-foreground"
            : isGood
              ? "text-primary"
              : "text-accent",
          badgeBg: !hasReviewed
            ? "bg-muted/40 text-muted-foreground border-border/50"
            : isStrong
              ? "bg-primary/15 text-primary border-primary/30"
              : isGood
                ? "bg-primary/10 text-primary border-primary/20"
                : "bg-accent/10 text-accent border-accent/25",
          whatIsIt: t("aiMetrics.detail.accuracy.whatIsIt"),
          benchmark: t("aiMetrics.detail.accuracy.benchmark"),
          safetyImpact: t("aiMetrics.detail.accuracy.safetyImpact"),
          takeaway: !hasReviewed
            ? t("aiMetrics.detail.accuracy.takeawayNoData")
            : !isGood
              ? t("aiMetrics.detail.accuracy.takeawayWarning")
              : t("aiMetrics.detail.accuracy.takeaway"),
          progressPercent: hasReviewed ? Math.min(100, Math.max(0, accuracyNum)) : 0,
          progressLabel: t("aiMetrics.stats.accuracyProgress", { value: accuracyFormatted }),
          jumpTarget: "alert-quality",
          jumpLabel: t("aiMetrics.stats.exploreAlertQuality"),
        };
      }
      case "latency": {
        const hasLatency = latencyNum > 0;
        const isRealtime = hasLatency && latencyNum <= 40;
        const isSlaOk = hasLatency && latencyNum <= 100;
        return {
          icon: Gauge,
          title: t("aiMetrics.detail.latency.title"),
          subtitle: t("aiMetrics.detail.latency.subtitle"),
          value: latencyFormatted,
          statusText: !hasLatency
            ? t("aiMetrics.stats.statusNoData")
            : isRealtime
              ? t("aiMetrics.stats.statusRealtime")
              : isSlaOk
                ? t("aiMetrics.stats.statusGood")
                : t("aiMetrics.stats.statusWarning"),
          statusColor: !hasLatency
            ? "text-muted-foreground"
            : isSlaOk
              ? "text-primary"
              : "text-accent",
          badgeBg: !hasLatency
            ? "bg-muted/40 text-muted-foreground border-border/50"
            : isSlaOk
              ? "bg-primary/10 text-primary border-primary/25"
              : "bg-accent/10 text-accent border-accent/25",
          whatIsIt: t("aiMetrics.detail.latency.whatIsIt"),
          benchmark: t("aiMetrics.detail.latency.benchmark"),
          safetyImpact: t("aiMetrics.detail.latency.safetyImpact"),
          takeaway: !hasLatency
            ? t("aiMetrics.detail.latency.takeawayNoData")
            : !isSlaOk
              ? t("aiMetrics.detail.latency.takeawayWarning")
              : t("aiMetrics.detail.latency.takeaway"),
          progressPercent: hasLatency
            ? Math.min(100, Math.max(4, Math.round((latencyNum / 100) * 100)))
            : 0,
          progressLabel: t("aiMetrics.stats.latencyProgress", { value: latencyFormatted }),
          jumpTarget: "latency-timeline",
          jumpLabel: t("aiMetrics.stats.exploreLatency"),
        };
      }
      case "fps": {
        const hasFps = fpsNum > 0;
        const isSmooth = fpsNum >= 25;
        const isAcceptable = fpsNum >= 15;
        return {
          icon: Activity,
          title: t("aiMetrics.detail.fps.title"),
          subtitle: t("aiMetrics.detail.fps.subtitle"),
          value: fpsFormatted,
          statusText: !hasFps
            ? t("aiMetrics.stats.statusNoData")
            : isSmooth
              ? t("aiMetrics.stats.statusRealtime")
              : isAcceptable
                ? t("aiMetrics.stats.statusGood")
                : t("aiMetrics.stats.statusWarning"),
          statusColor: !hasFps
            ? "text-muted-foreground"
            : isAcceptable
              ? "text-primary"
              : "text-accent",
          badgeBg: !hasFps
            ? "bg-muted/40 text-muted-foreground border-border/50"
            : isSmooth
              ? "bg-primary/15 text-primary border-primary/30"
              : isAcceptable
                ? "bg-primary/10 text-primary border-primary/20"
                : "bg-accent/10 text-accent border-accent/25",
          whatIsIt: t("aiMetrics.detail.fps.whatIsIt"),
          benchmark: t("aiMetrics.detail.fps.benchmark"),
          safetyImpact: t("aiMetrics.detail.fps.safetyImpact"),
          takeaway: !hasFps
            ? t("aiMetrics.detail.fps.takeawayNoData")
            : !isAcceptable
              ? t("aiMetrics.detail.fps.takeawayWarning")
              : t("aiMetrics.detail.fps.takeaway"),
          progressPercent: hasFps
            ? Math.min(100, Math.max(0, (fpsNum / 35) * 100))
            : 0,
          progressLabel: t("aiMetrics.stats.fpsProgress", { value: fpsFormatted }),
          jumpTarget: "latency-timeline",
          jumpLabel: t("aiMetrics.stats.exploreLatency"),
        };
      }
      case "samples":
      default: {
        const hasSamples = samplesCount > 0;
        return {
          icon: Cpu,
          title: t("aiMetrics.detail.samples.title"),
          subtitle: t("aiMetrics.detail.samples.subtitle"),
          value: samplesFormatted,
          statusText: hasSamples
            ? t("aiMetrics.stats.statusContinuous")
            : t("aiMetrics.stats.statusNoData"),
          statusColor: hasSamples ? "text-primary" : "text-muted-foreground",
          badgeBg: hasSamples
            ? "bg-primary/10 text-primary border-primary/25"
            : "bg-muted/40 text-muted-foreground border-border/50",
          whatIsIt: t("aiMetrics.detail.samples.whatIsIt"),
          benchmark: t("aiMetrics.detail.samples.benchmark"),
          safetyImpact: t("aiMetrics.detail.samples.safetyImpact"),
          takeaway: t("aiMetrics.detail.samples.takeaway"),
          progressPercent: hasSamples
            ? Math.min(100, Math.max(12, Math.round(Math.log10(samplesCount + 1) * 16)))
            : 0,
          progressLabel: t("aiMetrics.stats.samplesProgress", { value: samplesFormatted }),
          jumpTarget: "model-governance",
          jumpLabel: t("aiMetrics.governance.title"),
        };
      }
    }
  }, [activeStat, accuracyFormatted, accuracyNum, reviewedCount, alertQuality?.accuracyRate, latencyFormatted, latencyNum, fpsFormatted, fpsNum, samplesFormatted, samplesCount, t]);

  const CurrentIcon = config.icon;

  const scrollToSection = (id: string) => {
    if (id === "model-governance" && onNavigateToGovernance) {
      onNavigateToGovernance();
      setTimeout(() => {
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 60);
      return;
    }
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/70 bg-surface/95 p-3.5 sm:p-5 shadow-[6px_6px_14px_var(--shadow-dark),-6px_-6px_14px_var(--shadow-light)] transition-all duration-300 dark:border-white/10 dark:bg-card/95 animate-in fade-in slide-in-from-top-2">
      {/* Specular Rim Top Highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 sm:inset-x-8 top-0 h-[2px] bg-gradient-to-r from-transparent via-primary/35 to-transparent"
      />

      {/* Header Toolbar: Icon + Title + Value + Tabs + Close Button */}
      <div className="mb-3.5 sm:mb-4 flex flex-col gap-3 border-b border-border/40 pb-3 sm:pb-3.5">
        <div className="flex items-center justify-between gap-2">
          {/* Left: Metric Identity */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary shadow-[inset_1px_1px_2px_rgba(0,0,0,0.08)]">
              <CurrentIcon className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xs sm:text-sm font-bold text-foreground truncate">
                  {config.title}
                </h3>
                <Badge
                  variant="outline"
                  size="sm"
                  className="font-mono text-[10px] sm:text-xs font-bold tabular-nums text-primary px-2 py-0.5 border-primary/30"
                >
                  <AnimatedMetricValue value={config.value} />
                </Badge>
                <span className={`inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold px-2 py-0.5 rounded-full border ${config.badgeBg}`}>
                  <CheckCircle2 className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                  {config.statusText}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-muted-foreground truncate hidden sm:block mt-0.5">
                {config.subtitle}
              </p>
            </div>
          </div>

          {/* Right: Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label={t("aiMetrics.stats.closeAria")}
            className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg border border-border/50 bg-surface text-muted-foreground transition-colors hover:bg-muted hover:text-foreground shadow-[2px_2px_4px_var(--shadow-dark),-2px_-2px_4px_var(--shadow-light)] active:shadow-[inset_2px_2px_4px_var(--shadow-dark)]"
          >
            <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
        </div>

        {/* Quick-switch Metric Tabs for effortless navigation */}
        <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none">
          <span className="text-[10px] font-semibold text-muted-foreground shrink-0 hidden md:inline">
            {t("aiMetrics.stats.quickNav")}
          </span>

          <button
            type="button"
            onClick={() => onSelectStat("accuracy")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] sm:text-xs font-medium transition-all shrink-0 ${
              activeStat === "accuracy" || activeStat === "map50"
                ? "bg-primary text-primary-foreground font-bold shadow-[inset_1px_1px_2px_rgba(0,0,0,0.2)]"
                : "border border-border/50 bg-surface text-muted-foreground hover:text-foreground shadow-[2px_2px_4px_var(--shadow-dark),-2px_-2px_4px_var(--shadow-light)]"
            }`}
          >
            <ShieldCheck className="h-3 w-3" />
            <span>{t("aiMetrics.kpi.accuracy")}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectStat("latency")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] sm:text-xs font-medium transition-all shrink-0 ${
              activeStat === "latency"
                ? "bg-primary text-primary-foreground font-bold shadow-[inset_1px_1px_2px_rgba(0,0,0,0.2)]"
                : "border border-border/50 bg-surface text-muted-foreground hover:text-foreground shadow-[2px_2px_4px_var(--shadow-dark),-2px_-2px_4px_var(--shadow-light)]"
            }`}
          >
            <Gauge className="h-3 w-3" />
            <span>{t("aiMetrics.kpi.latency")}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectStat("fps")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] sm:text-xs font-medium transition-all shrink-0 ${
              activeStat === "fps"
                ? "bg-primary text-primary-foreground font-bold shadow-[inset_1px_1px_2px_rgba(0,0,0,0.2)]"
                : "border border-border/50 bg-surface text-muted-foreground hover:text-foreground shadow-[2px_2px_4px_var(--shadow-dark),-2px_-2px_4px_var(--shadow-light)]"
            }`}
          >
            <Activity className="h-3 w-3" />
            <span>{t("aiMetrics.kpi.fps")}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectStat("samples")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] sm:text-xs font-medium transition-all shrink-0 ${
              activeStat === "samples"
                ? "bg-primary text-primary-foreground font-bold shadow-[inset_1px_1px_2px_rgba(0,0,0,0.2)]"
                : "border border-border/50 bg-surface text-muted-foreground hover:text-foreground shadow-[2px_2px_4px_var(--shadow-dark),-2px_-2px_4px_var(--shadow-light)]"
            }`}
          >
            <Cpu className="h-3 w-3" />
            <span>{t("aiMetrics.kpi.samples")}</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="space-y-3 sm:space-y-3.5">
        {activeStat === "latency" && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border border-border/40 bg-background/50 px-3.5 py-2.5 shadow-[inset_2px_2px_5px_var(--shadow-dark),inset_-2px_-2px_5px_var(--shadow-light)]">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {t("aiMetrics.latencyChart.p95Latency")}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {t("aiMetrics.stats.p95Target")}
                </p>
              </div>
              <span className="font-mono text-sm font-extrabold text-primary tabular-nums">
                {p95Formatted}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-border/40 bg-background/50 px-3.5 py-2.5 shadow-[inset_2px_2px_5px_var(--shadow-dark),inset_-2px_-2px_5px_var(--shadow-light)]">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {t("aiMetrics.latencyChart.e2eAlertLatency")}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {t("aiMetrics.stats.e2eTarget")}
                </p>
              </div>
              <span className="font-mono text-sm font-extrabold text-primary tabular-nums">
                {e2eFormatted}
              </span>
            </div>
          </div>
        )}

        {/* Core plain-language explanation (Dễ hiểu cho người dùng) */}
        <div className="rounded-xl border border-border/40 bg-background/50 p-3 sm:p-3.5 shadow-[inset_2px_2px_5px_var(--shadow-dark),inset_-2px_-2px_5px_var(--shadow-light)]">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <HelpCircle className="h-3 w-3" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-primary mb-1">
                {t("aiMetrics.stats.conceptLabel")}
              </p>
              <p className="text-xs sm:text-[13px] leading-relaxed text-foreground font-medium">
                {config.whatIsIt}
              </p>
            </div>
          </div>
        </div>

        {/* 3 Visual Information Highlights: 1 column on mobile, 3 columns on sm/md */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3.5">
          {/* Card 1: Benchmark & Scale */}
          <div className="rounded-xl border border-white/60 dark:border-white/10 bg-surface p-3 sm:p-3.5 shadow-[3px_3px_7px_var(--shadow-dark),-3px_-3px_7px_var(--shadow-light)] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-1 mb-2">
                <span className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                  {t("aiMetrics.stats.benchmarkLabel")}
                </span>
                <Sparkles className="h-3 w-3 text-primary" />
              </div>
              <p className="text-xs text-foreground font-medium leading-snug mb-3">
                {config.benchmark}
              </p>
            </div>

            {/* Visual Gauge Bar */}
            <div className="space-y-1 pt-1 border-t border-border/30">
              <div className="flex justify-between items-center text-[10px] text-muted-foreground font-medium">
                <span>{config.progressLabel}</span>
                <span className="font-bold text-foreground">{config.value}</span>
              </div>
              <div className="h-2 rounded-full overflow-hidden bg-background/80 shadow-[inset_1px_1px_2px_var(--shadow-dark)]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary/80 to-primary transition-all duration-500"
                  style={{ width: `${config.progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Card 2: Field Safety Impact */}
          <div className="rounded-xl border border-white/60 dark:border-white/10 bg-surface p-3 sm:p-3.5 shadow-[3px_3px_7px_var(--shadow-dark),-3px_-3px_7px_var(--shadow-light)] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-1 mb-2">
                <span className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                  {t("aiMetrics.stats.impactLabel")}
                </span>
                <TrendingUp className="h-3 w-3 text-primary" />
              </div>
              <p className="text-xs text-foreground font-medium leading-snug">
                {config.safetyImpact}
              </p>
            </div>

            <div className={`pt-2 border-t border-border/30 mt-3 flex items-center gap-1.5 text-[10px] font-semibold ${config.statusColor}`}>
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              <span>{config.statusText}</span>
            </div>
          </div>

          {/* Card 3: Operational Takeaway & Shortcut Link */}
          <div className="rounded-xl border border-white/60 dark:border-white/10 bg-surface p-3 sm:p-3.5 shadow-[3px_3px_7px_var(--shadow-dark),-3px_-3px_7px_var(--shadow-light)] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-1 mb-2">
                <span className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                  {t("aiMetrics.stats.currentStatus")}
                </span>
                <Layers className="h-3 w-3 text-primary" />
              </div>
              <p className="text-xs text-foreground font-medium leading-snug">
                {config.takeaway}
              </p>
            </div>

            <div className="pt-2 border-t border-border/30 mt-3">
              <button
                type="button"
                onClick={() => scrollToSection(config.jumpTarget)}
                className="w-full flex items-center justify-center gap-1 text-[11px] font-bold text-primary hover:text-primary/80 transition-colors py-1"
              >
                <span>{config.jumpLabel}</span>
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
