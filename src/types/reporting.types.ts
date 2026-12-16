import type { PaginationMeta } from "./rbac.types";
import type { AiPerformanceStatDto } from "./ai-metrics.types";

/**
 * Contract Reporting & Statistics theo Backend smart-ppe-reporting-service.
 * Nguồn đối chiếu:
 * - Prisma Schema: smart-ppe-reporting-service/prisma/schema.prisma
 * - DTOs & Validation: smart-ppe-reporting-service/src/modules/reporting/reporting.dto.ts
 * - Routes: smart-ppe-reporting-service/src/modules/reporting/reporting.route.ts
 */


// ============================================================================
// 1. CONSTANTS & ENUMS
// ============================================================================

export const REPORT_TYPE = {
  DAILY: "DAILY",
  WEEKLY: "WEEKLY",
  MONTHLY: "MONTHLY",
  VIOLATION_SUMMARY: "VIOLATION_SUMMARY",
  AI_PERFORMANCE: "AI_PERFORMANCE",
} as const;

export type ReportType = (typeof REPORT_TYPE)[keyof typeof REPORT_TYPE];

export const REPORT_STATUS = {
  PENDING: "PENDING",
  PROCESSING: "PROCESSING",
  COMPLETED: "COMPLETED",
  FAILED: "FAILED",
} as const;

export type ReportStatus = (typeof REPORT_STATUS)[keyof typeof REPORT_STATUS];

export const REPORT_FILE_TYPE = {
  PDF: "PDF",
  EXCEL: "EXCEL",
  CSV: "CSV",
  JSON: "JSON",
} as const;

export type ReportFileType = (typeof REPORT_FILE_TYPE)[keyof typeof REPORT_FILE_TYPE];

export const REPORT_TEMPLATE_STATUS = {
  ACTIVE: "ACTIVE",
  INACTIVE: "INACTIVE",
} as const;

export type ReportTemplateStatus =
  (typeof REPORT_TEMPLATE_STATUS)[keyof typeof REPORT_TEMPLATE_STATUS];

// ============================================================================
// 2. STATISTICAL AGGREGATION DTOS
// ============================================================================

export interface ReportingFilterParams {
  siteId?: string;
  startDate?: string;
  endDate?: string;
  groupBy?: "DAY" | "WEEK" | "MONTH" | "day" | "week" | "month";
}

export interface SeverityBreakdownItemDto {
  count: number;
  pending?: number;
  confirmed?: number;
  resolved: number;
  dismissed?: number;
  targetSlaMinutes: number;
  actualMttrMinutes: number;
}

export interface SeverityBreakdownMapDto {
  CRITICAL: SeverityBreakdownItemDto;
  HIGH: SeverityBreakdownItemDto;
  MEDIUM: SeverityBreakdownItemDto;
  LOW: SeverityBreakdownItemDto;
}

export interface DashboardKpiDto {
  totalIncidents: number;
  pendingReview: number;
  complianceRate: number;
  cameraStatus: {
    total: number;
    online: number;
    offline: number;
  };
  activeModel: {
    name: string;
    version: string;
    latencyMs: number | null;
    fps: number | null;
  } | null;
}

export interface HourlyRiskItemDto {
  hour: number;
  label: string;
  shift: "MORNING" | "AFTERNOON" | "NIGHT";
  count: number;
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  severityBreakdown: {
    CRITICAL: number;
    HIGH: number;
    MEDIUM: number;
    LOW: number;
  };
}

export interface ShiftRiskSummaryDto {
  name: string;
  timeRange: string;
  totalIncidents: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
}

export interface HourlyRiskResponseDto {
  date: string;
  siteId?: string;
  hourly: HourlyRiskItemDto[];
  shifts: {
    morning: ShiftRiskSummaryDto;
    afternoon: ShiftRiskSummaryDto;
    night: ShiftRiskSummaryDto;
  };
  summary: {
    totalIncidents: number;
    peakHour: number;
    peakShift: "MORNING" | "AFTERNOON" | "NIGHT";
    riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  };
}

export interface StatisticsSummaryDto {
  totalIncidents: number;
  openIncidents: number;
  resolvedIncidents: number;
  trueViolations: number;
  falseAlarms: number;
  falseAlarmRate: number; // Tỷ lệ cảnh báo sai: 0 - 100%
  complianceRate: number; // Tỷ lệ tuân thủ an toàn: 0 - 100%
  meanTimeToResolveHours: number; // Thời gian giải quyết trung bình (MTTR)
  periodStart?: string;
  periodEnd?: string;
  severityBreakdown?: SeverityBreakdownMapDto;
  siteBreakdown?: SiteStatisticsSummaryDto[];
}

