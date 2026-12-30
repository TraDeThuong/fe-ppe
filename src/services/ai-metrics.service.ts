import { apiClient, LONG_REQUEST_TIMEOUT_MS } from "@/lib/axios";
import { unwrapData, unwrapPaginated } from "@/lib/api-unwrap";
import { vietnamToday } from "@/lib/dashboard-data";
import { collectCatalog } from "@/lib/table-utils";
import type {
  AiModelDto,
  AiModelListResponse,
  AiModelQueryDto,
  AiModelVersionDto,
  AiPerformanceDto,
  AiPerformanceFilter,
  AiPerformanceResponse,
  AiPerformanceStatDto,
  CreateAiModelDto,
  CreateAiModelVersionDto,
  RecordAiPerformancePayload,
} from "@/types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidUuid(value?: string | null): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

function isValidCalendarDateStr(value: string): boolean {
  if (!DATE_YYYY_MM_DD_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function buildRecordAiPerformancePayload(
  dto: RecordAiPerformancePayload,
): RecordAiPerformancePayload {
  const cameraId = typeof dto.cameraId === "string" ? dto.cameraId.trim() : "";
  if (!isValidUuid(cameraId)) {
    throw new Error("cameraId must be a valid UUID");
  }

  if (typeof dto.fps !== "number" || !Number.isFinite(dto.fps) || dto.fps <= 0) {
    throw new Error("fps must be a positive number");
  }

  if (
    typeof dto.latencyMs !== "number" ||
    !Number.isFinite(dto.latencyMs) ||
    dto.latencyMs <= 0
  ) {
    throw new Error("latencyMs must be a positive number");
  }

  const rawStatDate = typeof dto.statDate === "string" ? dto.statDate.trim() : "";
  const statDate = rawStatDate || vietnamToday();
  if (!isValidCalendarDateStr(statDate)) {
    throw new Error("statDate must be a valid YYYY-MM-DD calendar date");
  }

  const fps = Math.min(240, Math.max(0.01, Number(dto.fps.toFixed(2))));
  const latencyMs = Math.min(10_000, Math.max(0.01, Number(dto.latencyMs.toFixed(2))));
  const frameCount =
    typeof dto.frameCount === "number" && Number.isFinite(dto.frameCount)
      ? Math.min(1_000_000, Math.max(1, Math.round(dto.frameCount)))
      : 1;

  const payload: RecordAiPerformancePayload = {
    cameraId,
    statDate,
    fps,
    latencyMs,
    frameCount,
  };

  if (isValidUuid(dto.modelVersionId)) {
    payload.modelVersionId = dto.modelVersionId.trim();
  }

  if (
    typeof dto.p95LatencyMs === "number" &&
    Number.isFinite(dto.p95LatencyMs) &&
    dto.p95LatencyMs >= 0
  ) {
    payload.p95LatencyMs = Math.min(60_000, Number(dto.p95LatencyMs.toFixed(2)));
  }

  if (
    typeof dto.e2eAlertLatencyMs === "number" &&
    Number.isFinite(dto.e2eAlertLatencyMs) &&
    dto.e2eAlertLatencyMs >= 0
  ) {
    payload.e2eAlertLatencyMs = Math.min(60_000, Number(dto.e2eAlertLatencyMs.toFixed(2)));
  }

  return payload;
}

export const aiMetricsService = {
  /**
   * GET /api/v1/statistics/ai-performance
   * Lấy tổng hợp chỉ số hiệu năng AI, độ trễ, và ma trận nhầm lẫn từ Backend
   */
  async getAiPerformance(
    params: Pick<
      AiPerformanceFilter,
      "siteId" | "cameraId" | "modelId" | "modelVersionId" | "startDate" | "endDate"
    > = {},
    signal?: AbortSignal,
  ): Promise<AiPerformanceResponse> {
    const response = await apiClient.get<unknown>("/statistics/ai-performance", {
      params,
      signal,
    });
    const data = unwrapData<unknown>(response);
    if (Array.isArray(data)) {
      return { kind: "rows", rows: data as AiPerformanceStatDto[] };
    }
    if (data && typeof data === "object" && ("mAP50" in data || "latencyHistory" in data)) {
      return { kind: "summary", summary: data as AiPerformanceDto };
    }
    throw new Error("Unexpected AI performance response");
  },

  /**
   * POST /api/v1/statistics/record-ai-performance
   * Ghi nhận snapshot hiệu năng suy luận AI (FPS, Latency, frameCount) theo camera & ngày.
   */
  async recordAiPerformance(
    dto: RecordAiPerformancePayload,
  ): Promise<AiPerformanceStatDto> {
    const payload = buildRecordAiPerformancePayload(dto);
    const res = await apiClient.post<unknown>(
      "/statistics/record-ai-performance",
      payload,
    );
    return unwrapData<AiPerformanceStatDto>(res);
  },

  /**
   * GET /api/v1/ai-models/active-version
   * Lấy phiên bản được chọn trong Registry
   */
  async getActiveModelVersion(options?: { signal?: AbortSignal; strict?: boolean }): Promise<AiModelVersionDto | null> {
    try {
      const res = await apiClient.get<unknown>(
        "/ai-models/active-version", { signal: options?.signal }
      );
      const data = unwrapData<AiModelVersionDto>(res);
      return data || null;
    } catch (error) {
      if (options?.strict) throw error;
      return null;
    }
  },

  /**
   * GET /api/v1/ai-models (một trang kèm pagination meta)
   * Hỗ trợ truyền `page`, `limit` theo listPaginationQuerySchema của reporting-service.
   */
  async getAiModelsPage(
    params?: AiModelQueryDto,
    options?: { signal?: AbortSignal },
  ): Promise<AiModelListResponse> {
    const res = await apiClient.get<unknown>("/ai-models", {
      params,
      signal: options?.signal,
    });
    return unwrapPaginated<AiModelDto>(res);
  },

  /**
   * GET /api/v1/ai-models
   * Lấy toàn bộ các dòng mô hình AI đã đăng ký (gom đủ các trang từ pagination meta)
   */
  async getAiModels(options?: { signal?: AbortSignal; strict?: boolean }): Promise<AiModelDto[]> {
    try {
      return await collectCatalog((page, limit) =>
        this.getAiModelsPage({ page, limit }, { signal: options?.signal }),
      );
    } catch (error) {
      if (options?.strict) throw error;
      return [];
    }
  },

  /**
   * GET /api/v1/ai-models/:id
   * Lấy chi tiết mô hình AI kèm tất cả phiên bản
   */
  async getAiModelById(id: string, options?: { signal?: AbortSignal }): Promise<AiModelDto> {
    const res = await apiClient.get<unknown>(`/ai-models/${id}`, {
      signal: options?.signal,
    });
    return unwrapData<AiModelDto>(res);
  },

  /**
   * POST /api/v1/ai-models
   * Đăng ký mô hình AI mới
   */
  async createAiModel(dto: CreateAiModelDto): Promise<AiModelDto> {
    const res = await apiClient.post<unknown>("/ai-models", dto);
    return unwrapData<AiModelDto>(res);
  },

  /**
   * POST /api/v1/ai-models/:id/versions
   * Đăng ký phiên bản trọng số mới cho mô hình
   */
  async createAiModelVersion(
    modelId: string,
    dto: CreateAiModelVersionDto
  ): Promise<AiModelVersionDto> {
    const res = await apiClient.post<unknown>(
      `/ai-models/${modelId}/versions`,
      dto
    );
    return unwrapData<AiModelVersionDto>(res);
  },

  async updateAiModelVersionCapabilities(
    modelId: string,
    versionId: string,
    capabilities: import("@/types/rule-catalog.types").ModelCapabilityManifest,
  ): Promise<AiModelVersionDto> {
    const res = await apiClient.patch<unknown>(
      `/ai-models/${modelId}/versions/${versionId}/capabilities`,
      { capabilities },
    );
    return unwrapData<AiModelVersionDto>(res);
  },

  /**
   * PATCH /api/v1/ai-models/:id/versions/:versionId/deploy
   * Cập nhật phiên bản được chọn trong Registry.
   * BE chờ đồng bộ nóng sang AI Service (10s × 2 lần thử, xấu nhất ~20s) trong cùng request,
   * nên không dùng timeout mặc định 15s của apiClient để tránh FE tự huỷ khi DB đã DEPLOYED.
   */
  async deployModelVersion(
    modelId: string,
    versionId: string
  ): Promise<AiModelVersionDto> {
    const res = await apiClient.patch<unknown>(
      `/ai-models/${modelId}/versions/${versionId}/deploy`,
      undefined,
      { timeout: LONG_REQUEST_TIMEOUT_MS }
    );
    return unwrapData<AiModelVersionDto>(res);
  },
};
