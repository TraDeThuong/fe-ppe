"use client";

import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Database, Download, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useCan } from "@/hooks/use-can";
import { incidentKeys } from "@/hooks/incidents/incident.query-keys";
import { escapeEvidenceCsvCell } from "@/lib/evidence-utils";
import { toast } from "@/lib/toast";
import { useLocale } from "@/providers/locale-provider";
import { FEEDBACK_EXPORT_MAX_SAMPLES, incidentService } from "@/services/incident.service";
import type {
  ExportYoloDatasetResponse,
  FeedbackDatasetItem,
  FeedbackDatasetLabel,
  ViolationType,
} from "@/types";

const CSV_HEADERS = [
  "incidentId",
  "label",
  "status",
  "violationType",
  "confidence",
  "trackId",
  "siteId",
  "cameraId",
  "detectedAt",
  "reviewedBy",
  "reviewedAt",
  "reviewReason",
  "snapshotStorageKey",
  "aiDetections",
] as const;

/**
 * Chuyển đổi mảng FeedbackDatasetItem sang chuỗi CSV chuẩn RFC-4180 (kèm UTF-8 BOM cho Excel).
 */
export function serializeFeedbackDatasetToCsv(
  items: readonly FeedbackDatasetItem[],
): string {
  const headerLine = CSV_HEADERS.join(",");
  const rows = items.map((item) =>
    [
      item.incidentId,
      item.label,
      item.status,
      item.violationType,
      item.confidence ?? "",
      item.trackId ?? "",
      item.siteId,
      item.cameraId,
      item.detectedAt,
      item.reviewedBy ?? "",
      item.reviewedAt ?? "",
      item.reviewReason ?? "",
      item.snapshotStorageKey ?? "",
      item.aiDetections == null ? "" : JSON.stringify(item.aiDetections),
    ]
      .map(escapeEvidenceCsvCell)
      .join(","),
  );
  return `\uFEFF${[headerLine, ...rows].join("\r\n")}`;
}

export function serializeFeedbackDatasetToJson(
  items: readonly FeedbackDatasetItem[],
  total?: number,
): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      count: items.length,
      totalMatched: total ?? items.length,
      items,
    },
    null,
    2,
  );
}

export interface ExportFeedbackDatasetModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  siteId?: string;
  cameraId?: string;
  cameraIds?: string[];
  violationType?: ViolationType | string;
  fromDate?: string;
  toDate?: string;
}

