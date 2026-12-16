"use client";

import Link from "next/link";
import { ArrowRight, Eye, ShieldAlert, Wrench } from "lucide-react";
import { useLocale } from "@/providers/locale-provider";
import type { MaintenanceModeStatus } from "@/types";

export interface MaintenanceAdminBannerProps {
  className?: string;
  mode?: MaintenanceModeStatus;
  canAccessMaintenance?: boolean;
}

export function MaintenanceAdminBanner({
  className = "",
  mode = "MAINTENANCE",
  canAccessMaintenance = true,
}: MaintenanceAdminBannerProps) {
  const { t } = useLocale();
  const isReadOnly = mode === "READ_ONLY";

  return (
    <aside
      aria-label={
        isReadOnly
          ? t("maintenance.banner.readOnlyWarning")
          : t("maintenance.banner.warning")
      }
      className={`relative z-40 flex items-center justify-between gap-3 border-b px-3 py-2 text-xs text-foreground backdrop-blur-md shadow-[0_2px_8px_var(--shadow-dark)] sm:px-6 ${
        isReadOnly
          ? "border-info/30 bg-info/10"
          : "border-warning/30 bg-warning/10"
      } ${className}`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
            isReadOnly
              ? "bg-info/20 text-info"
              : "bg-warning/20 text-warning"
          }`}
        >
          {isReadOnly ? (
            <Eye className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-4 w-4 animate-pulse" aria-hidden="true" />
          )}
        </span>
        <p className="truncate font-semibold tracking-wide">
          {isReadOnly
            ? t("maintenance.banner.readOnlyWarning")
            : t("maintenance.banner.warning")}
        </p>
      </div>

      {canAccessMaintenance && (
        <Link
          href="/maintenance"
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border bg-background/80 px-3 py-1 font-bold shadow-[2px_2px_5px_var(--shadow-dark)] transition-all hover:bg-background active:scale-95 ${
            isReadOnly
              ? "border-info/40 text-info hover:text-info/80"
              : "border-warning/40 text-warning hover:text-warning/80"
          }`}
        >
          <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("maintenance.banner.action")}</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      )}
    </aside>
  );
}
