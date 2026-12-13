"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { GenerateReportModal } from "@/components/features/reports/generate-report-modal";
import { ReportPreviewModal } from "@/components/features/reports/report-preview-modal";
import type { ReportStatKey } from "@/components/features/reports/report-stats-detail-panel";
import {
  CreateReportTemplateModal,
  EditReportTemplateModal,
} from "@/components/features/reports/report-template-actions-modals";
import { ReportsHeader, type ReportsPageTab } from "@/components/features/reports/reports-header";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useGenerateReport } from "@/hooks/reporting/use-generate-report";
import {
  useCreateReportTemplate,
  useDeleteReportTemplate,
  useUpdateReportTemplate,
} from "@/hooks/reporting/use-report-templates";
import { useSitesCatalog } from "@/hooks/sites/use-sites";
import { useCan } from "@/hooks/use-can";
import { outcomeCountsFromSummary, resolutionRate } from "@/lib/metrics/incident-metrics";
import { validateReportPeriod } from "@/lib/report-analytics-data";
import { hasAssignedSiteScope, isAdminRole } from "@/lib/roles";
import { useLocale } from "@/providers/locale-provider";
import { reportingService } from "@/services/reporting.service";
import type { ReportGenerationDto, ReportTemplateDto, SiteItem } from "@/types";
import { ReportsAnalyticsTab, useReportsAnalytics } from "./reports-analytics-tab";
import { ReportsArchiveTab, useReportsArchive } from "./reports-archive-tab";

const EMPTY_SITES: SiteItem[] = [];

const STAT_TO_URL: Record<ReportStatKey, string> = {
  totalViolations: "violations",
  complianceRate: "compliance",
  mttr: "mttr",
  pendingReview: "pending",
};

const URL_TO_STAT: Record<string, ReportStatKey> = {
  violations: "totalViolations",
  "total-violations": "totalViolations",
  totalViolations: "totalViolations",
  compliance: "complianceRate",
  "compliance-rate": "complianceRate",
  complianceRate: "complianceRate",
  mttr: "mttr",
  pending: "pendingReview",
  "pending-review": "pendingReview",
  pendingReview: "pendingReview",
};

