"use client";

import { useState } from "react";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Checkbox, Input } from "@/components/ui/form";
import { useLocale } from "@/providers/locale-provider";
import type { SiteItem } from "@/types";

export interface DeleteSiteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  site: SiteItem | null;
  /**
   * force=false (mặc định): BE áp dụng SEC-20 — lưu trữ (ARCHIVED) nếu công trường
   * không còn phân khu/vùng hạn chế, ngược lại từ chối 400.
   * force=true: xóa vĩnh viễn kèm toàn bộ phân khu, vùng hạn chế, cấu hình an toàn.
   */
  onConfirm: (id: string, name?: string, force?: boolean) => Promise<void>;
  loading?: boolean;
}

export function DeleteSiteDialog({
  open,
  onOpenChange,
  site,
  onConfirm,
  loading = false,
}: DeleteSiteDialogProps) {
  const { t, locale } = useLocale();
  const isVi = locale !== "en-US";
  const [force, setForce] = useState(false);
  const [typedCode, setTypedCode] = useState("");

  const zoneCount =
    site?._count?.zones ?? site?.zoneCount ?? site?.zones?.length ?? 0;
  const restrictedCount =
    site?._count?.restrictedAreas ??
    site?.restrictedAreaCount ??
    site?.restrictedAreas?.length ??
    0;
  const hasChildren = zoneCount > 0 || restrictedCount > 0;

  const siteCode = site?.code?.trim() ?? "";
  const codeMatches =
    siteCode.length > 0 && typedCode.trim().toUpperCase() === siteCode.toUpperCase();
  const confirmDisabled = loading || !site || (force && !codeMatches);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setForce(false);
      setTypedCode("");
    }
    onOpenChange(next);
  };

  const handleConfirm = async () => {
    if (!site || confirmDisabled) return;
    try {
      await onConfirm(site.id, site.name, force);
      handleOpenChange(false);
    } catch {
      // Mutation toast handles API errors; keep dialog open so the admin can retry or inspect code.
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      title={t("sites.modals.deleteTitle")}
      description={t("sites.modals.deletePrompt")}
      icon={<AlertTriangle className="h-5 w-5 text-danger" />}
      preventClose={loading}
      size="sm"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
          <Button
            type="button"
            variant="ghost"
            onClick={() => handleOpenChange(false)}
            disabled={loading}
            className="w-full sm:w-auto"
          >
            {t("common.cancel")}
          </Button>

          <Button
            type="button"
            variant="danger"
            onClick={handleConfirm}
            disabled={confirmDisabled}
            className="w-full sm:w-auto flex items-center justify-center gap-2"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            <span>
              {force
                ? isVi
                  ? "Xóa vĩnh viễn"
                  : "Delete permanently"
                : t("sites.modals.confirmDelete")}
            </span>
          </Button>
        </div>
      }
    >
      <div className="rounded-xl border border-danger/25 bg-danger/10 p-3 text-center">
        <p className="font-mono text-sm font-bold text-danger break-all">
          {site?.code}
        </p>
        <p className="mt-1 text-xs font-semibold text-foreground break-words [overflow-wrap:anywhere]">
          {site?.name}
        </p>
        {site?.address && (
          <p className="mt-0.5 text-[11px] text-muted-foreground break-words [overflow-wrap:anywhere]">
            {site.address}
          </p>
        )}
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        {isVi
          ? hasChildren
            ? `Công trường còn ${zoneCount} phân khu và ${restrictedCount} vùng hạn chế. Xóa thông thường sẽ bị từ chối — hãy lưu trữ công trường, xóa các phân khu trước, hoặc chọn xóa vĩnh viễn bên dưới.`
            : "Xóa thông thường sẽ chuyển công trường sang trạng thái Lưu trữ để giữ lại dữ liệu đối soát sự cố."
          : hasChildren
            ? `This site still has ${zoneCount} zones and ${restrictedCount} restricted areas. A normal delete will be rejected — archive the site, delete its zones first, or choose permanent deletion below.`
            : "A normal delete moves the site to Archived to preserve incident forensics."}
      </p>

      <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl p-2 hover:bg-surface-elevated/40">
        <Checkbox
          checked={force}
          disabled={loading}
          onCheckedChange={(checked) => {
            setForce(checked);
            if (!checked) setTypedCode("");
          }}
        />
        <span className="text-xs font-semibold text-danger">
          {isVi
            ? "Xóa vĩnh viễn kèm toàn bộ phân khu, vùng hạn chế và cấu hình an toàn (không thể khôi phục)"
            : "Permanently delete with all zones, restricted areas and safety configs (cannot be undone)"}
        </span>
      </label>

      {force && (
        <div className="mt-2 space-y-1.5">
          <p className="text-xs text-muted-foreground">
            {isVi ? "Nhập mã công trường " : "Type the site code "}
            <span className="font-mono font-bold text-foreground">{siteCode}</span>
            {isVi ? " để xác nhận." : " to confirm."}
          </p>
          <Input
            size="sm"
            value={typedCode}
            onChange={(e) => setTypedCode(e.target.value)}
            placeholder={siteCode}
            autoComplete="off"
            disabled={loading}
            aria-label={isVi ? "Mã công trường xác nhận" : "Confirm site code"}
          />
        </div>
      )}
    </Modal>
  );
}
