import { apiClient, LONG_REQUEST_TIMEOUT_MS } from "@/lib/axios";
import { unwrapArray, unwrapData, unwrapPaginated } from "@/lib/api-unwrap";
import { downloadBlob } from "@/lib/file-download";
import { collectCatalog } from "@/lib/table-utils";
import { aiMetricsService } from "./ai-metrics.service";
import type {
  AggregateDailyPayload,
  AggregatedReportDataDto,
  AiPerformanceStatDto,
  CameraStatDto,
  CreateReportTemplateDto,
  DashboardKpiDto,
  GenerateReportDto,
  HourlyRiskResponseDto,
  PaginationMeta,
  RecordAiPerformancePayload,
  ReportDownloadResult,
  ReportGenerationDto,
  ReportHistoryCountsDto,
  ReportHistoryCountsQueryDto,
  ReportHistoryQueryDto,
  ReportTemplateDto,
  ReportTemplateListResponse,
  ReportTemplateQueryDto,
  ReportingFilterParams,
  SiteSummaryItemDto,
  StatisticsSummaryDto,
  TrendItemDto,
  UpdateReportTemplateDto,
  ViolationTypeStatDto,
  ZoneStatDto,
} from "@/types";

const MAX_CACHED_REPORT_BLOBS = 12;
const reportContentBlobCache = new Map<string, Blob>();

function cacheReportBlob(id: string, blob: Blob): void {
  if (reportContentBlobCache.has(id)) {
    reportContentBlobCache.delete(id);
  }
  reportContentBlobCache.set(id, blob);
  if (reportContentBlobCache.size > MAX_CACHED_REPORT_BLOBS) {
    const oldestKey = reportContentBlobCache.keys().next().value;
    if (oldestKey) {
      reportContentBlobCache.delete(oldestKey);
    }
  }
}

const EMPTY_SUMMARY: StatisticsSummaryDto = {
  totalIncidents: 0,
  openIncidents: 0,
  resolvedIncidents: 0,
  trueViolations: 0,
  falseAlarms: 0,
  falseAlarmRate: 0,
  complianceRate: 0,
  meanTimeToResolveHours: 0,
  periodStart: "",
  periodEnd: "",
};