export default function ReportsContent() {
  const { t, locale } = useLocale();
  const { user, status: authStatus } = useAuth();
  const can = useCan();
  const isAdmin = isAdminRole(user?.role);
  const canReadReports =
    authStatus === "authenticated" &&
    can("PPE_REPORTING_READ") &&
    hasAssignedSiteScope(user);
  const canExportReports = canReadReports && can("PPE_REPORTING_EXPORT");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isArchiveTab = searchParams.get("tab") === "reports";
  const activeTab: ReportsPageTab = isArchiveTab ? "reports" : "analytics";
  const siteIdParam = searchParams.get("siteId")?.trim() || "";
  const statParam = searchParams.get("stat");
  const selectedStat =
    statParam && Object.hasOwn(URL_TO_STAT, statParam) ? URL_TO_STAT[statParam] : null;

  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<ReportTemplateDto | null>(null);
  const [defaultReportType, setDefaultReportType] = useState<string | undefined>(undefined);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewReport, setPreviewReport] = useState<ReportGenerationDto | null>(null);
  const [isCreateTemplateOpen, setIsCreateTemplateOpen] = useState(false);
  const [editTemplateTarget, setEditTemplateTarget] = useState<ReportTemplateDto | null>(null);
  const [deleteTemplateTarget, setDeleteTemplateTarget] =
    useState<ReportTemplateDto | null>(null);

  const generateMutation = useGenerateReport();
  const createTemplateMutation = useCreateReportTemplate();
  const updateTemplateMutation = useUpdateReportTemplate();
  const deleteTemplateMutation = useDeleteReportTemplate();

  const { data: sites = EMPTY_SITES } = useSitesCatalog({
    enabled: canReadReports && can("PPE_SITE_READ"),
  });
  const analytics = useReportsAnalytics({
    enabled: canReadReports && !isArchiveTab,
    siteIdParam,
    sites,
  });
  const archive = useReportsArchive({
    enabled: canReadReports && isArchiveTab,
    loadTemplates: canReadReports && (isGenerateOpen || isCreateTemplateOpen),
    siteIdParam,
    sites,
  });
  const activeView = isArchiveTab ? archive : analytics;

  function replaceQuery(params: URLSearchParams) {
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function handleTabChange(nextTab: ReportsPageTab) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextTab === "reports") {
      params.set("tab", "reports");
      params.delete("stat");
    } else {
      params.delete("tab");
    }
    replaceQuery(params);
  }

  function handleSelectStat(stat: ReportStatKey | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (stat) {
      params.set("stat", STAT_TO_URL[stat]);
    } else {
      params.delete("stat");
    }
    replaceQuery(params);
  }

  function handleOpenGenerate(template?: ReportTemplateDto, reportType?: string) {
    setSelectedTemplate(template ?? null);
    setDefaultReportType(reportType);
    setIsGenerateOpen(true);
  }

  function handleOpenPreview(report: ReportGenerationDto) {
    setPreviewReport(report);
    setIsPreviewOpen(true);
  }

  function handleOpenCreateTemplate() {
    if (!isAdmin) return;
    setIsCreateTemplateOpen(true);
  }

  function handleToggleTemplateStatus(tpl: ReportTemplateDto) {
    if (!isAdmin) return;
    const isCurrentlyActive = !tpl.status || tpl.status.toUpperCase() === "ACTIVE";
    void updateTemplateMutation.mutateAsync({
      id: tpl.id,
      dto: { status: isCurrentlyActive ? "INACTIVE" : "ACTIVE" },
    });
  }

  if (authStatus === "authenticated" && !canReadReports) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center rounded-[26px] border border-border/50 bg-surface p-8 text-center shadow-[6px_6px_14px_var(--shadow-dark),-6px_-6px_14px_var(--shadow-light)]">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-background text-warning shadow-[inset_3px_3px_6px_var(--shadow-dark),inset_-3px_-3px_6px_var(--shadow-light)]">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="text-base font-extrabold text-foreground">
          {locale === "vi-VN"
            ? "Bạn chưa được cấp quyền truy cập Báo cáo & Thống kê"
            : "You do not have permission to view Reports & Analytics"}
        </h2>
        <p className="mt-1.5 max-w-md text-xs text-muted-foreground">
          {locale === "vi-VN"
            ? "Liên hệ Quản trị viên hoặc Quản lý An toàn nếu bạn cần quyền theo dõi thống kê và xuất báo cáo."
            : "Contact an Administrator or Safety Manager if you need access to safety statistics and report exports."}
        </p>
      </div>
    );
  }

  const headerResolutionRate = analytics.summary
    ? resolutionRate(outcomeCountsFromSummary(analytics.summary))
    : undefined;

  return (
    <div className="space-y-6">
      <ReportsHeader
        activeTab={activeTab}
        onTabChange={handleTabChange}
        totalIncidents={analytics.summary?.totalIncidents}
        resolutionRate={headerResolutionRate}
        totalReports={archive.archiveStats?.totalReports}
        activeTemplates={archive.templateCounts?.active}
        isRefreshing={activeView.isRefreshing}
        canExportReports={canExportReports}
        canCreateTemplates={isAdmin}
        onRefreshAll={activeView.refresh}
        onGenerateReport={() => handleOpenGenerate()}
        onCreateTemplate={isAdmin ? handleOpenCreateTemplate : undefined}
      />

      {isArchiveTab ? (
        <ReportsArchiveTab
          archive={archive}
          canExportReports={canExportReports}
          onGenerate={handleOpenGenerate}
          onOpenPreview={handleOpenPreview}
          onCreateTemplate={isAdmin ? handleOpenCreateTemplate : undefined}
          onEditTemplate={isAdmin ? setEditTemplateTarget : undefined}
          onToggleTemplateStatus={isAdmin ? handleToggleTemplateStatus : undefined}
          onDeleteTemplate={isAdmin ? setDeleteTemplateTarget : undefined}
        />
      ) : (
        <ReportsAnalyticsTab
          analytics={analytics}
          selectedStat={selectedStat}
          onSelectStat={handleSelectStat}
        />
      )}

      {/* Generate Report Modal */}
      <GenerateReportModal
        open={isGenerateOpen}
        onOpenChange={setIsGenerateOpen}
        templates={archive.templates}
        sites={sites}
        isAdmin={isAdmin}
        selectedTemplate={selectedTemplate}
        defaultReportType={defaultReportType}
        defaultSiteId={isArchiveTab ? archive.reportsSiteId || analytics.selectedSiteId : analytics.selectedSiteId}
        defaultStartDate={analytics.startDate}
        defaultEndDate={analytics.endDate}
        loading={generateMutation.isPending}
        validatePeriod={validateReportPeriod}
        onSubmit={async (dto) => {
          const createdReport = await generateMutation.mutateAsync(dto);
          setIsGenerateOpen(false);
          if (createdReport) {
            archive.setSelectedReportId(createdReport.id);
            handleTabChange("reports");
            try {
              await reportingService.downloadReportFile(createdReport);
            } catch (err) {
              console.error("Auto-download failed:", err);
            }
          }
        }}
      />

      {/* Report Preview Modal */}
      <ReportPreviewModal
        open={isPreviewOpen}
        onOpenChange={setIsPreviewOpen}
        report={previewReport}
        onDownload={(report) => reportingService.downloadReportFile(report)}
      />

      {isAdmin && (
        <>
          <CreateReportTemplateModal
            open={isCreateTemplateOpen}
            onOpenChange={setIsCreateTemplateOpen}
            loading={createTemplateMutation.isPending}
            onSubmit={(dto) => createTemplateMutation.mutateAsync(dto)}
          />

          <EditReportTemplateModal
            open={Boolean(editTemplateTarget)}
            onOpenChange={(open) => {
              if (!open) setEditTemplateTarget(null);
            }}
            template={editTemplateTarget}
            loading={updateTemplateMutation.isPending}
            onSubmit={(id, dto) => updateTemplateMutation.mutateAsync({ id, dto })}
          />

          <ConfirmDialog
            open={Boolean(deleteTemplateTarget)}
            onClose={() => setDeleteTemplateTarget(null)}
            onConfirm={async () => {
              if (!deleteTemplateTarget) return;
              await deleteTemplateMutation.mutateAsync(deleteTemplateTarget.id);
              setDeleteTemplateTarget(null);
            }}
            variant="danger"
            loading={deleteTemplateMutation.isPending}
            title={locale === "vi-VN" ? "Xóa mẫu báo cáo?" : "Delete report template?"}
            description={deleteTemplateTarget?.name || ""}
            confirmText={t("common.delete")}
          />
        </>
      )}
    </div>
  );
}
