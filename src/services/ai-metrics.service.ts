import { apiClient, LONG_REQUEST_TIMEOUT_MS } from "@/lib/axios";
import { unwrapData, unwrapPaginated } from "@/lib/api-unwrap";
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
  RecordAiPerformanceDto,
} from "@/types";

export const aiMetricsService = {
  /**
   * GET /api/v1/statistics/ai-performance
   * Lấy tổng hợp chỉ số hiệu năng AI, độ trễ, và ma trận nhầm lẫn từ Backend
   */
  async getAiPerformance(
    params: Pick<AiPerformanceFilter, "cameraId" | "startDate" | "endDate"> = {},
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
  async getAiModelById(id: string): Promise<AiModelDto> {
    const res = await apiClient.get<unknown>(`/ai-models/${id}`);
    return unwrapData<AiModelDto>(res);
  },

  /**
   * GET /api/v1/ai-models/versions/:versionId
   * Lấy chi tiết phiên bản mô hình
   */
  async getModelVersionById(versionId: string): Promise<AiModelVersionDto> {
    const res = await apiClient.get<unknown>(
      `/ai-models/versions/${versionId}`
    );
    return unwrapData<AiModelVersionDto>(res);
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

  /**
   * POST /api/v1/statistics/record-ai-performance
   * Ghi nhận benchmark hiệu năng FPS / Latency thực tế của camera & model version
   */
  async recordAiPerformance(dto: RecordAiPerformanceDto): Promise<AiPerformanceStatDto> {
    const res = await apiClient.post<unknown>("/statistics/record-ai-performance", dto);
    return unwrapData<AiPerformanceStatDto>(res);
  },
};
