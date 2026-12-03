"use client";

import { useMemo, useState } from "react";
import { Activity, Camera, CheckCircle2, Filter, Gauge, Radio, TriangleAlert } from "lucide-react";
import { useLocale } from "@/providers/locale-provider";
import { AnimatedNumber } from "@/components/ui/animated-number";
import type { CameraAiHealthItem, CameraAiHealthStatus } from "@/lib/ai-performance";
import { AiCardHelpButton } from "./ai-metrics-guide-modal";

export interface CameraAiHealthCardProps {
  items?: CameraAiHealthItem[];
  loading?: boolean;
  selectedCameraId?: string;
  onSelectCamera?: (cameraId: string) => void;
  className?: string;
  onOpenGuide?: () => void;
}

type HealthFilterMode = "all" | "active_telemetry" | "attention";

function formatCompactFrames(frames: number | null): string {
  if (frames === null || !Number.isFinite(frames)) return "--";
  if (frames >= 1_000_000) return `${(frames / 1_000_000).toFixed(2)}M`;
  if (frames >= 1_000) return `${(frames / 1_000).toFixed(1)}K`;
  return frames.toLocaleString();
}

export function CameraAiHealthCard({
  items = [],
  loading = false,
  selectedCameraId = "",
  onSelectCamera,
  className = "",
  onOpenGuide,
}: CameraAiHealthCardProps) {
  const { t, locale } = useLocale();
  const isVi = locale === "vi-VN";
  const [filterMode, setFilterMode] = useState<HealthFilterMode>("all");

  const shellShadow =
    "shadow-[0_2px_0_rgba(255,255,255,0.8)_inset,0_-2px_0_rgba(0,0,0,0.025)_inset,8px_10px_18px_var(--shadow-dark),-8px_-8px_18px_var(--shadow-light)]";

  const statusMeta = (status: CameraAiHealthStatus) => {
    switch (status) {
      case "healthy":
        return {
          label: isVi ? "Ổn định" : "Healthy",
          className: "border-primary/30 bg-primary/10 text-primary",
        };
      case "warning":
        return {
          label: isVi ? "Chậm / Báo nhầm" : "Degraded",
          className: "border-accent/30 bg-accent/10 text-accent",
        };
      case "critical":
        return {
          label: isVi ? "Quá tải SLA" : "SLA Breach",
          className: "border-accent/45 bg-accent/15 text-accent",
        };
      default:
        return {
          label: isVi ? "Chưa có Telemetry" : "No Telemetry",
          className: "border-border/40 bg-muted/50 text-muted-foreground",
        };
    }
  };

  const telemetryCount = useMemo(
    () => items.filter((item) => item.avgLatencyMs !== null || item.avgFps !== null).length,
    [items],
  );

  const attentionCount = useMemo(
    () =>
      items.filter(
        (item) =>
          item.healthStatus === "warning" ||
          item.healthStatus === "critical" ||
          (item.falseAlarmRate !== null && item.falseAlarmRate >= 15),
      ).length,
    [items],
  );

  const filteredItems = useMemo(() => {
    if (filterMode === "active_telemetry") {
      return items.filter((item) => item.avgLatencyMs !== null || item.avgFps !== null);
    }
    if (filterMode === "attention") {
      return items.filter(
        (item) =>
          item.healthStatus === "warning" ||
          item.healthStatus === "critical" ||
          (item.falseAlarmRate !== null && item.falseAlarmRate >= 15),
      );
    }
    return items;
  }, [items, filterMode]);

  if (loading) {
    return (
      <section
        aria-busy="true"
        className={`relative flex flex-col justify-between overflow-hidden rounded-[26px] border border-border/40 bg-surface p-4 sm:p-5 min-h-[460px] lg:h-[590px] ${shellShadow} ${className}`}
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

  return (
    <section
      className={`relative isolate flex flex-col justify-between overflow-hidden rounded-[26px] border border-border/40 bg-surface p-4 sm:p-5 min-h-[460px] max-h-[680px] sm:h-[590px] sm:max-h-none ${shellShadow} ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-0 h-px bg-white/90 dark:bg-white/15"
      />

      {/* Header */}
      <header className="shrink-0 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] border border-border/40 bg-surface text-primary shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,4px_5px_9px_var(--shadow-dark),-4px_-4px_9px_var(--shadow-light)]">
              <Camera className="h-5 w-5 stroke-[2.2]" />
            </div>

            <div className="min-w-0">
              <h4 className="truncate text-sm font-extrabold tracking-[-0.025em] text-foreground sm:text-[15px]">
                {t("aiMetrics.cameraHealth.title")}
              </h4>
              <p className="mt-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                {t("aiMetrics.cameraHealth.subtitle")}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-xl border border-border/40 bg-surface px-2.5 py-1.5 text-xs font-bold text-foreground shadow-[2px_3px_5px_var(--shadow-dark),-2px_-2px_5px_var(--shadow-light)]">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              <span className="tabular-nums">
                <AnimatedNumber value={telemetryCount} />/{items.length}
              </span>
              <span className="text-[11px] font-medium text-muted-foreground">
                {isVi ? "có số liệu" : "active"}
              </span>
            </div>
            {onOpenGuide && <AiCardHelpButton onClick={onOpenGuide} />}
          </div>
        </div>

        {/* Filter pills */}
        {items.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-border/35 bg-surface/80 p-0.5 shadow-[inset_1px_1px_3px_var(--shadow-dark)]">
              {(
                [
                  { key: "all", label: `${isVi ? "Tất cả" : "All"} (${items.length})` },
                  { key: "active_telemetry", label: `${isVi ? "Có Telemetry" : "With Telemetry"} (${telemetryCount})` },
                  { key: "attention", label: `${isVi ? "Cần chú ý" : "Attention"} (${attentionCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterMode(tab.key)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all ${
                    filterMode === tab.key
                      ? "bg-surface text-primary border border-border/40 shadow-[1px_2px_4px_var(--shadow-dark),-1px_-1px_3px_var(--shadow-light)]"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {selectedCameraId && onSelectCamera && (
              <button
                type="button"
                onClick={() => onSelectCamera("")}
                className="text-[11px] font-bold text-primary hover:underline"
              >
                {isVi ? "Bỏ lọc camera" : "Clear camera filter"}
              </button>
            )}
          </div>
        )}
      </header>

      <div className="my-3 h-px bg-border/60 shadow-[0_1px_0_rgba(255,255,255,0.6)] dark:shadow-none shrink-0" />

      {/* Recessed list chamber */}
      <div className="flex-1 min-h-0 flex flex-col rounded-[20px] border border-border/30 bg-background/30 p-2.5 sm:p-3 shadow-[inset_4px_4px_9px_var(--shadow-dark),inset_-4px_-4px_9px_var(--shadow-light)]">
        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
            <Radio className="h-7 w-7 text-muted-foreground/60" />
            <div className="space-y-1 max-w-[300px]">
              <p className="text-sm font-bold text-foreground">
                {t("aiMetrics.cameraHealth.noData")}
              </p>
              <p className="text-xs text-muted-foreground">
                {isVi
                  ? "Khi có camera ONLINE chạy luồng AI, thông số FPS, độ trễ và tỷ lệ báo nhầm của từng camera sẽ tự động cập nhật tại đây."
                  : "Once ONLINE cameras stream through the AI Engine, per-camera FPS, latency, and alert reliability will appear here."}
              </p>
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 text-center">
            <Filter className="h-6 w-6 text-muted-foreground/60" />
            <p className="text-xs font-semibold text-muted-foreground">
              {isVi ? "Không có camera nào khớp bộ lọc hiện tại." : "No cameras match the active filter."}
            </p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1 [scrollbar-width:thin]">
            {filteredItems.map((cam) => {
              const badge = statusMeta(cam.healthStatus);
              const isSelected = selectedCameraId === cam.cameraId;
              const isOnline = cam.cameraStatus?.toUpperCase() === "ONLINE";

              return (
                <article
                  key={cam.cameraId}
                  onClick={() =>
                    onSelectCamera?.(isSelected ? "" : cam.cameraId)
                  }
                  className={`rounded-2xl border bg-surface p-3 transition-all ${
                    onSelectCamera ? "cursor-pointer" : ""
                  } ${
                    isSelected
                      ? "border-primary/70 ring-2 ring-primary/25 shadow-[0_6px_16px_var(--shadow-dark)]"
                      : "border-border/40 shadow-[3px_4px_8px_var(--shadow-dark),-3px_-3px_8px_var(--shadow-light)] hover:-translate-y-0.5"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-[11px] font-extrabold text-primary">
                          {cam.cameraCode}
                        </span>
                        <span className="truncate text-xs font-bold text-foreground">
                          {cam.cameraName}
                        </span>
                        {cam.cameraStatus && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                              isOnline
                                ? "bg-primary/10 text-primary"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isOnline ? "bg-primary" : "bg-muted-foreground/50"
                              }`}
                            />
                            {cam.cameraStatus}
                          </span>
                        )}
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {/* Metrics Grid */}
                  <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl border border-border/25 bg-background/40 p-2 shadow-[inset_2px_2px_5px_var(--shadow-dark),inset_-2px_-2px_5px_var(--shadow-light)]">
                    <div>
                      <p className="flex items-center gap-1 text-[10px] text-muted-foreground">
                        <Gauge className="h-3 w-3 text-primary" />
                        <span>Latency</span>
                      </p>
                      <p className="text-xs font-extrabold tabular-nums text-foreground">
                        {cam.avgLatencyMs !== null ? `${cam.avgLatencyMs.toFixed(1)} ms` : "--"}
                      </p>
                    </div>

                    <div>
                      <p className="flex items-center gap-1 text-[10px] text-muted-foreground">
                        <Activity className="h-3 w-3 text-accent" />
                        <span>FPS</span>
                      </p>
                      <p className="text-xs font-extrabold tabular-nums text-foreground">
                        {cam.avgFps !== null ? `${cam.avgFps.toFixed(1)}` : "--"}
                      </p>
                    </div>

                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        {isVi ? "Frames" : "Frames"}
                      </p>
                      <p className="text-xs font-extrabold tabular-nums text-foreground">
                        {formatCompactFrames(cam.totalFrames)}
                      </p>
                    </div>

                    <div>
                      <p className="flex items-center gap-1 text-[10px] text-muted-foreground">
                        {cam.falseAlarmRate !== null && cam.falseAlarmRate >= 15 ? (
                          <TriangleAlert className="h-3 w-3 text-accent" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3 text-primary" />
                        )}
                        <span>{isVi ? "Báo nhầm" : "False"}</span>
                      </p>
                      <p className="text-xs font-extrabold tabular-nums text-foreground">
                        {cam.falseAlarmRate !== null
                          ? `${cam.falseAlarmRate.toFixed(1)}%`
                          : cam.totalViolations > 0
                            ? `${cam.totalViolations} ${isVi ? "ca" : "alerts"}`
                            : "--"}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 pt-2.5 border-t border-border/30 shrink-0">
        <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-primary" />
            {isVi ? "Ổn định (≤40ms, ≥25 FPS)" : "Healthy (≤40ms, ≥25 FPS)"}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-accent" />
            {isVi ? "Chậm / Báo nhầm ≥15%" : "Degraded / ≥15% false"}
          </span>
        </div>

        <span className="text-[10px] font-semibold text-muted-foreground">
          {onSelectCamera
            ? isVi
              ? "Bấm vào camera để lọc"
              : "Click camera to filter"
            : "AI ENGINE"}
        </span>
      </footer>
    </section>
  );
}
