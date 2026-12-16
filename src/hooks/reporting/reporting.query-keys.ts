import type {
  ReportHistoryQueryDto,
  ReportTemplateQueryDto,
  ReportingFilterParams,
} from "@/types";

export const reportingKeys = {
  all: ["reporting"] as const,
  dashboardKpi: (siteId?: string | null) =>
    [...reportingKeys.all, "dashboardKpi", siteId || "all"] as const,
  hourlyRisk: (params?: {
    siteId?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
  }) => [...reportingKeys.all, "hourlyRisk", params] as const,
  summary: (params?: ReportingFilterParams) =>
    [...reportingKeys.all, "summary", params] as const,
  trends: (params?: ReportingFilterParams) =>
    [...reportingKeys.all, "trends", params] as const,
  distribution: (params?: ReportingFilterParams) =>
    [...reportingKeys.all, "distribution", params] as const,
  rankings: (params?: ReportingFilterParams & { limit?: number }) =>
    [...reportingKeys.all, "rankings", params] as const,
  siteBreakdown: (params?: Omit<ReportingFilterParams, "siteId">) =>
    [...reportingKeys.all, "siteBreakdown", params] as const,
  zoneBreakdown: (params?: ReportingFilterParams & { limit?: number }) =>
    [...reportingKeys.all, "zoneBreakdown", params] as const,
  aiPerformance: (params?: {
    cameraId?: string;
    startDate?: string;
    endDate?: string;
  }) => [...reportingKeys.all, "aiPerformance", params] as const,
  templates: () => [...reportingKeys.all, "templates"] as const,
  templatesPage: (params?: ReportTemplateQueryDto) =>
    [...reportingKeys.templates(), "page", params] as const,
  template: (id: string) => [...reportingKeys.templates(), id] as const,
  historyAll: () => [...reportingKeys.all, "history"] as const,
  history: (
    { page, ...filters }: ReportHistoryQueryDto = {},
    reportTypes?: readonly string[],
    scopeUserId?: string,
  ) => [...reportingKeys.historyAll(), { filters, reportTypes, scopeUserId }, page] as const,
  // Nằm dưới historyAll: tạo báo cáo mới (invalidate historyAll) sẽ làm mới luôn số đếm của kho.
  archiveCounts: (params?: { siteId?: string }) =>
    [...reportingKeys.historyAll(), "counts", params] as const,
  snapshot: (id: string) => [...reportingKeys.historyAll(), "snapshot", id] as const,
};
