
"use client";

import { useMemo, useState } from "react";
import {
  PieChart,
  List,
  HardHat,
  Shirt,
  MapPinOff,
  Layers3,
  ShieldAlert,
  Activity,
} from "lucide-react";
import { useLocale } from "@/providers/locale-provider";
import { useRuleCatalog } from "@/providers/rule-catalog-provider";
import { RuleIcon } from "@/components/features/safety-rules/rule-icon";
import { AnimatedNumber, useAnimatedProgress } from "@/components/ui/animated-number";
import type { ViolationTypeStatDto } from "@/types";

export interface ReportViolationDonutProps {
  distribution?: ViolationTypeStatDto[];
  loading?: boolean;
}

const CHART_SIZE = 176;
const CENTER = CHART_SIZE / 2;
const RADIUS = 64;
const STROKE_WIDTH = 16;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

// Chỉ sử dụng primary và accent, phân biệt bằng opacity.
const SEGMENT_STYLES = [
  {
    color: "var(--primary)",
    opacity: 1,
    bar: "bg-primary",
    icon: "text-primary",
    surface: "bg-primary/10",
  },
  {
    color: "var(--accent)",
    opacity: 1,
    bar: "bg-accent",
    icon: "text-accent",
    surface: "bg-accent/10",
  },
  {
    color: "var(--primary)",
    opacity: 0.55,
    bar: "bg-primary/55",
    icon: "text-primary",
    surface: "bg-primary/10",
  },
  {
    color: "var(--accent)",
    opacity: 0.55,
    bar: "bg-accent/55",
    icon: "text-accent",
    surface: "bg-accent/10",
  },
];

