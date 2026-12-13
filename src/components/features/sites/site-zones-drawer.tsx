"use client";

import { useState } from "react";
import { AlertOctagon, Layers } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ZoneListPanel } from "./zone-list-panel";
import { RestrictedAreaPanel } from "./restricted-area-panel";
import { SiteStatusBadge } from "./site-status-badge";
import { useCan } from "@/hooks/use-can";
import { useLocale } from "@/providers/locale-provider";
import type { SiteItem } from "@/types";

export type SiteZonesTab = "zones" | "restricted";

export interface SiteZonesDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  site: SiteItem | null;
  /** Tab hiển thị mỗi lần mở drawer (mặc định: phân khu). */
  initialTab?: SiteZonesTab;
}

export function SiteZonesDrawer({
  open,
  onOpenChange,
  site,
  initialTab = "zones",
}: SiteZonesDrawerProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const can = useCan();
  const canReadZones = can("PPE_ZONE_READ") || can("PPE_ZONE_MANAGE");
  const canReadAreas =
    can("PPE_RESTRICTED_AREA_READ") || can("PPE_RESTRICTED_AREA_MANAGE");

  const resolvedInitialTab: SiteZonesTab =
    initialTab === "restricted" && canReadAreas
      ? "restricted"
      : canReadZones
        ? "zones"
        : "restricted";

  const [activeTab, setActiveTab] = useState<SiteZonesTab>(resolvedInitialTab);

  // Mỗi lần drawer mở lại thì chuyển về đúng tab được yêu cầu và được phép xem.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setActiveTab(resolvedInitialTab);
  }

  if (!site) return null;

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t("sites.zonesDrawer.title")}
      description={t("sites.zonesDrawer.subtitle", { name: site.name })}
      icon={<Layers className="h-5 w-5 text-primary" />}
      size="lg"
      footer={
        <div className="flex w-full items-center justify-end sm:w-auto">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="w-full sm:w-auto"
          >
            {isVietnamese ? "Đóng" : "Close"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Site Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 rounded-xl border border-border/40 bg-surface/60 p-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-xs font-bold text-primary">
              {site.code}
            </span>
            <span className="text-muted-foreground">•</span>
            <span className="text-xs font-semibold text-foreground truncate">
              {site.name}
            </span>
            <SiteStatusBadge status={site.status} />
          </div>
          {site.address && (
            <span className="text-[11px] text-muted-foreground line-clamp-1 sm:max-w-xs">
              {site.address}
            </span>
          )}
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center rounded-xl border border-border/40 bg-surface p-1 shadow-nm-inset">
          {canReadZones && (
            <button
              type="button"
              onClick={() => setActiveTab("zones")}
              className={`flex flex-1 items-center justify-center gap-1.5 sm:gap-2 rounded-lg py-2 px-2 text-xs font-semibold transition ${
                activeTab === "zones"
                  ? "bg-surface-elevated text-primary shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Layers className="h-4 w-4 shrink-0" />
              <span className="truncate">{t("sites.zonesDrawer.tabZones")}</span>
            </button>
          )}

          {canReadAreas && (
            <button
              type="button"
              onClick={() => setActiveTab("restricted")}
              className={`flex flex-1 items-center justify-center gap-1.5 sm:gap-2 rounded-lg py-2 px-2 text-xs font-semibold transition ${
                activeTab === "restricted"
                  ? "bg-amber-100/85 text-amber-800 shadow-sm dark:bg-amber-950/50 dark:text-amber-300"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <AlertOctagon className="h-4 w-4 shrink-0" />
              <span className="truncate">{t("sites.zonesDrawer.tabRestricted")}</span>
            </button>
          )}
        </div>

        {/* Tab Content */}
        <div className="pt-1">
          {activeTab === "zones" && canReadZones ? (
            <ZoneListPanel siteId={site.id} siteStatus={site.status} />
          ) : canReadAreas ? (
            <RestrictedAreaPanel siteId={site.id} siteStatus={site.status} />
          ) : (
            <p className="py-6 text-center text-xs text-muted-foreground">
              {isVietnamese
                ? "Bạn chưa được cấp quyền xem phân khu hoặc vùng cấm."
                : "You do not have permission to view zones or restricted areas."}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