export const reportingService = {
  /**
   * GET /api/v1/statistics/dashboard-kpi
   * Lấy số liệu KPI tổng hợp cho Dashboard (BFF endpoint từ origin/develop).
   */
  async getDashboardKpi(
    siteId?: string,
    options?: { signal?: AbortSignal; suppressToast?: boolean; strict?: boolean },
  ): Promise<DashboardKpiDto | null> {
    try {
      const res = await apiClient.get<unknown>("/statistics/dashboard-kpi", {
        params: siteId ? { siteId } : undefined,
        signal: options?.signal,
        ...(options?.suppressToast ? { suppressToast: true } : {}),
      } as Record<string, unknown>);
      const data = unwrapData<DashboardKpiDto>(res);
      return data && typeof data === "object" && "totalIncidents" in data
        ? data
        : null;
    } catch (error) {
      if (options?.strict) throw error;
      return null;
    }
  },

  /**
   * GET /api/v1/statistics/hourly-risk
   * Thống kê rủi ro vi phạm theo 24 giờ và 3 ca trực.
   * Tự động fallback sang ngày cuối kỳ (date = endDate) nếu BE chưa mở rộng multi-day (trả 400/422).
   */
  async getHourlyRisk(
    params?: {
      siteId?: string;
      date?: string;
      startDate?: string;
      endDate?: string;
    },
    options?: { signal?: AbortSignal; suppressToast?: boolean; strict?: boolean },
  ): Promise<HourlyRiskResponseDto | null> {
    const requestConfig = (queryParams?: Record<string, unknown>) =>
      ({
        params: queryParams,
        signal: options?.signal,
        suppressToast: options?.suppressToast ?? true,
      }) as Record<string, unknown>;

    const parseHourly = (res: unknown): HourlyRiskResponseDto | null => {
      const data = unwrapData<HourlyRiskResponseDto>(res);
      return data && typeof data === "object" && Array.isArray(data.hourly)
        ? data
        : null;
    };

    try {
      const normalizedParams =
        params?.startDate &&
        params?.endDate &&
        params.startDate === params.endDate &&
        !params.date
          ? {
              ...(params.siteId ? { siteId: params.siteId } : {}),
              date: params.startDate,
            }
          : params;

      const res = await apiClient.get<unknown>(
        "/statistics/hourly-risk",
        requestConfig(normalizedParams as Record<string, unknown> | undefined),
      );
      return parseHourly(res);
    } catch (error) {
      const status =
        error && typeof error === "object" && "status" in error
          ? Number((error as { status?: unknown }).status)
          : 0;

      if (
        (status === 400 || status === 422) &&
        params?.startDate &&
        params?.endDate &&
        params.startDate !== params.endDate
      ) {
        try {
          const fallbackRes = await apiClient.get<unknown>(
            "/statistics/hourly-risk",
            requestConfig({
              ...(params.siteId ? { siteId: params.siteId } : {}),
              date: params.endDate,
            }),
          );
          return parseHourly(fallbackRes);
        } catch (fallbackErr) {
          if (options?.strict) throw fallbackErr;
          return null;
        }
      }

      if (options?.strict) throw error;
      return null;
    }
  },

  /**
   * GET /api/v1/statistics/summary
   */
  async getSummary(
    params?: ReportingFilterParams,
    options?: { signal?: AbortSignal; suppressToast?: boolean; strict?: boolean },
  ): Promise<StatisticsSummaryDto> {
    try {
      const res = await apiClient.get<unknown>("/statistics/summary", {
        params,
        signal: options?.signal,
        ...(options?.suppressToast ? { suppressToast: true } : {}),
      } as Record<string, unknown>);
      const data = unwrapData<StatisticsSummaryDto>(res);
      return data && typeof data === "object" && "totalIncidents" in data
        ? data
        : EMPTY_SUMMARY;
    } catch (error) {
      if (options?.strict) throw error;
      return EMPTY_SUMMARY;
    }
  },

  /**
   * GET /api/v1/statistics/trends
   */
  async getTrends(
    params?: ReportingFilterParams,
    options?: { signal?: AbortSignal; suppressToast?: boolean; strict?: boolean },
  ): Promise<TrendItemDto[]> {
    try {
      const normalizedParams = params
        ? {
            ...params,
            groupBy: params.groupBy
              ? (params.groupBy.toUpperCase() as "DAY" | "WEEK" | "MONTH")
              : undefined,
          }
        : undefined;
      const res = await apiClient.get<unknown>("/statistics/trends", {
        params: normalizedParams,
        signal: options?.signal,
        ...(options?.suppressToast ? { suppressToast: true } : {}),
      } as Record<string, unknown>);
      return unwrapArray<TrendItemDto>(res);
    } catch (error) {
      if (options?.strict) throw error;
      return [];
    }
  },

  /**
   * GET /api/v1/statistics/by-violation
   */
  async getViolationDistribution(
    params?: ReportingFilterParams,
    options?: { signal?: AbortSignal; suppressToast?: boolean; strict?: boolean },
  ): Promise<ViolationTypeStatDto[]> {
    try {
      const res = await apiClient.get<unknown>("/statistics/by-violation", {
        params,
        signal: options?.signal,
        ...(options?.suppressToast ? { suppressToast: true } : {}),
      } as Record<string, unknown>);
      return unwrapArray<ViolationTypeStatDto>(res);
    } catch (error) {
      if (options?.strict) throw error;
      return [];
    }
  },

  /**
   * GET /api/v1/statistics/by-camera
   */
  async getCameraRankings(
    params?: ReportingFilterParams & { limit?: number },
    options?: { signal?: AbortSignal; suppressToast?: boolean; strict?: boolean },
  ): Promise<CameraStatDto[]> {
    try {
      const res = await apiClient.get<unknown>("/statistics/by-camera", {
        params,
        signal: options?.signal,
        ...(options?.suppressToast ? { suppressToast: true } : {}),
      } as Record<string, unknown>);
      return unwrapArray<CameraStatDto>(res);
    } catch (error) {
      if (options?.strict) throw error;
      return [];
    }
  },

  /**
   * GET /api/v1/statistics/by-site
   */
  async getSiteBreakdown(
    params?: Omit<ReportingFilterParams, "siteId">,
    options?: { signal?: AbortSignal; suppressToast?: boolean; strict?: boolean },
  ): Promise<SiteSummaryItemDto[]> {
    try {
      const res = await apiClient.get<unknown>("/statistics/by-site", {
        params,
        signal: options?.signal,
        ...(options?.suppressToast ? { suppressToast: true } : {}),
      } as Record<string, unknown>);
      return unwrapArray<SiteSummaryItemDto>(res);
    } catch (error) {
      if (options?.strict) throw error;
      return [];
    }
  },

  /**
   * GET /api/v1/statistics/by-zone
   */
  async getZoneBreakdown(
    params?: ReportingFilterParams & { limit?: number },
    options?: { signal?: AbortSignal; suppressToast?: boolean; strict?: boolean },
  ): Promise<ZoneStatDto[]> {
    try {
      const res = await apiClient.get<unknown>("/statistics/by-zone", {
        params,
        signal: options?.signal,
        ...(options?.suppressToast ? { suppressToast: true } : {}),
      } as Record<string, unknown>);
      return unwrapArray<ZoneStatDto>(res);
    } catch (error) {
      if (options?.strict) throw error;
      return [];
    }
  },

  /**
   * GET /api/v1/statistics/ai-performance
   * Lấy thống kê hiệu năng suy luận thực tế (FPS & Latency) của AI theo ngày/camera.
   */
  async getAiPerformance(
    params?: {
      cameraId?: string;
      startDate?: string;
      endDate?: string;
    },
    options?: { signal?: AbortSignal; suppressToast?: boolean },
  ): Promise<AiPerformanceStatDto[]> {
    try {
      const res = await apiClient.get<unknown>("/statistics/ai-performance", {
        params,
        signal: options?.signal,
        suppressToast: options?.suppressToast ?? true,
      } as Record<string, unknown>);
      return unwrapArray<AiPerformanceStatDto>(res);
    } catch {
      return [];
    }
  },

  /**
   * POST /api/v1/statistics/record-ai-performance
   */
  async recordAiPerformance(
    dto: RecordAiPerformancePayload,
  ): Promise<AiPerformanceStatDto> {
    return aiMetricsService.recordAiPerformance(dto);
  },

  /**
   * GET /api/v1/reports/templates (một trang kèm pagination meta)
   */
  async getTemplatesPage(
    params?: ReportTemplateQueryDto,
    options?: { signal?: AbortSignal },
  ): Promise<ReportTemplateListResponse> {
    const res = await apiClient.get<unknown>("/reports/templates", {
      params,
      signal: options?.signal,
    });
    return unwrapPaginated<ReportTemplateDto>(res);
  },

  /**
   * GET /api/v1/reports/templates (gom đủ các trang cho selector/catalog)
   */
  async getTemplates(options?: { signal?: AbortSignal }): Promise<ReportTemplateDto[]> {
    return collectCatalog((page, limit) =>
      this.getTemplatesPage({ page, limit }, options),
    );
  },

  /**
   * GET /api/v1/reports/templates/:id
   */
  async getTemplateById(id: string): Promise<ReportTemplateDto> {
    const res = await apiClient.get<unknown>(
      `/reports/templates/${id}`
    );
    return unwrapData<ReportTemplateDto>(res);
  },

  /**
   * POST /api/v1/reports/templates
   */
  async createTemplate(dto: CreateReportTemplateDto): Promise<ReportTemplateDto> {
    const res = await apiClient.post<unknown>(
      "/reports/templates",
      dto
    );
    return unwrapData<ReportTemplateDto>(res);
  },

  /**
   * PATCH /api/v1/reports/templates/:id
   */
  async updateTemplate(
    id: string,
    dto: UpdateReportTemplateDto,
  ): Promise<ReportTemplateDto> {
    const res = await apiClient.patch<unknown>(
      `/reports/templates/${id}`,
      dto,
    );
    return unwrapData<ReportTemplateDto>(res);
  },

  /**
   * POST /api/v1/reports/generate
   */
  async generateReport(dto: GenerateReportDto): Promise<ReportGenerationDto> {
    const payload = {
      ...dto,
      siteId: dto.siteId ?? null,
    };
    const res = await apiClient.post<unknown>(
      "/reports/generate",
      payload,
      { timeout: LONG_REQUEST_TIMEOUT_MS }
    );
    return unwrapData<ReportGenerationDto>(res);
  },

  /**
   * GET /api/v1/reports/history
   */
  async getReportHistory(
    params?: ReportHistoryQueryDto,
    options?: { signal?: AbortSignal },
  ): Promise<{ items: ReportGenerationDto[]; meta?: PaginationMeta }> {
      const res = await apiClient.get<unknown, any>(
        "/reports/history",
        { params, signal: options?.signal }
      );
      return unwrapPaginated<ReportGenerationDto>(res);
  },

  /**
   * GET /api/v1/reports/history/counts
   */
  async getHistoryCounts(
    params?: ReportHistoryCountsQueryDto,
    options?: { signal?: AbortSignal },
  ): Promise<ReportHistoryCountsDto> {
    const res = await apiClient.get<unknown>("/reports/history/counts", {
      params,
      signal: options?.signal,
    });
    return unwrapData<ReportHistoryCountsDto>(res);
  },

  /**
   * GET /api/v1/reports/:id/snapshot
   */
  async getReportSnapshot(
    id: string,
    options?: { signal?: AbortSignal; suppressToast?: boolean },
  ): Promise<AggregatedReportDataDto> {
    const res = await apiClient.get<unknown>(`/reports/${id}/snapshot`, {
      signal: options?.signal,
      ...(options?.suppressToast ? { suppressToast: true } : {}),
    } as Record<string, unknown>);
    return unwrapData<AggregatedReportDataDto>(res);
  },

  /**
   * GET /api/v1/reports/:id/download
   */
  async getReportDownloadUrl(id: string): Promise<ReportDownloadResult> {
    const res = await apiClient.get<unknown>(
      `/reports/${id}/download`
    );
    return unwrapData<ReportDownloadResult>(res);
  },

  /**
   * DELETE /api/v1/reports/templates/:id
   */
  async deleteTemplate(id: string): Promise<{ message: string }> {
    const res = await apiClient.delete<unknown, any>(
      `/reports/templates/${id}`
    );
    return { message: res?.message || "Report template deleted successfully" };
  },

  /**
   * GET /api/v1/reports/:id/content (Binary Stream)
   * Tải về nội dung file báo cáo (PDF, Excel,...) dưới dạng Blob có kèm Authorization Bearer token.
   */
  async getReportContentBlob(
    id: string,
    options?: { signal?: AbortSignal; forceRefresh?: boolean },
  ): Promise<Blob> {
    if (!options?.forceRefresh) {
      const cached = reportContentBlobCache.get(id);
      if (cached) {
        return cached;
      }
    }
    const res = await apiClient.get<Blob>(`/reports/${id}/content`, {
      responseType: "blob",
      timeout: LONG_REQUEST_TIMEOUT_MS,
      signal: options?.signal,
    });
    const blob = unwrapData<Blob>(res);
    if (blob instanceof Blob && blob.size > 0) {
      cacheReportBlob(id, blob);
    }
    return blob;
  },

  /**
   * Tải tệp báo cáo hoàn chỉnh về máy người dùng (PDF / Excel)
   * Tự động giải quyết tên tệp, phần mở rộng (lỗi JSON dạng Blob đã được apiClient chuẩn hóa).
   */
  async downloadReportFile(
    report:
      | ReportGenerationDto
      | { id: string; fileName?: string; template?: { fileType?: string } }
  ): Promise<void> {
    const blob = await this.getReportContentBlob(report.id);

    // Xác định tên tệp và phần mở rộng chuẩn
    let filename = report.fileName?.trim();
    const rawFileType = (
      ("fileType" in report ? report.fileType : undefined) ||
      report.template?.fileType ||
      ""
    ).toUpperCase();
    const ext =
      rawFileType === "EXCEL"
        ? "xlsx"
        : rawFileType === "CSV"
        ? "csv"
        : rawFileType === "JSON"
        ? "json"
        : "pdf";

    if (!filename) {
      filename = `report_${report.id.slice(0, 8)}.${ext}`;
    } else if (!filename.includes(".")) {
      filename = `${filename}.${ext}`;
    }

    downloadBlob(blob, filename);
  },

  /**
   * POST /api/v1/statistics/aggregate-daily
   */
  async aggregateDaily(payload: AggregateDailyPayload): Promise<{ message: string }> {
    const res = await apiClient.post<unknown, any>(
      "/statistics/aggregate-daily",
      payload,
      { timeout: LONG_REQUEST_TIMEOUT_MS }
    );
    return { message: res?.message || "Daily aggregation completed successfully" };
  },
};

