"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { IncidentMobileList } from "@/components/features/incidents/mobile";
import { useLocale } from "@/providers/locale-provider";
import type { IncidentItem } from "@/types";
import type { DashboardPreset } from "@/types/dashboard.types";

interface StatTile {
  key: string;
  label: string;
  value: string;
  sublabel?: string;
  href: string;
  tone: "warning" | "primary" | "success" | "muted";
}

const TONE_CLASS: Record<StatTile["tone"], string> = {
  warning: "text-warning",
  primary: "text-primary",
  success: "text-success",
  muted: "text-foreground",
};

const MOBILE_PRESETS: DashboardPreset[] = ["today", "7d", "month"];

export interface DashboardMobileOverviewProps {
  isOfficer: boolean;
  canViewIncidents: boolean;
  canViewCameras: boolean;
  canViewReports?: boolean;
  pendingCount: number | null;
  confirmedCount: number | null;
  onlineCameras: number | null;
  totalCameras: number | null;
  periodTotal?: number | null;
  falseAlarmRate?: number | null;
  resolutionRate?: number | null;
  preset?: DashboardPreset;
  onChangePreset?: (preset: DashboardPreset) => void;
  periodHref?: string;
  pendingHref: string;
  confirmedHref: string;
  viewAllHref: string;
  incidents: IncidentItem[];
  incidentsLoading: boolean;
  incidentsError: boolean;
  onRetry: () => void;
  highlightedId?: string | null;
}

/**
 * Tổng quan trên mobile (< 768px): hàng ô số liệu hiện tại, bộ chọn Kỳ gọn + 2 ô KPI trong kỳ và danh sách sự cố chưa xử lý.
 * Tắt trên mobile: mô hình 3D, đồng hồ, tab 01/02/03, biểu đồ desktop, lối tắt (đã có tab đáy).
 */
