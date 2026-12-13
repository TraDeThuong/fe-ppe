"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Edit2, Layers, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import {
  useCreateZone,
  useDeleteZone,
  useSiteZones,
  useUpdateZone,
} from "@/hooks/sites";
import { useCan } from "@/hooks/use-can";
import { isCodeTaken, sanitizeManualCode } from "@/lib/code-generator";
import { useLocale } from "@/providers/locale-provider";
import { generateUniqueZoneCode } from "./site-helpers";
import { ZoneStatusBadge } from "./site-status-badge";
import type { SiteStatus, ZoneItem, ZoneStatus } from "@/types";

export interface ZoneListPanelProps {
  siteId: string;
  siteStatus?: SiteStatus | string;
}

export function ZoneListPanel({ siteId, siteStatus }: ZoneListPanelProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const can = useCan();
  const canRead = can("PPE_ZONE_READ");
  const canManage = can("PPE_ZONE_MANAGE");
  const isSiteActive = !siteStatus || siteStatus === "ACTIVE";
  const canWrite = canManage && isSiteActive;

  const { data: zones = [], isLoading } = useSiteZones(
    siteId,
    Boolean(siteId) && canRead,
  );
  const createZone = useCreateZone();
  const updateZone = useUpdateZone();
  const deleteZone = useDeleteZone();

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [isCodeManual, setIsCodeManual] = useState(false);
  const [status, setStatus] = useState<ZoneStatus>("ACTIVE");
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ZoneItem | null>(null);

  const existingZoneCodes = useMemo(
    () =>
      zones
        .filter((z) => z.id !== editingZoneId)
        .map((z) => z.code),
    [zones, editingZoneId],
  );

  const resetForm = () => {
    setName("");
    setCode("");
    setIsCodeManual(false);
    setStatus("ACTIVE");
    setEditingZoneId(null);
    setIsAdding(false);
  };

  const handleRandomizeCode = () => {
    const nextCode = generateUniqueZoneCode(
      name,
      [...existingZoneCodes, code],
      true,
    );
    setCode(nextCode);
    setIsCodeManual(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const sanitizedManual = sanitizeManualCode(code, "standard");
    const formattedCode =
      sanitizedManual.length >= 2 &&
      !isCodeTaken(sanitizedManual, existingZoneCodes)
        ? sanitizedManual
        : generateUniqueZoneCode(name, existingZoneCodes, false);

    try {
      if (editingZoneId) {
        await updateZone.mutateAsync({
          siteId,
          zoneId: editingZoneId,
          payload: {
            name: name.trim(),
            code: formattedCode,
            status,
          },
        });
      } else {
        await createZone.mutateAsync({
          siteId,
          payload: {
            name: name.trim(),
            code: formattedCode,
            status,
          },
        });
      }

      resetForm();
    } catch {
      // Handled by mutation toast; keep inline form open so user can adjust inputs.
    }
  };

  const handleStartEdit = (zone: ZoneItem) => {
    setEditingZoneId(zone.id);
    setName(zone.name);
    setCode(zone.code);
    setIsCodeManual(true);
    setStatus((zone.status as ZoneStatus) || "ACTIVE");
    setIsAdding(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteZone.isPending) return;
    try {
      await deleteZone.mutateAsync({
        siteId,
        zoneId: deleteTarget.id,
        name: deleteTarget.name,
      });
      setDeleteTarget(null);
    } catch {
      // Handled by toast; if zone contains restricted areas, user can force-delete in Spatial Zones tab
    }
  };

  const isSaving = createZone.isPending || updateZone.isPending;

  return (
    <div className="space-y-4">
      {canManage && !isSiteActive && (
        <div className="rounded-xl border border-amber-300/70 bg-amber-100/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-300">
          {isVietnamese
            ? "Công trường hiện không ở trạng thái hoạt động, nên không thể thêm hoặc chỉnh sửa phân khu."
            : "This site is not active, so zones cannot be added or modified."}
        </div>
      )}

      {/* Add/Edit Zone Trigger / Form */}
      {canWrite && !isAdding && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setEditingZoneId(null);
            setName("");
            setCode(generateUniqueZoneCode("", existingZoneCodes, true));
            setIsCodeManual(false);
            setIsAdding(true);
          }}
          className="flex items-center gap-1.5 text-xs w-full justify-center"
        >
          <Plus className="h-4 w-4" />
          <span>{t("sites.zones.addZone")}</span>
        </Button>
      )}

      {canWrite && isAdding && (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-3.5"
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              id="drawer-zone-name"
              name="zoneName"
              aria-label={t("sites.zones.namePlaceholder")}
              type="text"
              value={name}
              onChange={(e) => {
                const nextName = e.target.value;
                setName(nextName);
                if (!editingZoneId && !isCodeManual) {
                  setCode(
                    generateUniqueZoneCode(
                      nextName,
                      existingZoneCodes,
                      !nextName.trim(),
                    ),
                  );
                }
              }}
              placeholder={t("sites.zones.namePlaceholder")}
              className="rounded-lg border border-border/50 bg-background/80 px-3 py-1.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none"
              required
            />
            <div className="relative flex items-center">
              <input
                id="drawer-zone-code"
                name="zoneCode"
                aria-label={t("sites.zones.codePlaceholder")}
                type="text"
                value={code}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setCode(val);
                  setIsCodeManual(Boolean(val.trim()));
                }}
                placeholder={t("sites.zones.codePlaceholder")}
                className="w-full rounded-lg border border-border/50 bg-background/80 pl-3 pr-8 py-1.5 font-mono text-xs uppercase shadow-nm-inset focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={handleRandomizeCode}
                title={
                  isVietnamese
                    ? "Tạo mã phân khu tự động không trùng"
                    : "Generate unique zone code"
                }
                aria-label={
                  isVietnamese
                    ? "Tạo mã phân khu tự động không trùng"
                    : "Generate unique zone code"
                }
                className="absolute right-1.5 rounded-md p-1 text-primary hover:bg-primary/15 transition"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
            <select
              id="drawer-zone-status"
              name="zoneStatus"
              aria-label={t("sites.form.status")}
              value={status}
              onChange={(e) => setStatus(e.target.value as ZoneStatus)}
              className="rounded-lg border border-border/50 bg-background/80 px-3 py-1.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none"
            >
              <option value="ACTIVE">{isVietnamese ? "Hoạt động" : "Active"}</option>
              <option value="INACTIVE">{isVietnamese ? "Tạm dừng" : "Inactive"}</option>
              <option value="MAINTENANCE">{isVietnamese ? "Bảo trì" : "Maintenance"}</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetForm}
              disabled={isSaving}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSaving}
              className="flex items-center gap-1.5"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>
                {editingZoneId
                  ? isVietnamese
                    ? "Cập nhật"
                    : "Update"
                  : t("sites.zones.create")}
              </span>
            </Button>
          </div>
        </form>
      )}

      {/* Zones List */}
      <div className="space-y-2">
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-surface-elevated/40" />
            ))}
          </div>
        ) : zones.length === 0 ? (
          <div className="rounded-xl border border-border/30 bg-surface/30 p-8 text-center text-xs text-muted-foreground">
            {t("sites.zones.empty")}
          </div>
        ) : (
          zones.map((zone) => (
            <div
              key={zone.id}
              className="flex items-center justify-between rounded-xl border border-border/30 bg-surface/60 p-3 shadow-nm-inset transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Layers className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground truncate">{zone.name}</p>
                  <span className="font-mono text-[10px] text-primary">{zone.code}</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <ZoneStatusBadge status={zone.status} />

                {canWrite && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleStartEdit(zone)}
                      title={isVietnamese ? "Sửa phân khu" : "Edit zone"}
                      aria-label={isVietnamese ? `Sửa ${zone.name}` : `Edit ${zone.name}`}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-elevated hover:text-primary transition"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(zone)}
                      disabled={deleteZone.isPending}
                      title={isVietnamese ? "Xóa phân khu" : "Delete zone"}
                      aria-label={isVietnamese ? `Xóa ${zone.name}` : `Delete ${zone.name}`}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-elevated hover:text-danger transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Delete Zone Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next && !deleteZone.isPending) setDeleteTarget(null);
        }}
        title={isVietnamese ? "Xác nhận xóa phân khu" : "Confirm Delete Zone"}
        description={
          isVietnamese
            ? "Thao tác này không thể hoàn tác nếu xác nhận."
            : "This action cannot be undone once confirmed."
        }
        icon={<AlertTriangle className="h-5 w-5 text-danger" />}
        preventClose={deleteZone.isPending}
        size="sm"
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeleteTarget(null)}
              disabled={deleteZone.isPending}
              className="w-full sm:w-auto"
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => void confirmDelete()}
              disabled={deleteZone.isPending}
              className="flex w-full items-center justify-center gap-2 sm:w-auto"
            >
              {deleteZone.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              <span>{isVietnamese ? "Xóa phân khu" : "Delete zone"}</span>
            </Button>
          </div>
        }
      >
        {deleteTarget && (
          <div className="rounded-xl border border-danger/25 bg-danger/10 p-3 text-center">
            <p className="font-mono text-xs font-bold text-danger">{deleteTarget.code}</p>
            <p className="mt-1 text-xs font-semibold text-foreground">{deleteTarget.name}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