export function ExportFeedbackDatasetModal({
  open,
  onOpenChange,
  siteId,
  cameraId,
  cameraIds,
  violationType,
  fromDate,
  toDate,
}: ExportFeedbackDatasetModalProps) {
  const { t, locale } = useLocale();
  const can = useCan();
  const canExportYolo = can("PPE_MODEL_MANAGE");
  const isVietnamese = locale === "vi-VN";

  const [labelFilter, setLabelFilter] = useState<"" | FeedbackDatasetLabel>("");
  const [format, setFormat] = useState<"csv" | "json" | "yolo">("csv");
  const [emptyFalseAlarmLabels, setEmptyFalseAlarmLabels] = useState(false);
  const [includeSnapshotFallback, setIncludeSnapshotFallback] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [partialExport, setPartialExport] = useState<{ count: number; total: number } | null>(null);
  const [yoloResult, setYoloResult] = useState<ExportYoloDatasetResponse | null>(null);

  const effectiveFormat: "csv" | "json" | "yolo" =
    format === "yolo" && !canExportYolo ? "csv" : format;

  const handleOpenChange = useCallback((nextOpen: boolean) => {
    if (!nextOpen) {
      setPartialExport(null);
      setYoloResult(null);
    }
    onOpenChange(nextOpen);
  }, [onOpenChange]);

  // Dùng chung một bộ lọc cho bước đếm trước và lúc xuất, để con số cảnh báo khớp tệp tải về.
  const exportScope = {
    siteId: siteId || undefined,
    cameraId: cameraId || undefined,
    cameraIds,
    violationType: violationType || undefined,
    label: labelFilter || undefined,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
  };

  // Đếm trước (limit=1) để cảnh báo TRƯỚC khi tải. Đếm lỗi thì im lặng, vẫn xuất bình thường.
  const matchedCountQuery = useQuery({
    queryKey: incidentKeys.feedbackDatasetCount(exportScope),
    queryFn: async ({ signal }) => {
      const { meta } = await incidentService.getFeedbackDataset(
        { ...exportScope, page: 1, limit: 1 },
        { signal, suppressToast: true },
      );
      return {
        total: meta?.total ?? 0,
        rawFrameCount: meta?.rawFrameCount ?? 0,
        missingRawFrameCount: meta?.missingRawFrameCount ?? 0,
      };
    },
    enabled: open,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    meta: { suppressErrorToast: true },
  });
  const matchedTotal = matchedCountQuery.data?.total ?? 0;
  const rawFrameCount = matchedCountQuery.data?.rawFrameCount ?? 0;
  const missingRawFrameCount = matchedCountQuery.data?.missingRawFrameCount ?? 0;

  let warningMessage = "";
  if (effectiveFormat !== "yolo") {
    if (partialExport) {
      const count = partialExport.count.toLocaleString(locale);
      const total = partialExport.total.toLocaleString(locale);
      warningMessage = isVietnamese
        ? `Đã xuất ${count} trên ${total} mẫu khớp bộ lọc.`
        : `Exported ${count} of ${total} matching samples.`;
    } else if (matchedTotal > FEEDBACK_EXPORT_MAX_SAMPLES) {
      const total = matchedTotal.toLocaleString(locale);
      const limit = FEEDBACK_EXPORT_MAX_SAMPLES.toLocaleString(locale);
      warningMessage = isVietnamese
        ? `Bộ lọc hiện khớp ${total} mẫu. Tệp chỉ gồm ${limit} mẫu mới nhất.`
        : `The current filters match ${total} samples. The file will only include the newest ${limit}.`;
    }
  } else if (matchedTotal > 500) {
    warningMessage = isVietnamese
      ? `Bộ lọc hiện khớp ${matchedTotal.toLocaleString(locale)} mẫu. Gói YOLO ZIP chỉ đóng gói tối đa 500 mẫu mới nhất.`
      : `Current filters match ${matchedTotal.toLocaleString(locale)} samples. YOLO ZIP exports up to 500 newest samples.`;
  }

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setPartialExport(null);
    setYoloResult(null);
    setExporting(true);
    try {
      if (effectiveFormat === "yolo") {
        const result = await incidentService.exportYoloDataset({
          siteId: exportScope.siteId,
          cameraId: exportScope.cameraId,
          cameraIds: exportScope.cameraIds,
          violationType: exportScope.violationType,
          label: exportScope.label,
          fromDate: exportScope.fromDate,
          toDate: exportScope.toDate,
          maxSamples: 500,
          emptyFalseAlarmLabels,
          includeSnapshotFallback,
        });
        setYoloResult(result);

        if (result.includedCount === 0 || !result.downloadUrl) {
          toast.info(
            isVietnamese
              ? `Không có mẫu ảnh gốc hợp lệ để đóng gói (bỏ qua ${result.skippedMissingRawCount} mẫu cũ thiếu raw_frame).`
              : `No eligible clean raw_frame samples found (skipped ${result.skippedMissingRawCount} legacy samples missing raw_frame).`,
          );
          return;
        }

        const anchor = document.createElement("a");
        anchor.href = result.downloadUrl;
        anchor.download = result.fileName || "ppe_yolo_dataset.zip";
        anchor.rel = "noopener noreferrer";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();

        toast.success(
          isVietnamese
            ? `Đã đóng gói ${result.includedCount} mẫu YOLO ZIP (lưu tại ${result.bucket}).`
            : `Packaged ${result.includedCount} YOLO ZIP samples (archived in ${result.bucket}).`,
        );
        return;
      }

      const { items, total } = await incidentService.exportFeedbackDatasetAll(exportScope);
      const count = items.length;

      if (count === 0) {
        if (total > count) {
          setPartialExport({ count, total });
        } else {
          toast.info(
            isVietnamese
              ? "Chưa có bản ghi phản hồi True Violation / False Alarm nào khớp bộ lọc hiện tại."
              : "No reviewed feedback records matched the current filters.",
          );
        }
        return;
      }

      const content =
        effectiveFormat === "csv"
          ? serializeFeedbackDatasetToCsv(items)
          : serializeFeedbackDatasetToJson(items, total);
      const mimeType =
        effectiveFormat === "csv"
          ? "text/csv;charset=utf-8;"
          : "application/json;charset=utf-8;";
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const dateStamp = new Date().toISOString().slice(0, 10);
      const suffix = labelFilter ? `_${labelFilter.toLowerCase()}` : "";
      anchor.href = url;
      anchor.download = `ppe_ai_feedback_dataset${suffix}_${dateStamp}.${effectiveFormat}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      if (total > count) {
        setPartialExport({ count, total });
        return;
      }

      toast.success(isVietnamese
        ? `Đã xuất ${count} mẫu phản hồi AI (${effectiveFormat.toUpperCase()}).`
        : `Exported ${count} AI feedback samples (${effectiveFormat.toUpperCase()}).`);
      handleOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isVietnamese
            ? "Không thể xuất tập dữ liệu phản hồi AI."
            : "Failed to export AI feedback dataset.",
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      preventClose={exporting}
      title={
        isVietnamese
          ? "Xuất Dữ Liệu Phản Hồi Cải Tiến Mô Hình AI"
          : "Export AI Model Feedback Dataset"
      }
      description={
        isVietnamese
          ? "Trích xuất tập dữ liệu đã qua Human Review (True Violation / False Alarm) theo Mục 1 & Ví dụ 6 Đề tài D08 phục vụ đánh giá và huấn luyện lại YOLO."
          : "Export human-reviewed True Violation / False Alarm records for YOLO evaluation and retraining."
      }
    >
      <form onSubmit={handleExport} className="space-y-4 pt-2">
        <div className="space-y-1.5">
          <label
            htmlFor="feedback-label-select"
            className="block text-xs font-bold text-foreground"
          >
            {isVietnamese ? "Nhãn thẩm định (Label)" : "Review Label"}
          </label>
          <select
            id="feedback-label-select"
            value={labelFilter}
            onChange={(e) => {
              setLabelFilter(e.target.value as "" | FeedbackDatasetLabel);
              setPartialExport(null);
              setYoloResult(null);
            }}
            disabled={exporting}
            className="w-full rounded-xl border border-border/50 bg-background px-3 py-2 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
          >
            <option value="">
              {isVietnamese
                ? "Tất cả (True Violation + False Alarm)"
                : "All Reviewed (True Violation + False Alarm)"}
            </option>
            <option value="TRUE_VIOLATION">
              {isVietnamese
                ? "Chỉ True Violation (Xác nhận vi phạm thật)"
                : "True Violation Only (CONFIRMED / RESOLVED)"}
            </option>
            <option value="FALSE_ALARM">
              {isVietnamese
                ? "Chỉ False Alarm (Cảnh báo giả đã bác bỏ)"
                : "False Alarm Only (DISMISSED)"}
            </option>
          </select>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-bold text-foreground">
            {isVietnamese ? "Định dạng tệp tải về" : "Export File Format"}
          </span>
          <div className={`grid gap-2.5 ${canExportYolo ? "grid-cols-3" : "grid-cols-2"}`}>
            {(["csv", "json"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setFormat(opt);
                  setYoloResult(null);
                }}
                disabled={exporting}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  effectiveFormat === opt
                    ? "border-primary bg-primary/10 text-primary shadow-xs"
                    : "border-border/50 bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                <Database className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {opt === "csv" ? "CSV (Excel / Pandas)" : "JSON (AI Detections)"}
                </span>
              </button>
            ))}
            {canExportYolo && (
              <button
                type="button"
                onClick={() => {
                  setFormat("yolo");
                  setPartialExport(null);
                }}
                disabled={exporting}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                  effectiveFormat === "yolo"
                    ? "border-primary bg-primary/10 text-primary shadow-xs"
                    : "border-border/50 bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                <Package className="h-3.5 w-3.5 shrink-0" />
                <span>YOLO ZIP</span>
              </button>
            )}
          </div>
        </div>

        {effectiveFormat === "yolo" && (
          <div className="space-y-2.5 rounded-xl border border-primary/25 bg-primary/5 p-3 text-[11px]">
            <div className="flex items-center justify-between gap-2 font-semibold text-foreground">
              <span>
                {isVietnamese
                  ? "Ảnh gốc sạch sẵn sàng huấn luyện"
                  : "Clean raw_frame images ready"}
              </span>
              <span className="tabular-nums text-primary">
                {matchedCountQuery.isLoading
                  ? "..."
                  : `${rawFrameCount.toLocaleString(locale)} / ${matchedTotal.toLocaleString(locale)}`}
              </span>
            </div>
            {missingRawFrameCount > 0 && !includeSnapshotFallback && (
              <p className="text-warning">
                {isVietnamese
                  ? `${missingRawFrameCount.toLocaleString(locale)} sự cố cũ chưa có ảnh gốc raw_frame sẽ tự động được bỏ qua.`
                  : `${missingRawFrameCount.toLocaleString(locale)} legacy incidents missing raw_frame will be skipped.`}
              </p>
            )}

            <label className="flex items-start gap-2 text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={emptyFalseAlarmLabels}
                onChange={(e) => setEmptyFalseAlarmLabels(e.target.checked)}
                disabled={exporting}
                className="mt-0.5 rounded border-border"
              />
              <span>
                {isVietnamese
                  ? "Xuất nhãn .txt rỗng cho False Alarm (nền không có người)"
                  : "Export empty .txt labels for False Alarm (background hard negatives)"}
              </span>
            </label>

            <label className="flex items-start gap-2 text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={includeSnapshotFallback}
                onChange={(e) => setIncludeSnapshotFallback(e.target.checked)}
                disabled={exporting}
                className="mt-0.5 rounded border-border"
              />
              <span>
                {isVietnamese
                  ? "Cho phép fallback sang ảnh SNAPSHOT đã vẽ khung đỏ (chỉ tham khảo, không khuyến nghị huấn luyện)"
                  : "Allow fallback to annotated SNAPSHOT images (reference only, not recommended for training)"}
              </span>
            </label>
          </div>
        )}

        {yoloResult && yoloResult.includedCount > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] text-foreground">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="space-y-0.5">
              <p className="font-semibold">
                {isVietnamese
                  ? `Đã đóng gói ${yoloResult.includedCount} mẫu (${yoloResult.falseAlarmCount} cảnh báo giả, ${yoloResult.trueViolationCount} vi phạm thật).`
                  : `Packaged ${yoloResult.includedCount} samples (${yoloResult.falseAlarmCount} false alarms, ${yoloResult.trueViolationCount} true violations).`}
              </p>
              <p className="text-muted-foreground">
                {isVietnamese
                  ? `Bỏ qua: ${yoloResult.skippedMissingRawCount} thiếu ảnh gốc. Lưu trữ: ${yoloResult.bucket}/${yoloResult.storageKey}`
                  : `Skipped: ${yoloResult.skippedMissingRawCount} missing raw_frame. Archived: ${yoloResult.bucket}/${yoloResult.storageKey}`}
              </p>
            </div>
          </div>
        )}

        <p className="rounded-xl border border-border/40 bg-muted/30 p-2.5 text-[11px] text-muted-foreground">
          {isVietnamese
            ? "Tự động kế thừa bộ lọc phạm vi đang chọn trên trang (Công trường, Phân khu/Camera, Loại vi phạm, Khoảng thời gian)."
            : "Automatically inherits active page filters (Site, Zone/Camera, Violation Type, Time Range)."}
        </p>

        <p
          role="status"
          className={warningMessage
            ? "flex items-start gap-2 rounded-xl border border-warning/35 bg-warning/6 p-2.5 text-[11px] font-semibold text-foreground"
            : "sr-only"}
        >
          {warningMessage && (
            <>
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
              <span>
                {warningMessage}{" "}
                {isVietnamese
                  ? "Hãy thu hẹp bộ lọc thời gian ở đầu trang."
                  : "Narrow the time filter at the top of the page."}
              </span>
            </>
          )}
        </p>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <Button
            type="button"
            variant="ghost"
            onClick={() => handleOpenChange(false)}
            disabled={exporting}
          >
            {t(partialExport ? "common.close" : "common.cancel")}
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={exporting}
            className="gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              {exporting
                ? isVietnamese
                  ? effectiveFormat === "yolo"
                    ? "Đang đóng gói ZIP..."
                    : "Đang trích xuất..."
                  : effectiveFormat === "yolo"
                    ? "Packaging ZIP..."
                    : "Exporting..."
                : isVietnamese
                  ? effectiveFormat === "yolo"
                    ? "Đóng gói YOLO ZIP"
                    : `Tải xuống ${effectiveFormat.toUpperCase()}`
                  : effectiveFormat === "yolo"
                    ? "Export YOLO ZIP"
                    : `Download ${effectiveFormat.toUpperCase()}`}
            </span>
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
