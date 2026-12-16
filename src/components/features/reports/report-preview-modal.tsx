"use client";

import { useEffect, useState } from "react";
import {
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Loader2,
  TableProperties,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { detectReportFormat } from "@/lib/report-analytics-data";
import { formatTemplateDisplayName } from "@/lib/report-archive";
import { toast } from "@/lib/toast";
import { useLocale } from "@/providers/locale-provider";
import { reportingService } from "@/services/reporting.service";
import type { ReportGenerationDto } from "@/types";

export interface ReportPreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  report: ReportGenerationDto | null;
  onDownload: (report: ReportGenerationDto) => Promise<void> | void;
}

function parseCsvPreviewRows(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .slice(0, 60)
    .map((line) =>
      line.split(",").map((cell) => cell.trim().replace(/^"(.*)"$/, "$1")),
    );
}

export function ReportPreviewModal({
  open,
  onOpenChange,
  report,
  onDownload,
}: ReportPreviewModalProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";

  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);

  const format = report ? detectReportFormat(report) : "PDF";
  const isPdf = format === "PDF";
  const isCsv = format === "CSV";
  const isJson = format === "JSON";
  const isExcel = format === "EXCEL";

  useEffect(() => {
    const controller = new AbortController();
    let createdUrl: string | null = null;

    setTextContent(null);
    setError(null);
    setPdfBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    if (!open || !report || isExcel) {
      setLoading(false);
      return () => controller.abort();
    }

    setLoading(true);
    reportingService
      .getReportContentBlob(report.id, { signal: controller.signal })
      .then(async (blob) => {
        if (controller.signal.aborted) return;
        if (isPdf) {
          createdUrl = URL.createObjectURL(blob);
          setPdfBlobUrl(createdUrl);
        } else {
          const text = await blob.text();
          if (!controller.signal.aborted) {
            setTextContent(text);
          }
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : isVietnamese
              ? "Không thể tải trước tài liệu. Vui lòng thử tải về trực tiếp."
              : "Unable to preview document. Please try downloading directly.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [open, report?.id, isPdf, isExcel, isVietnamese]);

  const handleOpenNewTab = () => {
    if (pdfBlobUrl) {
      window.open(pdfBlobUrl, "_blank", "noopener,noreferrer");
    }
  };

  const handleDownload = async () => {
    if (!report) return;
    setDownloading(true);
    try {
      await onDownload(report);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : isVietnamese
            ? "Không thể tải về báo cáo."
            : "Unable to download report.",
      );
    } finally {
      setDownloading(false);
    }
  };

  if (!report) return null;

  const csvRows = isCsv && textContent ? parseCsvPreviewRows(textContent) : [];
  const formattedJson = (() => {
    if (!isJson || !textContent) return textContent;
    try {
      return JSON.stringify(JSON.parse(textContent), null, 2);
    } catch {
      return textContent;
    }
  })();

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={t("reports.preview.modalTitle")}
      description={
        report.template
          ? `${formatTemplateDisplayName(report.template, locale)} • ${report.fileName || `report_${report.id.slice(0, 8)}`}`
          : report.fileName || `report_${report.id.slice(0, 8)}`
      }
      icon={
        isExcel || isCsv ? (
          <FileSpreadsheet className="size-5" />
        ) : isJson ? (
          <FileCode2 className="size-5" />
        ) : (
          <FileText className="size-5" />
        )
      }
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {isPdf && pdfBlobUrl && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleOpenNewTab}
              className="gap-1.5 text-xs"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{t("reports.preview.openNewTab")}</span>
            </Button>
          )}

          <Button
            variant="primary"
            size="sm"
            disabled={downloading}
            onClick={() => void handleDownload()}
            className="gap-1.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            {downloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>{t("reports.preview.downloadFile")}</span>
          </Button>
        </div>
      }
    >
      <div className="relative min-h-[420px] w-full overflow-hidden rounded-xl bg-background/50 p-1">
        {/* State: Loading */}
        {loading && (
          <div className="flex h-[500px] w-full flex-col items-center justify-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-xs font-medium text-muted-foreground">
              {isVietnamese
                ? "Đang nạp dữ liệu tài liệu báo cáo..."
                : "Loading report document preview..."}
            </p>
          </div>
        )}

        {/* State: Error */}
        {!loading && error && (
          <div className="flex h-[400px] w-full flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-sm font-semibold text-danger">{error}</p>
            <Button
              variant="outline"
              size="sm"
              disabled={downloading}
              onClick={() => void handleDownload()}
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              {t("reports.preview.downloadFile")}
            </Button>
          </div>
        )}

        {/* State: PDF Success Preview */}
        {!loading && !error && isPdf && pdfBlobUrl && (
          <iframe
            src={pdfBlobUrl}
            title={report.fileName || "Report Document"}
            className="h-[72vh] w-full rounded-xl border border-border/40 shadow-inner bg-white"
          />
        )}

        {/* State: CSV Table Preview */}
        {!loading && !error && isCsv && csvRows.length > 0 && (
          <div className="max-h-[68vh] overflow-auto rounded-xl border border-border/40 bg-background p-2">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border/40 bg-surface">
                  {csvRows[0].map((header, idx) => (
                    <th key={idx} className="px-3 py-2 font-extrabold text-foreground">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {csvRows.slice(1).map((row, rowIdx) => (
                  <tr key={rowIdx} className="border-b border-border/20">
                    {row.map((cell, cellIdx) => (
                      <td key={cellIdx} className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* State: JSON Preview */}
        {!loading && !error && isJson && formattedJson && (
          <pre className="max-h-[68vh] overflow-auto rounded-xl border border-border/40 bg-background p-4 font-mono text-xs text-foreground">
            {formattedJson}
          </pre>
        )}

        {/* State: Excel Preview Card (single footer download button) */}
        {!loading && !error && isExcel && (
          <div className="flex flex-col items-center justify-center p-6 sm:p-10 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-[inset_2px_2px_5px_rgba(0,0,0,0.08)]">
              <FileSpreadsheet className="h-8 w-8" />
            </div>

            <h4 className="mt-4 text-base font-bold text-foreground">
              {report.fileName || "safety_compliance_report.xlsx"}
            </h4>

            <p className="mt-2 max-w-lg text-xs leading-relaxed text-muted-foreground">
              {t("reports.preview.excelNotice")}
            </p>

            <div className="mt-6 w-full max-w-md rounded-2xl border border-border/40 bg-surface p-4 text-left shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                <TableProperties className="h-4 w-4 text-primary" />
                <span>{t("reports.preview.excelSheets")}</span>
              </div>
              <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                  <span>{t("reports.preview.sheet1")}</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                  <span>{t("reports.preview.sheet2")}</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                  <span>{t("reports.preview.sheet3")}</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                  <span>{t("reports.preview.sheet4")}</span>
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