export type SiteStatisticsSummaryDto = Pick<
  StatisticsSummaryDto,
  | "totalIncidents"
  | "openIncidents"
  | "resolvedIncidents"
  | "trueViolations"
  | "falseAlarms"
  | "falseAlarmRate"
  | "complianceRate"
  | "meanTimeToResolveHours"
> & { siteId: string };

export interface TrendItemDto {
  date: string;
  totalIncidents: number;
  trueViolations: number;
  falseAlarms: number;
  resolvedCount: number;
}

export interface ViolationTypeStatDto {
  violationType: string;
  count: number;
  percentage: number;
  severityBreakdown: {
    LOW: number;
    NORMAL?: number;
    MEDIUM: number;
    HIGH: number;
    CRITICAL: number;
  };
}

export interface CameraStatDto {
  cameraId: string;
  cameraName?: string;
  totalViolations: number;
  confirmedCount: number;
  falseAlarmCount: number;
  resolvedCount: number;
}

export interface SiteSummaryItemDto {
  siteId: string;
  summary: StatisticsSummaryDto;
}

export interface ZoneStatDto {
  zoneId: string | null;
  zoneName: string;
  siteId: string | null;
  cameraCount: number;
  totalViolations: number;
  confirmedCount: number;
  falseAlarmCount: number;
  resolvedCount: number;
}

export interface AggregatedReportDataDto {
  reportId: string;
  reportType: ReportType | string;
  templateCode?: string;
  templateName?: string;
  siteId: string | null;
  siteName?: string | null;
  periodStart: string;
  periodEnd: string;
  generatedBy: string;
  generatedAt: string;
  summary: StatisticsSummaryDto;
  violationsBreakdown: ViolationTypeStatDto[];
  cameraRankings: CameraStatDto[];
  zoneRankings?: ZoneStatDto[];
  trends: TrendItemDto[];
  aiPerformance?: AiPerformanceStatDto[];
}

// ============================================================================
// 3. TEMPLATES & ASYNC GENERATION DTOS
// ============================================================================

export interface ReportTemplateDto {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  filePath?: string | null;
  fileName?: string | null;
  fileType: ReportFileType | string;
  version: string;
  status: ReportTemplateStatus | string;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateReportTemplateDto {
  name: string;
  code: string;
  description?: string;
  filePath?: string;
  fileName?: string;
  fileType?: ReportFileType | string;
  version?: string;
}

export interface UpdateReportTemplateDto {
  name?: string;
  description?: string | null;
  fileType?: ReportFileType | string;
  version?: string;
  status?: ReportTemplateStatus | "ACTIVE" | "INACTIVE";
}

export interface GenerateReportDto {
  templateId: string;
  siteId?: string | null;
  reportType: ReportType | string;
  periodStart: string;
  periodEnd: string;
  format?: ReportFileType | string;
}

export interface AggregateDailyPayload {
  siteId: string;
  statDate: string;
}

export interface ReportContentResult {
  id: string;
  content: string;
  contentType: string;
}

export interface ReportGenerationDto {
  id: string;
  templateId: string;
  siteId: string | null;
  siteName?: string | null;
  reportType: ReportType | string;
  periodStart: string;
  periodEnd: string;
  generatedBy: string;
  status: ReportStatus | string;
  filePath?: string | null;
  fileName?: string | null;
  fileType?: ReportFileType | string;
  errorMessage?: string | null;
  generatedAt: string;
  createdAt: string;
  template?: ReportTemplateDto;
}

export interface ReportTemplateQueryDto {
  page?: number;
  limit?: number;
}

export interface ReportTemplateListResponse {
  items: ReportTemplateDto[];
  meta?: PaginationMeta;
}

export interface ReportHistoryQueryDto {
  page?: number;
  limit?: number;
  siteId?: string;
  reportType?: string;
  status?: string;
}

export interface ReportHistoryCountsQueryDto {
  siteId?: string;
}

export interface ReportHistoryCountsDto {
  total: number;
  byType: {
    DAILY: number;
    WEEKLY: number;
    MONTHLY: number;
    VIOLATION_SUMMARY: number;
    AI_PERFORMANCE: number;
  };
  byStatus: {
    COMPLETED: number;
    PROCESSING: number;
    PENDING: number;
    FAILED: number;
  };
}

export interface ReportDownloadResult {
  downloadUrl: string;
  fileName: string;
}