export function ReportViolationDonut({
  distribution = [],
  loading = false,
}: ReportViolationDonutProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const { getRuleMeta } = useRuleCatalog();

  const [activeType, setActiveType] = useState<string | null>(null);

  const total = useMemo(
    () => distribution.reduce((sum, item) => sum + item.count, 0),
    [distribution],
  );
  const donutSweep = useAnimatedProgress(100, { enabled: !loading && total > 0 });

  const getLabel = (type: string) => {
    const row = distribution.find((d) => d.violationType === type) as
      | (ViolationTypeStatDto & { displayNameVi?: string; displayNameEn?: string })
      | undefined;
    if (row?.displayNameVi || row?.displayNameEn) {
      return isVietnamese
        ? row.displayNameVi || row.displayNameEn || type
        : row.displayNameEn || row.displayNameVi || type;
    }
    return getRuleMeta(type).displayName;
  };

  const getIcon = (type: string) => {
    switch (type) {
      case "NO_HELMET":
        return HardHat;
      case "NO_VEST":
        return Shirt;
      case "RESTRICTED_AREA":
        return MapPinOff;
      case "MULTI_VIOLATION":
        return Layers3;
      default: {
        const iconName = getRuleMeta(type).icon;
        return function DynamicRuleIcon({ className }: { className?: string }) {
          return <RuleIcon name={iconName} className={className} />;
        };
      }
    }
  };

  const items = useMemo(() => {
    let accumulated = 0;

    return distribution.map((item, index) => {
      const percentage = total > 0 ? (item.count / total) * 100 : 0;
      const segmentLength = (percentage / 100) * CIRCUMFERENCE;

      const result = {
        ...item,
        percentage,
        color: SEGMENT_STYLES[index % SEGMENT_STYLES.length],
        strokeDasharray: `${segmentLength} ${CIRCUMFERENCE}`,
        strokeDashoffset: -accumulated,
      };

      accumulated += segmentLength;

      return result;
    });
  }, [distribution, total]);

  const activeItem = items.find(
    (item) => item.violationType === activeType,
  );

  const displayPercentage = activeItem
    ? activeItem.percentage
    : 100;

  if (loading) {
    return (
      <div className="flex h-full min-h-[480px] w-full flex-col justify-between rounded-2xl bg-surface p-5 shadow-[inset_4px_4px_10px_var(--shadow-dark),inset_-4px_-4px_10px_var(--shadow-light)]">
        <div className="animate-pulse space-y-5">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-5 w-36 rounded-lg bg-muted" />
              <div className="h-3 w-48 rounded-lg bg-muted/70" />
            </div>
            <div className="h-10 w-16 rounded-xl bg-muted" />
          </div>

          <div className="flex justify-center py-4">
            <div className="h-[176px] w-[176px] rounded-full bg-muted" />
          </div>

          <div className="space-y-3">
            {[1, 2, 3].map((item) => (
              <div key={item} className="h-12 w-full rounded-xl bg-muted/60" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="
        relative flex h-full w-full flex-col justify-between overflow-hidden
        rounded-[24px] sm:rounded-[30px]
        border border-white/80 bg-background p-1.5
        shadow-[10px_10px_24px_var(--shadow-dark),-10px_-10px_24px_var(--shadow-light)]
        dark:border-white/10
      "
    >
      {/* INNER MACHINED BEZEL SHELL */}
      <div className="relative flex flex-1 flex-col justify-between overflow-hidden rounded-[20px] sm:rounded-[25px] border border-border/50 bg-background/95 p-4 sm:p-5">
        {/* 1. Tactical Micro-Grid Background */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.035] dark:opacity-[0.055] [background-image:radial-gradient(var(--primary)_1px,transparent_1px)] [background-size:16px_16px] [mask-image:radial-gradient(ellipse_at_top_right,black_30%,transparent_80%)]"
        />

        {/* 2. Top Specular Laser Rim (Primary -> Accent) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-primary to-accent opacity-80"
        />

        {/* 3. Dual Ambient Plasma Orbs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-accent/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -left-16 h-44 w-44 rounded-full bg-primary/15 blur-3xl"
        />

        {/* ───────────────── HEADER DECK ───────────────── */}
        <div className="relative flex items-center justify-between gap-3 shrink-0 border-b border-[var(--shadow-dark)]/20 pb-3.5">
          <div className="flex min-w-0 items-center gap-3.5">
            {/* Dual-tier Neumorphic Icon Pod */}
            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/80 bg-background shadow-[5px_5px_10px_var(--shadow-dark),-5px_-5px_10px_var(--shadow-light)] dark:border-white/10">
              <div className="flex h-8.5 w-8.5 items-center justify-center rounded-xl bg-gradient-to-br from-primary/20 via-primary/5 to-accent/25 text-primary shadow-[inset_1.5px_1.5px_3px_var(--shadow-dark),inset_-1.5px_-1.5px_3px_var(--shadow-light)]">
                <PieChart size={18} strokeWidth={2.3} />
              </div>
              {/* Live Pulse Dot */}
              <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full border border-background bg-gradient-to-r from-primary to-accent" />
              </span>
            </div>

            <div className="min-w-0">
              <h3 className="truncate text-sm sm:text-base font-black tracking-tight text-foreground">
                {t("reports.charts.donutTitle")}
              </h3>
              <p className="mt-0.5 truncate text-[11px] font-medium text-muted-foreground">
                {t("reports.charts.donutDesc")}
              </p>
            </div>
          </div>

          {/* Recessed Digital Total Well */}
          <div className="shrink-0 rounded-2xl border border-white/50 bg-background px-3.5 py-1.5 text-right shadow-[inset_3px_3px_6px_var(--shadow-dark),inset_-3px_-3px_6px_var(--shadow-light)] dark:border-white/5">
            <p className="font-mono text-base sm:text-lg font-black leading-none tabular-nums text-primary">
              <AnimatedNumber value={total} format={(v) => v.toLocaleString()} />
            </p>
            <p className="mt-1 text-[9px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {isVietnamese ? "Vi phạm" : "Violations"}
            </p>
          </div>
        </div>

        {/* ───────────────── 3D TACTILE DONUT STAGE ───────────────── */}
        <div className="relative flex flex-col items-center py-3 sm:py-3.5 shrink-0">
          {total > 0 ? (
            <div className="relative flex items-center justify-center">
              {/* Outer Extruded Sculpted Bezel Ring */}
              <div
                className="
                  absolute inset-[-14px] rounded-full border border-white/80 bg-background
                  shadow-[8px_8px_18px_var(--shadow-dark),-8px_-8px_18px_var(--shadow-light)]
                  dark:border-white/10
                "
              />

              {/* Inner Recessed Groove Track */}
              <div
                className="
                  absolute inset-[-3px] rounded-full bg-background/80
                  shadow-[inset_3px_3px_7px_var(--shadow-dark),inset_-3px_-3px_7px_var(--shadow-light)]
                "
              />

              <svg
                width={CHART_SIZE}
                height={CHART_SIZE}
                viewBox={`0 0 ${CHART_SIZE} ${CHART_SIZE}`}
                className="relative overflow-visible"
              >
                {/* Base Track */}
                <circle
                  cx={CENTER}
                  cy={CENTER}
                  r={RADIUS}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={STROKE_WIDTH}
                  className="text-muted/35"
                />

                {/* Luminous Segments */}
                {items.map((item) => {
                  const isActive = activeType === item.violationType;
                  const segLength =
                    ((item.percentage * (donutSweep / 100)) / 100) * CIRCUMFERENCE;

                  return (
                    <circle
                      key={item.violationType}
                      cx={CENTER}
                      cy={CENTER}
                      r={RADIUS}
                      fill="none"
                      stroke={item.color.color}
                      strokeOpacity={
                        activeType && !isActive ? 0.35 : item.color.opacity
                      }
                      strokeWidth={isActive ? STROKE_WIDTH + 4.5 : STROKE_WIDTH}
                      strokeDasharray={`${segLength} ${CIRCUMFERENCE}`}
                      strokeDashoffset={item.strokeDashoffset}
                      strokeLinecap="round"
                      transform={`rotate(-90 ${CENTER} ${CENTER})`}
                      className="cursor-pointer transition-all duration-300"
                      style={{
                        filter: isActive
                          ? `drop-shadow(0 0 8px ${item.color.color})`
                          : "drop-shadow(0 2px 3px rgba(0,0,0,0.12))",
                      }}
                      onMouseEnter={() => setActiveType(item.violationType)}
                      onMouseLeave={() => setActiveType(null)}
                      onClick={() =>
                        setActiveType((current) =>
                          current === item.violationType
                            ? null
                            : item.violationType,
                        )
                      }
                    />
                  );
                })}
              </svg>

              {/* Recessed Cockpit Center Core */}
              <div
                className="
                  absolute flex h-[98px] w-[98px] flex-col items-center justify-center rounded-full
                  border border-white/50 bg-background
                  shadow-[inset_5px_5px_11px_var(--shadow-dark),inset_-5px_-5px_11px_var(--shadow-light)]
                  dark:border-white/5
                "
              >
                <span className="mb-1 flex h-5 w-5 items-center justify-center rounded-full bg-accent/15 text-accent">
                  <Activity size={12} strokeWidth={2.4} />
                </span>

                <span className="font-mono text-2xl font-black leading-none tabular-nums text-primary">
                  <AnimatedNumber
                    value={activeItem ? activeItem.count : total}
                    format={(v) => v.toLocaleString()}
                  />
                </span>

                <span className="mt-1 text-[9px] font-extrabold uppercase tracking-wider text-muted-foreground">
                  {activeItem
                    ? isVietnamese
                      ? "Số vụ"
                      : "Cases"
                    : isVietnamese
                      ? "Tổng vụ"
                      : "Violations"}
                </span>
              </div>
            </div>
          ) : (
            <div
              className="
                flex h-[180px] w-[180px] items-center justify-center rounded-full
                border border-white/50 bg-background
                shadow-[inset_6px_6px_14px_var(--shadow-dark),inset_-6px_-6px_14px_var(--shadow-light)]
                dark:border-white/5
              "
            >
              <div className="text-center">
                <PieChart size={26} className="mx-auto mb-1.5 text-muted-foreground/50" />
                <p className="text-xs font-bold text-muted-foreground">
                  {isVietnamese ? "Chưa có dữ liệu" : "No data available"}
                </p>
              </div>
            </div>
          )}

          {/* Active Share Telemetry Pill */}
          {total > 0 && (
            <div
              className="
                mt-4 inline-flex items-center gap-2 rounded-full border border-white/60 bg-background px-3.5 py-1
                shadow-[3px_3px_7px_var(--shadow-dark),-3px_-3px_7px_var(--shadow-light)]
                dark:border-white/10
              "
            >
              <span
                className="h-2 w-2 rounded-full transition-colors duration-300"
                style={{
                  backgroundColor: activeItem
                    ? activeItem.color.color
                    : "var(--accent)",
                }}
              />
              <span className="text-[10px] font-extrabold text-foreground/85">
                {activeItem
                  ? `${getLabel(activeItem.violationType)}: ${displayPercentage.toFixed(1)}%`
                  : isVietnamese
                    ? "Tỷ trọng tổng thể 100%"
                    : "Total share 100%"}
              </span>
            </div>
          )}
        </div>

        {/* ───────────────── RECESSED CATEGORY BREAKDOWN TRAY ───────────────── */}
        <div className="relative flex min-h-0 flex-1 flex-col justify-start">
          <div className="mb-2 flex items-center justify-between px-1 shrink-0">
            <div className="flex items-center gap-1.5">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-accent/15 text-accent">
                <List size={12} strokeWidth={2.4} />
              </span>
              <h4 className="text-[11px] font-black uppercase tracking-wider text-foreground">
                {isVietnamese ? "Chi tiết phân loại" : "Category Breakdown"}
              </h4>
            </div>
            <span className="rounded-full bg-background px-2 py-0.5 font-mono text-[10px] font-bold text-muted-foreground shadow-[inset_1.5px_1.5px_3px_var(--shadow-dark),inset_-1.5px_-1.5px_3px_var(--shadow-light)]">
              {items.length} {isVietnamese ? "nhóm" : "categories"}
            </span>
          </div>

          {items.length > 0 ? (
            <div
              className="
                rounded-[20px] border border-white/45 bg-background/75 p-2
                shadow-[inset_4px_4px_9px_var(--shadow-dark),inset_-4px_-4px_9px_var(--shadow-light)]
                dark:border-white/5
              "
            >
              <div className="space-y-2 overflow-y-auto max-h-[168px] pr-1">
                {items.map((item, index) => {
                  const Icon = getIcon(item.violationType);
                  const isActive = activeType === item.violationType;

                  return (
                    <button
                      key={item.violationType}
                      type="button"
                      onMouseEnter={() => setActiveType(item.violationType)}
                      onMouseLeave={() => setActiveType(null)}
                      onClick={() =>
                        setActiveType((current) =>
                          current === item.violationType
                            ? null
                            : item.violationType,
                        )
                      }
                      className={`group relative w-full overflow-hidden rounded-xl p-2.5 text-left transition-all duration-200 cursor-pointer ${isActive
                          ? "border border-primary/35 bg-background shadow-[inset_3px_3px_7px_var(--shadow-dark),inset_-3px_-3px_7px_var(--shadow-light)]"
                          : "border border-white/75 bg-background shadow-[3px_3px_6px_var(--shadow-dark),-3px_-3px_6px_var(--shadow-light)] hover:-translate-y-0.5 hover:border-primary/25 dark:border-white/10"
                        }`}
                    >
                      {/* Active Left LED Strip */}
                      <div
                        className={`absolute bottom-2 left-0 top-2 w-1 rounded-r-full transition-opacity duration-200 ${isActive ? "opacity-100" : "opacity-0 group-hover:opacity-60"
                          }`}
                        style={{ backgroundColor: item.color.color }}
                      />

                      <div className="flex items-center gap-2.5 pl-1">
                        {/* Category Icon Housing */}
                        <div
                          className={`flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-xl shadow-[inset_1.5px_1.5px_3px_var(--shadow-dark),inset_-1.5px_-1.5px_3px_var(--shadow-light)] ${item.color.surface} ${item.color.icon}`}
                        >
                          <Icon size={14} strokeWidth={2.3} />
                        </div>

                        {/* Label + Progress */}
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center justify-between gap-1.5">
                            <span className="truncate text-[11px] font-extrabold text-foreground">
                              {getLabel(item.violationType)}
                            </span>

                            <div className="flex shrink-0 items-baseline gap-1">
                              <span
                                className={`font-mono text-[11px] font-black tabular-nums ${index % 2 === 0 ? "text-primary" : "text-accent"
                                  }`}
                              >
                                <AnimatedNumber
                                  value={item.percentage}
                                  decimals={1}
                                  delay={index * 50}
                                />
                                %
                              </span>
                              <span className="font-mono text-[9px] font-semibold text-muted-foreground tabular-nums">
                                (
                                <AnimatedNumber
                                  value={item.count}
                                  delay={index * 50}
                                  format={(v) => v.toLocaleString()}
                                />{" "}
                                {isVietnamese ? "vụ" : "cases"})
                              </span>
                            </div>
                          </div>

                          {/* Debossed Progress Track */}
                          <div
                            className="
                              mt-1.5 h-[5px] overflow-hidden rounded-full bg-background p-[0.5px]
                              shadow-[inset_1.5px_1.5px_3px_var(--shadow-dark),inset_-1.5px_-1.5px_3px_var(--shadow-light)]
                            "
                          >
                            <div
                              className={`h-full rounded-full transition-all duration-700 animate-live-shimmer ${item.color.bar}`}
                              style={{
                                width: `${Math.min(item.percentage * (donutSweep / 100), 100)}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-white/45 bg-background/70 py-5 text-center shadow-[inset_3px_3px_7px_var(--shadow-dark),inset_-3px_-3px_7px_var(--shadow-light)]">
              <ShieldAlert
                size={22}
                className="mb-1 text-muted-foreground/50"
              />
              <p className="text-xs font-bold text-muted-foreground">
                {isVietnamese
                  ? "Chưa có dữ liệu phân loại"
                  : "No category data"}
              </p>
            </div>
          )}
        </div>

        {/* ───────────────── FOOTER TELEMETRY BAR ───────────────── */}
        {items.length > 0 && (
          <div className="mt-3 flex items-center justify-between border-t border-[var(--shadow-dark)]/20 pt-2.5 shrink-0">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/60 bg-background px-2.5 py-0.5 shadow-[2px_2px_4px_var(--shadow-dark),-2px_-2px_4px_var(--shadow-light)] dark:border-white/10">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              <span className="text-[10px] font-bold text-foreground/85">
                {items.length} {isVietnamese ? "nhóm vi phạm" : "categories"}
              </span>
            </div>

            <span className="text-[10px] font-bold text-muted-foreground">
              {isVietnamese ? "Tổng cộng" : "Total"}:{" "}
              <span className="font-mono font-black text-primary tabular-nums">
                <AnimatedNumber value={total} format={(v) => v.toLocaleString()} />
              </span>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
