"use client";

import { memo, useState } from "react";
import { ChevronLeft, ChevronRight, History, ShieldCheck } from "lucide-react";
import { NM } from "@/components/features/ai-test/nm-styles";
import { RefreshIconButton } from "@/components/ui/refresh-action";
import { useCameraAuditLogs } from "@/hooks/cameras";
import { useCan } from "@/hooks/use-can";
import { useLocale } from "@/providers/locale-provider";
import type { CameraAuditLogItem } from "@/types";

export interface CameraAuditTrailCardProps {
  cameraId: string;
  isTabActive?: boolean;
}

const AUDIT_PAGE_SIZE = 10;

function formatAuditActionLabel(action: string, isVietnamese: boolean): string {
  const normalized = action.trim().toUpperCase();
  const labels: Record<string, { vi: string; en: string }> = {
    CAMERA_CREATED: { vi: "Tạo camera", en: "Camera created" },
    CAMERA_UPDATED: { vi: "Cập nhật camera", en: "Camera updated" },
    CAMERA_DELETED: { vi: "Xóa camera", en: "Camera deleted" },
    CAMERA_CONFIG_UPDATED: { vi: "Cập nhật cấu hình AI", en: "AI config updated" },
    CAMERA_STREAM_CREATED: { vi: "Thêm luồng stream", en: "Stream added" },
    CAMERA_STREAM_UPDATED: { vi: "Cập nhật luồng stream", en: "Stream updated" },
    CAMERA_PINGED: { vi: "Kiểm tra kết nối Ping", en: "Ping checked" },
    CAMERA_STATUS_UPDATED: { vi: "Đổi trạng thái", en: "Status changed" },
  };
  const found = labels[normalized];
  if (found) return isVietnamese ? found.vi : found.en;
  return action;
}

function summarizeDetails(log: CameraAuditLogItem, isVietnamese: boolean): string | null {
  if (!log.details || typeof log.details !== "object") return null;
  const keys = Object.keys(log.details);
  if (keys.length === 0) return null;
  const preview = keys
    .slice(0, 3)
    .map((key) => {
      const val = log.details?.[key];
      if (val == null) return null;
      if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
        return `${key}: ${String(val)}`;
      }
      return key;
    })
    .filter(Boolean)
    .join(" · ");
  if (preview) return preview;
  return isVietnamese ? `${keys.length} trường thay đổi` : `${keys.length} fields updated`;
}

export const CameraAuditTrailCard = memo(function CameraAuditTrailCard({
  cameraId,
  isTabActive = true,
}: CameraAuditTrailCardProps) {
  const { locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const can = useCan();
  const canReadCamera = can("PPE_CAMERA_READ");
  const [page, setPage] = useState(1);

  const {
    data,
    isLoading,
    isFetching,
    refetch,
  } = useCameraAuditLogs(
    cameraId,
    Boolean(cameraId) && canReadCamera && isTabActive,
    { page, limit: AUDIT_PAGE_SIZE },
  );

  const logs = data?.items ?? [];
  const meta = data?.meta;
  const totalPages = Math.max(1, meta?.totalPages ?? 1);
  const totalItems = meta?.total ?? logs.length;

  return (
    <section
      aria-label={
        isVietnamese ? "Nhật ký kiểm toán camera" : "Camera Audit Trail"
      }
      className={`relative space-y-4 overflow-hidden rounded-[24px] p-4 sm:rounded-[28px] sm:p-6 ${NM.chassis}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-foreground/[0.06] pb-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl text-primary ${NM.recessed}`}
          >
            <History className="size-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-foreground">
              {isVietnamese ? "Nhật ký thao tác & Kiểm toán" : "Audit Trail & Change History"}
            </h3>
            <p className="text-[11px] text-muted-foreground">
              {isVietnamese
                ? `Lịch sử thay đổi cấu hình, trạng thái và thiết bị (${totalItems} bản ghi)`
                : `Configuration, status, and device operation history (${totalItems} records)`}
            </p>
          </div>
        </div>

        <RefreshIconButton
          onRefresh={() => refetch()}
          isRefreshing={isFetching}
          title={isVietnamese ? "Làm mới nhật ký kiểm toán" : "Refresh audit trail"}
          ariaLabel={isVietnamese ? "Làm mới nhật ký kiểm toán" : "Refresh audit trail"}
          className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-muted-foreground hover:text-primary disabled:opacity-50 ${NM.tactileBtn}`}
          iconClassName="size-3.5"
        />
      </div>

      <div className={`divide-y divide-foreground/[0.06] rounded-2xl p-2.5 text-xs ${NM.recessed}`}>
        {isLoading ? (
          <p className="p-4 text-center text-muted-foreground">
            {isVietnamese ? "Đang tải nhật ký kiểm toán..." : "Loading audit history..."}
          </p>
        ) : logs.length === 0 ? (
          <div className="flex items-center justify-center gap-2 p-4 text-muted-foreground">
            <ShieldCheck className="size-4 text-primary" />
            <span>
              {isVietnamese
                ? "Chưa ghi nhận thay đổi nào cho camera này."
                : "No audit events recorded for this camera yet."}
            </span>
          </div>
        ) : (
          logs.map((log) => {
            const detailSummary = summarizeDetails(log, isVietnamese);
            return (
              <div
                key={log.id}
                className="flex flex-col justify-between gap-2 px-2.5 py-2.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                      {formatAuditActionLabel(log.action, isVietnamese)}
                    </span>
                    {log.actorId && (
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {log.actorId.slice(0, 8)}
                      </span>
                    )}
                    {log.ipAddress && (
                      <span className="font-mono text-[10px] text-muted-foreground">
                        IP: {log.ipAddress}
                      </span>
                    )}
                  </div>
                  {detailSummary && (
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      {detailSummary}
                    </p>
                  )}
                </div>

                <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                  {new Date(log.createdAt).toLocaleString(locale)}
                </span>
              </div>
            );
          })
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-2 pt-1 text-xs">
          <span className="text-[11px] font-medium text-muted-foreground">
            {isVietnamese
              ? `Trang ${page} / ${totalPages}`
              : `Page ${page} of ${totalPages}`}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1 || isFetching}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label={isVietnamese ? "Trang trước" : "Previous page"}
              className={`inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-foreground disabled:opacity-45 ${NM.tactileBtn}`}
            >
              <ChevronLeft className="size-3.5" />
              <span>{isVietnamese ? "Trước" : "Prev"}</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages || isFetching}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label={isVietnamese ? "Trang sau" : "Next page"}
              className={`inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-foreground disabled:opacity-45 ${NM.tactileBtn}`}
            >
              <span>{isVietnamese ? "Sau" : "Next"}</span>
              <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
});
