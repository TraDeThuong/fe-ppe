"use client";

import { useEffect, useMemo, useState } from "react";
import { FileCode2, FileSpreadsheet, FileText, Loader2, Send } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/providers/locale-provider";
import { addCalendarDays, vietnamToday } from "@/lib/dashboard-data";
import type { GenerateReportDto, ReportTemplateDto, SiteItem } from "@/types";

export interface GenerateReportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templates: ReportTemplateDto[];
  sites: SiteItem[];
  selectedTemplate?: ReportTemplateDto | null;
  defaultSiteId?: string;
  defaultStartDate?: string;
  defaultEndDate?: string;
  onSubmit: (dto: GenerateReportDto) => Promise<void>;
  loading?: boolean;
  validatePeriod?: (start: string, end: string) => boolean;
}

const SYSTEM_TEMPLATE_LABELS: Record<string, { vi: string; en: string }> = {
  PPE_DAILY_SHIFT: {
    vi: "Báo cáo An toàn PPE theo Ca / Ngày",
    en: "Daily Shift PPE Safety Report",
  },
  HSE_WEEKLY_AUDIT: {
    vi: "Kiểm toán An toàn HSE Hàng tuần",
    en: "Weekly HSE Safety Audit",
  },
  COMPLIANCE_MONTHLY: {
    vi: "Tổng kết Tuân thủ PPE Hàng tháng",
    en: "Monthly PPE Compliance Summary",
  },
  VIOLATION_SUMMARY_REPORT: {
    vi: "Báo cáo Tổng hợp Vi phạm PPE",
    en: "PPE Violation Summary Report",
  },
};

function formatTemplateDisplayName(tpl: ReportTemplateDto, isVietnamese: boolean): string {
  const code = String(tpl.code || "").trim().toUpperCase();
  if (code && SYSTEM_TEMPLATE_LABELS[code]) {
    return isVietnamese ? SYSTEM_TEMPLATE_LABELS[code].vi : SYSTEM_TEMPLATE_LABELS[code].en;
  }
  return tpl.name;
}

function inferReportTypeFromCode(code?: string): string {
  if (!code) return "DAILY";
  const upper = code.toUpperCase();
  if (upper.includes("WEEKLY")) return "WEEKLY";
  if (upper.includes("MONTHLY")) return "MONTHLY";
  if (upper.includes("VIOLATION")) return "VIOLATION_SUMMARY";
  if (upper.includes("AI")) return "AI_PERFORMANCE";
  return "DAILY";
}