export function DashboardMobileOverview({
  isOfficer,
  canViewIncidents,
  canViewCameras,
  canViewReports = false,
  pendingCount,
  confirmedCount,
  onlineCameras,
  totalCameras,
  periodTotal = null,
  falseAlarmRate = null,
  resolutionRate = null,
  preset = "today",
  onChangePreset,
  periodHref,
  pendingHref,
  confirmedHref,
  viewAllHref,
  incidents,
  incidentsLoading,
  incidentsError,
  onRetry,
  highlightedId,
}: DashboardMobileOverviewProps) {
  const { t, number, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const show = (value: number | null) =>
    value === null ? "—" : number.format(value);
  const formatPct = (value: number | null) =>
    typeof value === "number" && Number.isFinite(value)
      ? `${number.format(Math.round(value * 10) / 10)}%`
      : "—";

  const pendingTile: StatTile = {
    key: "pending",
    label: isVietnamese ? "Chờ duyệt" : "To review",
    value: show(pendingCount),
    href: pendingHref,
    tone: pendingCount ? "warning" : "muted",
  };
  const confirmedTile: StatTile = {
    key: "confirmed",
    label: t("incidents.status.confirmed"),
    value: show(confirmedCount),
    href: confirmedHref,
    tone: confirmedCount ? "primary" : "muted",
  };
  const cameraTile: StatTile = {
    key: "cameras",
    label: isVietnamese ? "Camera bật" : "Cameras on",
    value:
      onlineCameras === null || totalCameras === null
        ? "—"
        : `${number.format(onlineCameras)}/${number.format(totalCameras)}`,
    href: "/cameras",
    tone:
      !totalCameras || onlineCameras === null
        ? "muted"
        : onlineCameras < totalCameras
          ? "warning"
          : "success",
  };

  const tiles: StatTile[] = [
    ...(canViewIncidents ? (isOfficer ? [confirmedTile, pendingTile] : [pendingTile, confirmedTile]) : []),
    ...(canViewCameras ? [cameraTile] : []),
  ];

  const showPeriodSection = canViewReports || canViewIncidents;

  return (
    <div className="space-y-4">
      <h1 className="sr-only">{t("nav.dashboard")}</h1>

      {tiles.length > 0 && (
        <ul
          className="grid gap-2.5"
          style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}
        >
          {tiles.map((tile) => (
            <li key={tile.key}>
              <Link
                href={tile.href}
                className="flex min-h-20 flex-col justify-between rounded-2xl border border-border/70 bg-background p-3 shadow-nm-sm transition-shadow active:shadow-nm-pressed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                <span className={`text-2xl font-bold tabular-nums leading-none ${TONE_CLASS[tile.tone]}`}>
                  {tile.value}
                </span>
                <span className="mt-2 line-clamp-2 text-sm font-medium leading-tight text-muted-foreground">
                  {tile.label}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {showPeriodSection && (
        <section aria-label={t("dashboard.period.title")} className="space-y-2.5">
          {onChangePreset && (
            <div
              role="group"
              aria-label={t("dashboard.period.title")}
              className="grid grid-cols-3 gap-1.5 rounded-2xl border border-border/60 bg-background p-1 shadow-nm-inset"
            >
              {MOBILE_PRESETS.map((key) => {
                const active = preset === key;
                const shortLabel =
                  key === "today"
                    ? t("dashboard.period.today")
                    : key === "7d"
                      ? isVietnamese
                        ? "7 ngày"
                        : "7 days"
                      : t("dashboard.period.month");
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangePreset(key)}
                    className={`min-h-9 cursor-pointer rounded-xl px-2 text-xs font-bold transition-all ${
                      active
                        ? "bg-surface text-primary shadow-nm-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <Link
              href={periodHref || viewAllHref}
              className="flex min-h-20 flex-col justify-between rounded-2xl border border-border/70 bg-background p-3 shadow-nm-sm transition-shadow active:shadow-nm-pressed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            >
              <span className="text-2xl font-bold tabular-nums leading-none text-primary">
                {show(periodTotal)}
              </span>
              <span className="mt-2 line-clamp-2 text-xs font-semibold leading-tight text-muted-foreground">
                {t("dashboard.kpi.periodTotal")}
              </span>
            </Link>

            <div className="flex min-h-20 flex-col justify-between rounded-2xl border border-border/70 bg-background p-3 shadow-nm-sm">
              <span
                className={`text-2xl font-bold tabular-nums leading-none ${
                  falseAlarmRate !== null && falseAlarmRate >= 30
                    ? "text-warning"
                    : "text-foreground"
                }`}
              >
                {formatPct(falseAlarmRate)}
              </span>
              <div className="mt-2 space-y-0.5">
                <span className="block line-clamp-1 text-xs font-semibold leading-tight text-muted-foreground">
                  {t("dashboard.kpi.falseAlertRate")}
                </span>
                {canViewReports && (
                  <span className="block truncate font-mono text-[11px] font-semibold text-primary">
                    {t("dashboard.helmet.resolutionRate")}: {formatPct(resolutionRate)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {canViewIncidents && (
        <section aria-labelledby="dashboard-mobile-incidents" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="dashboard-mobile-incidents" className="text-base font-bold text-foreground">
              {isVietnamese ? "Sự cố chưa xử lý" : "Open incidents"}
            </h2>
            <Link
              href={viewAllHref}
              className="-mr-2 inline-flex h-11 items-center gap-0.5 rounded-full px-2 text-sm font-semibold text-primary active:bg-primary/10"
            >
              {isVietnamese ? "Xem tất cả" : "View all"}
              <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <IncidentMobileList
            incidents={incidents.slice(0, 5)}
            loading={incidentsLoading}
            error={incidentsError ? new Error("load failed") : undefined}
            onRetry={onRetry}
            showStatus
            highlightedId={highlightedId}
            page={1}
            totalPages={1}
            onPageChange={() => undefined}
          />
        </section>
      )}
    </div>
  );
}
