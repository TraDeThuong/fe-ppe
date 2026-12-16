"use client";

import { useState } from "react";
import { AlertOctagon, AlertTriangle, Loader2, Plus, Sliders, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { IncidentSeverityBadge } from "@/components/features/incidents/incident-severity-badge";
import {
  extractPlottedBoundaryPoints,
  RestrictedAreaDrawer,
} from "./restricted-area-drawer";
import { ZoneStatusBadge } from "./site-status-badge";
import { useDeleteRestrictedArea, useRestrictedAreas } from "@/hooks/sites";
import { useCan } from "@/hooks/use-can";
import { useLocale } from "@/providers/locale-provider";
import type { RestrictedAreaItem, SiteStatus } from "@/types";

export interface RestrictedAreaPanelProps {
  siteId: string;
  siteStatus?: SiteStatus | string;
}

export function RestrictedAreaPanel({ siteId, siteStatus }: RestrictedAreaPanelProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const can = useCan();
  const canRead = can("PPE_RESTRICTED_AREA_READ");
  const canManage = can("PPE_RESTRICTED_AREA_MANAGE");
  const isSiteActive = !siteStatus || siteStatus === "ACTIVE";
  const canWrite = canManage && isSiteActive;

  const { data: areas = [], isLoading } = useRestrictedAreas(
    siteId,
    Boolean(siteId) && canRead,
  );
  const deleteArea = useDeleteRestrictedArea();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedArea, setSelectedArea] = useState<RestrictedAreaItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RestrictedAreaItem | null>(null);

  const handleOpenCreate = () => {
    setSelectedArea(null);
    setDrawerOpen(true);
  };

  const handleOpenEdit = (area: RestrictedAreaItem) => {
    setSelectedArea(area);
    setDrawerOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteArea.isPending) return;
    try {
      await deleteArea.mutateAsync({
        siteId,
        areaId: deleteTarget.id,
        name: deleteTarget.name,
      });
      setDeleteTarget(null);
    } catch {
      // Mutation toast handles API errors.
    }
  };

  return (
    <div className="space-y-4">
      {canManage && !isSiteActive && (
        <div className="rounded-xl border border-amber-300/70 bg-amber-100/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-300">
          {isVietnamese
            ? "Công trường hiện không ở trạng thái hoạt động, nên không thể thêm hoặc chỉnh sửa vùng cấm."
            : "This site is not active, so restricted areas cannot be added or modified."}
        </div>
      )}

      {/* Add Trigger Button */}
      {canWrite && (
        <Button
          variant="outline"
          size="sm"
          onClick={handleOpenCreate}
          className="flex items-center gap-1.5 text-xs w-full justify-center text-danger hover:text-danger border-danger/30 hover:bg-danger/10 shadow-sm"
        >
          <Plus className="h-4 w-4" />
          <span>{t("sites.restricted.addArea")}</span>
        </Button>
      )}

      {/* Areas List */}
      <div className="space-y-2">
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-surface-elevated/40" />
            ))}
          </div>
        ) : areas.length === 0 ? (
          <div className="rounded-xl border border-border/30 bg-surface/30 p-8 text-center text-xs text-muted-foreground">
            {t("sites.restricted.empty")}
          </div>
        ) : (
          areas.map((area) => {
            const pointCount = extractPlottedBoundaryPoints(area.boundary).length;
            const hasValidBoundary = pointCount >= 3;

            return (
              <div
                key={area.id}
                className="flex items-center justify-between rounded-xl border border-border/40 bg-surface/60 p-3 shadow-nm-inset transition hover:border-danger/30"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-danger/10 text-danger">
                    <AlertOctagon className="h-4 w-4" />
                  </span>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-bold text-foreground truncate">{area.name}</p>
                      <IncidentSeverityBadge severity="CRITICAL" />
                      <ZoneStatusBadge status={area.status || "ACTIVE"} />
                      {hasValidBoundary ? (
                        <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                          {pointCount} {isVietnamese ? "điểm ranh giới" : "pts"}
                        </span>
                      ) : (
                        <span className="rounded bg-amber-100/85 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-300/70 dark:border-amber-700/50">
                          {isVietnamese ? "Chưa vẽ trên camera" : "Not plotted on camera"}
                        </span>
                      )}
                    </div>

                    {area.description && (
                      <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                        {area.description}
                      </p>
                    )}
                  </div>
                </div>

                {canWrite && (
                  <div className="flex items-center gap-1 shrink-0 ml-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(area)}
                      title={isVietnamese ? "Chỉnh sửa thông tin vùng cấm" : "Edit restricted area details"}
                      aria-label={isVietnamese ? `Sửa ${area.name}` : `Edit ${area.name}`}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-elevated hover:text-danger transition"
                    >
                      <Sliders className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(area)}
                      disabled={deleteArea.isPending}
                      title={isVietnamese ? "Xóa vùng cấm" : "Delete area"}
                      aria-label={isVietnamese ? `Xóa ${area.name}` : `Delete ${area.name}`}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-elevated hover:text-danger transition"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Interactive Boundary Canvas Drawer */}
      <RestrictedAreaDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        siteId={siteId}
        area={selectedArea}
      />

      {/* Delete Restricted Area Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next && !deleteArea.isPending) setDeleteTarget(null);
        }}
        title={isVietnamese ? "Xác nhận xóa vùng cấm" : "Confirm Delete Restricted Area"}
        description={
          isVietnamese
            ? "Thao tác này sẽ gỡ bỏ vùng cấm khỏi cấu hình công trường."
            : "This action removes the restricted area from the site configuration."
        }
        icon={<AlertTriangle className="h-5 w-5 text-danger" />}
        preventClose={deleteArea.isPending}
        size="sm"
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeleteTarget(null)}
              disabled={deleteArea.isPending}
              className="w-full sm:w-auto"
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => void confirmDelete()}
              disabled={deleteArea.isPending}
              className="flex w-full items-center justify-center gap-2 sm:w-auto"
            >
              {deleteArea.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              <span>{isVietnamese ? "Xóa vùng cấm" : "Delete area"}</span>
            </Button>
          </div>
        }
      >
        {deleteTarget && (
          <div className="rounded-xl border border-danger/25 bg-danger/10 p-3 text-center">
            <p className="text-xs font-bold text-danger">{deleteTarget.name}</p>
            {deleteTarget.description && (
              <p className="mt-1 text-[11px] text-muted-foreground">{deleteTarget.description}</p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