export function GenerateReportModal({
  open,
  onOpenChange,
  templates,
  sites,
  selectedTemplate,
  defaultSiteId = "",
  defaultStartDate = "",
  defaultEndDate = "",
  onSubmit,
  loading = false,
  validatePeriod,
}: GenerateReportModalProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";

  const activeTemplates = useMemo(
    () => templates.filter((tpl) => !tpl.status || tpl.status.toUpperCase() === "ACTIVE"),
    [templates]
  );

  const [templateId, setTemplateId] = useState(
    selectedTemplate?.id || activeTemplates[0]?.id || ""
  );
  const [siteId, setSiteId] = useState(defaultSiteId || sites[0]?.id || "");
  const [reportType, setReportType] = useState("DAILY");
  // Ngày theo giờ Việt Nam (BE tính kỳ theo múi giờ này); toISOString lùi 1 ngày trước 7h sáng.
  const [startDate, setStartDate] = useState(() => addCalendarDays(vietnamToday(), -7));
  const [endDate, setEndDate] = useState(() => vietnamToday());
  const [submitError, setSubmitError] = useState<string | null>(null);
  const validPeriod = !validatePeriod || validatePeriod(startDate, endDate);

  const currentTemplate = useMemo(
    () => templates.find((tpl) => tpl.id === templateId) || null,
    [templates, templateId]
  );
  const resolvedFormat = (currentTemplate?.fileType || "PDF").toUpperCase();

  useEffect(() => {
    if (open) {
      setSubmitError(null);
      const targetTpl =
        (selectedTemplate && (!selectedTemplate.status || selectedTemplate.status.toUpperCase() === "ACTIVE")
          ? selectedTemplate
          : activeTemplates[0]) || null;
      if (targetTpl) {
        setTemplateId(targetTpl.id);
        setReportType(inferReportTypeFromCode(targetTpl.code));
      } else {
        setTemplateId("");
      }
      if (defaultSiteId) {
        setSiteId(defaultSiteId);
      } else if (sites[0]?.id) {
        setSiteId((prev) => prev || sites[0].id);
      }
      if (defaultStartDate) {
        setStartDate(defaultStartDate);
      }
      if (defaultEndDate) {
        setEndDate(defaultEndDate);
      }
    }
  }, [open, selectedTemplate, activeTemplates, defaultSiteId, sites, defaultStartDate, defaultEndDate]);

  const handleTemplateChange = (id: string) => {
    setTemplateId(id);
    const found = templates.find((tpl) => tpl.id === id);
    if (found) {
      setReportType(inferReportTypeFromCode(found.code));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedSiteId = siteId || sites[0]?.id;
    if (!templateId || !resolvedSiteId || !validPeriod) return;

    try {
      setSubmitError(null);
      await onSubmit({
        templateId,
        siteId: resolvedSiteId,
        reportType,
        periodStart: startDate,
        periodEnd: endDate,
      });

      onOpenChange(false);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : (isVietnamese ? "Không thể tạo báo cáo." : "Unable to generate report."));
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t("reports.generate.modalTitle")}
      description={
        isVietnamese
          ? "Chọn mẫu báo cáo, phạm vi công trường và khoảng thời gian xuất dữ liệu"
          : "Choose report template, site scope, and export period"
      }
      footer={
        <div className="flex w-full items-center justify-end gap-3">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            {t("common.cancel")}
          </Button>

          <Button
            form="generate-report-form"
            type="submit"
            variant="primary"
            disabled={loading || !validPeriod || !templateId || (!siteId && sites.length === 0)}
            className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {t("reports.generate.submit")}
          </Button>
        </div>
      }
    >
      <form id="generate-report-form" onSubmit={handleSubmit} className="space-y-4">
        {(!validPeriod || submitError) && <p role="alert" className="text-xs text-danger">{!validPeriod
          ? (isVietnamese ? "Chọn khoảng ngày hợp lệ, tối đa 90 ngày và không ở tương lai." : "Choose valid dates, within 90 days and not in the future.")
          : submitError}</p>}
        {/* Template Select */}
        <div className="space-y-1.5">
          <label
            htmlFor="generate-report-template"
            className="text-sm font-medium text-foreground"
          >
            {t("reports.generate.template")}
          </label>
          <select
            id="generate-report-template"
            value={templateId}
            onChange={(e) => handleTemplateChange(e.target.value)}
            required
            className="w-full rounded-xl border border-border/50 bg-background/70 px-3.5 py-2.5 text-sm text-foreground shadow-nm-inset focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            {templates.length === 0 && (
              <option value="">
                {isVietnamese ? "Chưa có mẫu báo cáo" : "No templates available"}
              </option>
            )}
            {templates.map((tpl) => {
              const isInactive =
                Boolean(tpl.status) && tpl.status.toUpperCase() !== "ACTIVE";
              return (
                <option key={tpl.id} value={tpl.id} disabled={isInactive}>
                  {formatTemplateDisplayName(tpl, isVietnamese)} ({tpl.fileType}){isInactive ? ` — ${t("reports.templates.inactiveBadge")}` : ""}
                </option>
              );
            })}
          </select>
        </div>

        {/* Report Type Select */}
        <div className="space-y-1.5">
          <label
            htmlFor="generate-report-type"
            className="text-sm font-medium text-foreground"
          >
            {isVietnamese ? "Loại kỳ báo cáo" : "Report Type"}
          </label>
          <select
            id="generate-report-type"
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="w-full rounded-xl border border-border/50 bg-background/70 px-3.5 py-2.5 text-sm text-foreground shadow-nm-inset focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            <option value="DAILY">{isVietnamese ? "Báo cáo Ngày" : "Daily Report"}</option>
            <option value="WEEKLY">{isVietnamese ? "Báo cáo Tuần" : "Weekly Report"}</option>
            <option value="MONTHLY">{isVietnamese ? "Báo cáo Tháng" : "Monthly Report"}</option>
            <option value="VIOLATION_SUMMARY">{isVietnamese ? "Tổng hợp Vi phạm" : "Violation Summary"}</option>
            <option value="AI_PERFORMANCE">{isVietnamese ? "Hiệu năng AI" : "AI Performance"}</option>
          </select>
        </div>

        {/* Output Format (Read-only, determined by selected template per BE SEC-35) */}
        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-foreground">
            {t("reports.generate.format")}
          </span>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border/50 bg-background/70 px-3.5 py-2.5 shadow-nm-inset">
            <div className="flex items-center gap-2.5">
              {resolvedFormat === "EXCEL" || resolvedFormat === "CSV" ? (
                <FileSpreadsheet className="h-4 w-4 text-primary shrink-0" />
              ) : resolvedFormat === "JSON" ? (
                <FileCode2 className="h-4 w-4 text-primary shrink-0" />
              ) : (
                <FileText className="h-4 w-4 text-primary shrink-0" />
              )}
              <span className="text-xs text-muted-foreground">
                {t("reports.generate.formatByTemplate")}
              </span>
            </div>
            <span className="shrink-0 rounded-lg bg-primary/15 px-2.5 py-1 text-[11px] font-extrabold tracking-wider text-primary">
              {resolvedFormat}
            </span>
          </div>
        </div>

        {/* Site Scope Select */}
        <div className="space-y-1.5">
          <label
            htmlFor="generate-report-site"
            className="text-sm font-medium text-foreground"
          >
            {t("reports.generate.site")}
          </label>
          <select
            id="generate-report-site"
            value={siteId}
            onChange={(e) => setSiteId(e.target.value)}
            required
            className="w-full rounded-xl border border-border/50 bg-background/70 px-3.5 py-2.5 text-sm text-foreground shadow-nm-inset focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {/* Date Range Row */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="generate-report-start"
              className="text-sm font-medium text-foreground"
            >
              {t("reports.generate.from")}
            </label>
            <input
              id="generate-report-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl border border-border/50 bg-background/70 px-3 py-2 text-sm text-foreground shadow-nm-inset focus:outline-none focus:ring-2 focus:ring-primary/30"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="generate-report-end"
              className="text-sm font-medium text-foreground"
            >
              {t("reports.generate.to")}
            </label>
            <input
              id="generate-report-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-xl border border-border/50 bg-background/70 px-3 py-2 text-sm text-foreground shadow-nm-inset focus:outline-none focus:ring-2 focus:ring-primary/30"
              required
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}
