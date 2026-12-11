"use client";

import { useLocale } from "@/providers/locale-provider";
import type { CameraStatus } from "@/types";

export interface CameraStatusBadgeProps {
  status: CameraStatus | string;
  liveStatus?: string;
  size?: "sm" | "md";
}

interface BadgeMeta {
  label: string;
  pillClass: string;
  dotClass: string;
  title: string;
}

export function getCameraStatusLabel(
  status: CameraStatus | string,
  isVietnamese: boolean,
): string {
  switch (status) {
    case "ONLINE":
      return isVietnamese ? "Trực tuyến" : "Online";
    case "OFFLINE":
      return isVietnamese ? "Ngoại tuyến" : "Offline";
    case "CONNECTING":
      return isVietnamese ? "Đang kết nối" : "Connecting";
    case "ERROR":
      return isVietnamese ? "Lỗi tín hiệu" : "Signal Error";
    case "MAINTENANCE":
      return isVietnamese ? "Bảo trì" : "Maintenance";
    case "DEGRADED":
      return isVietnamese ? "Suy giảm" : "Degraded";
    default:
      return String(status || "-");
  }
}

export function CameraStatusBadge({
  status,
  liveStatus,
  size = "sm",
}: CameraStatusBadgeProps) {
  const { locale } = useLocale();
  const isVietnamese = locale === "vi-VN";

  let meta: BadgeMeta;

  if (liveStatus === "running") {
    meta = {
      label: "AI LIVE",
      pillClass:
        "border border-primary/35 bg-primary/15 text-primary dark:text-primary",
      dotClass: "animate-pulse bg-primary",
      title: isVietnamese
        ? "Đang phân tích AI thời gian thực"
        : "Real-time AI tracking active",
    };
  } else if (
    liveStatus === "initializing" ||
    liveStatus === "reconnecting"
  ) {
    meta = {
      label: isVietnamese ? "Đang kết nối AI" : "AI Connecting",
      pillClass:
        "border border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300",
      dotClass: "animate-pulse bg-amber-500",
      title: isVietnamese
        ? "Đang khởi tạo hoặc kết nối lại phiên AI"
        : "Initializing or reconnecting AI session",
    };
  } else {
    switch (status) {
      case "ONLINE":
        meta = {
          label: getCameraStatusLabel(status, isVietnamese),
          pillClass:
            "border border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
          dotClass: "bg-emerald-600 dark:bg-emerald-400",
          title: isVietnamese
            ? "Thiết bị trực tuyến"
            : "Device online and reachable",
        };
        break;
      case "ERROR":
        meta = {
          label: getCameraStatusLabel(status, isVietnamese),
          pillClass:
            "border border-rose-500/35 bg-rose-500/15 text-rose-800 dark:text-rose-300",
          dotClass: "bg-rose-600 dark:bg-rose-400",
          title: isVietnamese
            ? "Lỗi tín hiệu kết nối thiết bị"
            : "Device connection fault",
        };
        break;
      case "DEGRADED":
        meta = {
          label: getCameraStatusLabel(status, isVietnamese),
          pillClass:
            "border border-orange-500/35 bg-orange-500/15 text-orange-800 dark:text-orange-300",
          dotClass: "bg-orange-600 dark:bg-orange-400",
          title: isVietnamese
            ? "Tín hiệu suy giảm hoặc không ổn định"
            : "Stream signal degraded or unstable",
        };
        break;
      case "MAINTENANCE":
      case "CONNECTING":
        meta = {
          label: getCameraStatusLabel(status, isVietnamese),
          pillClass:
            "border border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300",
          dotClass: "bg-amber-600 dark:bg-amber-400",
          title: getCameraStatusLabel(status, isVietnamese),
        };
        break;
      default:
        meta = {
          label: getCameraStatusLabel(status, isVietnamese),
          pillClass:
            "border border-slate-400/35 bg-slate-500/12 text-slate-700 dark:text-slate-300",
          dotClass: "bg-slate-500 dark:bg-slate-400",
          title: isVietnamese ? "Thiết bị ngoại tuyến" : "Device offline",
        };
        break;
    }
  }

  return (
    <span
      title={meta.title}
      className={`inline-flex items-center gap-1.5 rounded-full font-extrabold ${meta.pillClass} ${
        size === "md"
          ? "px-3 py-1 text-[11px]"
          : "px-2.5 py-0.5 text-[10px]"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {meta.label}
    </span>
  );
}
