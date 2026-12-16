"use client";

import { useLocale } from "@/providers/locale-provider";
import type { RestrictedAreaStatus, SiteStatus, ZoneStatus } from "@/types";

const SITE_STATUS_STYLES: Record<SiteStatus, string> = {
  ACTIVE:
    "border-emerald-300/80 bg-emerald-100/90 text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/50 dark:text-emerald-300",
  INACTIVE:
    "border-slate-300/80 bg-slate-100/90 text-slate-700 dark:border-slate-600/60 dark:bg-slate-900/60 dark:text-slate-300",
  COMPLETED:
    "border-blue-300/80 bg-blue-100/90 text-blue-800 dark:border-blue-700/60 dark:bg-blue-950/50 dark:text-blue-300",
  ARCHIVED:
    "border-amber-300/80 bg-amber-100/90 text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-300",
};

const ZONE_STATUS_STYLES: Record<ZoneStatus | RestrictedAreaStatus, string> = {
  ACTIVE:
    "border-emerald-300/80 bg-emerald-100/90 text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/50 dark:text-emerald-300",
  INACTIVE:
    "border-slate-300/80 bg-slate-100/90 text-slate-700 dark:border-slate-600/60 dark:bg-slate-900/60 dark:text-slate-300",
  MAINTENANCE:
    "border-amber-300/80 bg-amber-100/90 text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-300",
};

export interface SiteStatusBadgeProps {
  status?: SiteStatus | string | null;
  className?: string;
}

export function SiteStatusBadge({ status, className = "" }: SiteStatusBadgeProps) {
  const { locale, t } = useLocale();
  const isVi = locale.startsWith("vi");
  const normalized = (status || "INACTIVE") as SiteStatus;

  const labelMap: Record<SiteStatus, string> = {
    ACTIVE: t("sites.status.active"),
    INACTIVE: isVi ? "Tạm dừng" : "Inactive",
    COMPLETED: t("sites.status.completed"),
    ARCHIVED: isVi ? "Đã lưu trữ" : "Archived",
  };

  const badgeStyle =
    SITE_STATUS_STYLES[normalized] ??
    "border-slate-300/80 bg-slate-100/90 text-slate-700 dark:border-slate-600/60 dark:bg-slate-900/60 dark:text-slate-300";

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${badgeStyle} ${className}`}
    >
      {labelMap[normalized] ?? (isVi ? "Không xác định" : "Unknown")}
    </span>
  );
}

export interface ZoneStatusBadgeProps {
  status?: ZoneStatus | RestrictedAreaStatus | string | null;
  className?: string;
}

export function ZoneStatusBadge({ status, className = "" }: ZoneStatusBadgeProps) {
  const { locale } = useLocale();
  const isVi = locale.startsWith("vi");
  const normalized = (status || "INACTIVE") as ZoneStatus;

  const labelMap: Record<ZoneStatus, string> = {
    ACTIVE: isVi ? "Hoạt động" : "Active",
    INACTIVE: isVi ? "Tạm dừng" : "Inactive",
    MAINTENANCE: isVi ? "Bảo trì" : "Maintenance",
  };

  const badgeStyle =
    ZONE_STATUS_STYLES[normalized] ??
    "border-slate-300/80 bg-slate-100/90 text-slate-700 dark:border-slate-600/60 dark:bg-slate-900/60 dark:text-slate-300";

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeStyle} ${className}`}
    >
      {labelMap[normalized] ?? (isVi ? "Không xác định" : "Unknown")}
    </span>
  );
}
