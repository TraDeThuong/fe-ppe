import axios from "axios";
import { apiClient, LONG_REQUEST_TIMEOUT_MS } from "@/lib/axios";
import { unwrapArray, unwrapData, unwrapPaginated } from "@/lib/api-unwrap";
import type { StatusCountsSupportedFilters } from "@/lib/incident-counts";
import type {
  BatchAssignIncidentsResult,
  BatchCloseIncidentsResult,
  BatchDeleteEvidencesResult,
  BatchResolveIncidentsResult,
  SharedResolutionEvidencePayload,
  ChecksumVerifyResult,
  CloseIncidentPayload,
  CreateAssignmentPayload,
  CreateEvidencePayload,
  CreateIncidentPayload,
  EvidenceAccessLogItem,
  EvidenceAccessLogQuery,
  EvidenceFilterParams,
  EvidenceItem,
  EvidenceQueryParams,
  EvidenceSummary,
  EvidenceType,
  EvidenceUploadUrlResponse,
  ExportYoloDatasetPayload,
  ExportYoloDatasetResponse,
  FeedbackDatasetItem,
  FeedbackDatasetPaginationMeta,
  FeedbackDatasetQueryParams,
  IncidentAnalyticsSummary,
  IncidentAnalyticsSummaryQuery,
  IncidentAssignmentItem,
  IncidentCommentItem,
  IncidentItem,
  IncidentQueryParams,
  IncidentStatusCounts,
  PaginationMeta,
  RequestEvidenceUploadUrlPayload,
  ResolveIncidentPayload,
  ResolutionAction,
  ReviewIncidentPayload,
  UpdateIncidentPayload,
} from "@/types";

/** Số mẫu mỗi trang khi xuất feedback dataset (BE giới hạn `limit` tối đa 100). */
export const FEEDBACK_EXPORT_PAGE_SIZE = 100;
/** Số trang tối đa gom cho một lần xuất. */
export const FEEDBACK_EXPORT_MAX_PAGES = 10;
/** Trần số mẫu trong một tệp xuất; vượt trần thì tệp chỉ gồm các mẫu mới nhất. */
export const FEEDBACK_EXPORT_MAX_SAMPLES = FEEDBACK_EXPORT_PAGE_SIZE * FEEDBACK_EXPORT_MAX_PAGES;

const MAX_DELETED_INCIDENT_TRACK = 500;
const deletedIncidentRegistry = new Set<string>();
const deletedIncidentListeners = new Set<() => void>();

export function markIncidentDeletedLocally(id: string): void {
  const normalized = id.trim();
  if (!normalized) return;
  if (!deletedIncidentRegistry.has(normalized)) {
    if (deletedIncidentRegistry.size >= MAX_DELETED_INCIDENT_TRACK) {
      const oldest = deletedIncidentRegistry.values().next().value;
      if (oldest !== undefined) deletedIncidentRegistry.delete(oldest);
    }
    deletedIncidentRegistry.add(normalized);
  }
  for (const listener of deletedIncidentListeners) {
    listener();
  }
}

export function isIncidentDeletedLocally(id: string): boolean {
  return deletedIncidentRegistry.has(id.trim());
}

export function subscribeDeletedIncidents(listener: () => void): () => void {
  deletedIncidentListeners.add(listener);
  return () => {
    deletedIncidentListeners.delete(listener);
  };
}

export function clearDeletedIncidentsRegistryForTests(): void {
  deletedIncidentRegistry.clear();
}

function serializeCameraIdsParam(
  cameraIds?: string[] | string,
): { empty: true } | { empty: false; value?: string } {
  if (cameraIds === undefined) return { empty: false, value: undefined };
  if (Array.isArray(cameraIds)) {
    const cleaned = cameraIds.map((id) => id.trim()).filter(Boolean);
    if (cleaned.length === 0) return { empty: true };
    return { empty: false, value: cleaned.join(",") };
  }
  const trimmed = cameraIds.trim();
  return { empty: false, value: trimmed || undefined };
}

function emptyAnalyticsSummary(): IncidentAnalyticsSummary {
  const zeroSeverity = { count: 0, resolved: 0, actualMttrMinutes: 0 };
  return {
    totalIncidents: 0,
    openIncidents: 0,
    resolvedIncidents: 0,
    trueViolations: 0,
    falseAlarms: 0,
    meanTimeToResolveHours: 0,
    severityBreakdown: {
      CRITICAL: { ...zeroSeverity },
      HIGH: { ...zeroSeverity },
      MEDIUM: { ...zeroSeverity },
      LOW: { ...zeroSeverity },
    },
    byViolationType: [],
    byCamera: [],
    byDate: [],
    byHour: [],
    dailyRollupRows: [],
  };
}

export const incidentService = {
  /**
   * GET /api/v1/incidents
   * Lấy danh sách sự cố an toàn có bộ lọc và phân trang.
   */
  async getIncidents(
    params?: IncidentQueryParams,
    options?: { signal?: AbortSignal; suppressToast?: boolean },
  ): Promise<{ items: IncidentItem[]; meta?: PaginationMeta }> {
    const camIds = serializeCameraIdsParam(params?.cameraIds);
    const idsParam = serializeCameraIdsParam(params?.ids);
    if (camIds.empty || idsParam.empty) {
      const page = params?.page ?? 1;
      const limit = params?.limit ?? 20;
      return {
        items: [],
        meta: { page, limit, total: 0, totalPages: 0 },
      };
    }

    let sanitizedParams: Record<string, unknown> | undefined;
    if (params) {
      const { zoneId: _ignoredZoneId, cameraIds: _rawCamIds, ids: _rawIds, ...rest } = params;
      sanitizedParams = {
        ...rest,
        ...(camIds.value ? { cameraIds: camIds.value } : {}),
        ...(idsParam.value ? { ids: idsParam.value } : {}),
      };
    }

    const res = await apiClient.get<unknown, any>("/incidents", {
      params: sanitizedParams,
      signal: options?.signal,
      ...(options?.suppressToast ? { suppressToast: true } : {}),
    } as Record<string, unknown>);
    return unwrapPaginated<IncidentItem>(res);
  },

  /**
   * POST /api/v1/incidents
   * Tạo mới một sự cố an toàn lao động PPE.
   */
  async createIncident(payload: CreateIncidentPayload): Promise<IncidentItem> {
    const res = await apiClient.post<unknown>("/incidents", payload);
    return unwrapData<IncidentItem>(res);
  },

  /**
   * GET /api/v1/incidents/:id
   * Lấy chi tiết sự cố kèm bằng chứng hình ảnh và nhật ký phân công.
   */
  async getIncidentById(
    id: string,
    options?: { signal?: AbortSignal; suppressToast?: boolean },
  ): Promise<IncidentItem> {
    const res = await apiClient.get<unknown>(`/incidents/${id}`, {
      signal: options?.signal,
      ...(options?.suppressToast ? { suppressToast: true } : {}),
    } as Record<string, unknown>);
    return unwrapData<IncidentItem>(res);
  },

  /**
   * POST /api/v1/incidents/:id/review
   * Thẩm duyệt sự cố: Xác nhận (CONFIRMED) hoặc Bác bỏ (DISMISSED).
   */
  async reviewIncident(id: string, payload: ReviewIncidentPayload): Promise<IncidentItem> {
    const res = await apiClient.post<unknown>(
      `/incidents/${id}/review`,
      payload,
    );
    return unwrapData<IncidentItem>(res);
  },

  /**
   * POST /api/v1/incidents/batch-review
   * Duyệt hoặc bác bỏ hàng loạt sự cố đang chờ thẩm duyệt.
   */
  async batchReviewIncidents(payload: {
    ids: string[];
    action: "CONFIRM" | "REJECT";
    resolutionNote?: string;
  }): Promise<{
    total: number;
    updatedCount: number;
    action: "CONFIRM" | "REJECT";
    newStatus: string;
    updatedIds: string[];
  }> {
    const res = await apiClient.post<unknown>("/incidents/batch-review", payload, {
      timeout: LONG_REQUEST_TIMEOUT_MS,
    });
    return unwrapData(res);
  },

  /**
   * POST /api/v1/incidents/batch-assign (tối đa 100 id, cần PPE_INCIDENT_MANAGE).
   * BE kiểm tra người nhận thuộc công trường của từng sự cố và tự gửi 1 thông báo giao việc.
   * Không tự hiện toast: nơi gọi cần phân biệt 404 (BE chưa triển khai) để chuyển sang luồng cũ.
   */
  async batchAssignIncidents(payload: {
    ids: string[];
    assignedTo: string;
    note?: string;
  }): Promise<BatchAssignIncidentsResult> {
    const res = await apiClient.post<unknown>("/incidents/batch-assign", payload, {
      suppressToast: true,
      timeout: LONG_REQUEST_TIMEOUT_MS,
    } as Record<string, unknown>);
    return unwrapData(res);
  },

  /**
   * POST /api/v1/incidents/batch-resolve (tối đa 100 id, cần PPE_INCIDENT_UPDATE).
   * `sharedEvidence` gắn cùng 1 tệp đã tải lên cho mọi sự cố (storageKey phải cùng công trường).
   */
  async batchResolveIncidents(payload: {
    ids: string[];
    resolutionNote: string;
    resolutionAction?: ResolutionAction;
    sharedEvidence?: SharedResolutionEvidencePayload;
  }): Promise<BatchResolveIncidentsResult> {
    const res = await apiClient.post<unknown>("/incidents/batch-resolve", payload, {
      suppressToast: true,
      timeout: LONG_REQUEST_TIMEOUT_MS,
    } as Record<string, unknown>);
    return unwrapData(res);
  },

  /**
   * POST /api/v1/incidents/batch-close (tối đa 100 id, cần PPE_INCIDENT_MANAGE).
   */
  async batchCloseIncidents(payload: {
    ids: string[];
    closeNote?: string;
  }): Promise<BatchCloseIncidentsResult> {
    const res = await apiClient.post<unknown>("/incidents/batch-close", payload, {
      suppressToast: true,
      timeout: LONG_REQUEST_TIMEOUT_MS,
    } as Record<string, unknown>);
    return unwrapData(res);
  },

  /**
   * GET /api/v1/incidents/status-counts
   * Đếm nhanh số lượng sự cố theo trạng thái/mức độ cho Dashboard KPI.
   */
  async getStatusCounts(
    params?: StatusCountsSupportedFilters & {
      startDate?: string;
      endDate?: string;
    },
    options?: { signal?: AbortSignal; suppressToast?: boolean },
  ): Promise<IncidentStatusCounts> {
    const camIds = serializeCameraIdsParam(params?.cameraIds);
    if (camIds.empty) {
      return {
        total: 0,
        pendingReview: 0,
        confirmed: 0,
        critical: 0,
        resolved: 0,
        closed: 0,
        dismissed: 0,
        bySeverity: {},
        byViolationType: {},
        remediated: 0,
        falseAlarms: 0,
      };
    }

    // BE chỉ áp dụng site / camera / khoảng ngày; tham số khác bị bỏ qua lặng lẽ nên không gửi.
    // Bộ đếm theo đủ bộ lọc danh sách nằm ở `fetchFilteredStatusCounts` (src/lib/incident-counts.ts).
    let sanitizedParams: Record<string, unknown> | undefined;
    if (params) {
      const supported = {
        siteId: params.siteId || undefined,
        cameraId: params.cameraId || undefined,
        cameraIds: camIds.value,
        fromDate: params.fromDate || undefined,
        toDate: params.toDate || undefined,
        startDate: params.startDate || undefined,
        endDate: params.endDate || undefined,
      };
      sanitizedParams = Object.fromEntries(
        Object.entries(supported).filter(([, value]) => value !== undefined),
      );
    }

    const res = await apiClient.get<unknown>("/incidents/status-counts", {
      params: sanitizedParams,
      signal: options?.signal,
      ...(options?.suppressToast ? { suppressToast: true } : {}),
    } as Record<string, unknown>);
    const data = unwrapData<IncidentStatusCounts>(res);
    const requiredCounts = ["total", "pendingReview", "confirmed", "critical", "resolved", "closed", "dismissed"] as const;
    if (!data ||
        requiredCounts.some((key) => !Number.isSafeInteger(data[key]) || data[key] < 0) ||
        data.resolved > data.total ||
        data.closed > data.total ||
        data.dismissed > data.total) {
      throw new Error("Invalid incident status counts");
    }
    return data;
  },

  /**
   * GET /api/v1/incidents/analytics-summary
   * Tổng hợp phân tích sự cố (KPI, phân bổ mức độ, loại vi phạm, camera, ngày, giờ) trong 1 truy vấn.
   */
  async getAnalyticsSummary(
    params?: IncidentAnalyticsSummaryQuery,
    options?: { signal?: AbortSignal; suppressToast?: boolean },
  ): Promise<IncidentAnalyticsSummary> {
    const camIds = serializeCameraIdsParam(params?.cameraIds);
    if (camIds.empty) {
      return emptyAnalyticsSummary();
    }

    let sanitizedParams: Record<string, unknown> | undefined;
    if (params) {
      const supported = {
        siteId: params.siteId || undefined,
        cameraId: params.cameraId || undefined,
        cameraIds: camIds.value,
        fromDate: params.fromDate || undefined,
        toDate: params.toDate || undefined,
        startDate: params.startDate || undefined,
        endDate: params.endDate || undefined,
      };
      sanitizedParams = Object.fromEntries(
        Object.entries(supported).filter(([, value]) => value !== undefined),
      );
    }

    const res = await apiClient.get<unknown>("/incidents/analytics-summary", {
      params: sanitizedParams,
      signal: options?.signal,
      ...(options?.suppressToast ? { suppressToast: true } : {}),
    } as Record<string, unknown>);
    const data = unwrapData<IncidentAnalyticsSummary>(res);
    if (!data || typeof data !== "object" || !data.severityBreakdown) {
      throw new Error("Invalid incident analytics summary");
    }
    return data;
  },

  /**
   * GET /api/v1/incidents/feedback-dataset
   * Truy xuất dữ liệu phản hồi Human Review (TRUE_VIOLATION / FALSE_ALARM) phục vụ cải tiến AI (D08).
   */
  async getFeedbackDataset(
    params?: FeedbackDatasetQueryParams,
    options?: { signal?: AbortSignal; suppressToast?: boolean },
  ): Promise<{ items: FeedbackDatasetItem[]; meta?: FeedbackDatasetPaginationMeta }> {
    const camIds = serializeCameraIdsParam(params?.cameraIds);
    if (camIds.empty) {
      return {
        items: [],
        meta: {
          page: params?.page ?? 1,
          limit: params?.limit ?? 50,
          total: 0,
          totalPages: 0,
          rawFrameCount: 0,
          missingRawFrameCount: 0,
        },
      };
    }

    let sanitizedParams: Record<string, unknown> | undefined;
    if (params) {
      const { cameraIds: _rawCamIds, ...rest } = params;
      sanitizedParams = {
        ...rest,
        ...(camIds.value ? { cameraIds: camIds.value } : {}),
      };
    }

    const res = await apiClient.get<unknown>("/incidents/feedback-dataset", {
      params: sanitizedParams,
      signal: options?.signal,
      ...(options?.suppressToast ? { suppressToast: true } : {}),
    } as Record<string, unknown>);
    return unwrapPaginated<FeedbackDatasetItem>(res) as {
      items: FeedbackDatasetItem[];
      meta?: FeedbackDatasetPaginationMeta;
    };
  },

  /**
   * POST /api/v1/incidents/feedback-dataset/export-yolo
   * Đóng gói YOLO Dataset ZIP từ ảnh gốc raw_frame đã thẩm duyệt, lưu vào bucket ppe-datasets/exports/.
   */
  async exportYoloDataset(
    payload: ExportYoloDatasetPayload,
  ): Promise<ExportYoloDatasetResponse> {
    const res = await apiClient.post<unknown>(
      "/incidents/feedback-dataset/export-yolo",
      payload,
      { timeout: LONG_REQUEST_TIMEOUT_MS },
    );
    return unwrapData<ExportYoloDatasetResponse>(res);
  },

  /**
   * Gom tối đa `maxPages` (mặc định 10 trang x 100 = 1.000 mẫu) từ /incidents/feedback-dataset
   * để xuất tệp JSON / CSV phục vụ huấn luyện lại mô hình AI.
   */
  async exportFeedbackDatasetAll(
    params?: Omit<FeedbackDatasetQueryParams, "page" | "limit">,
    options?: { maxPages?: number; signal?: AbortSignal },
  ): Promise<{ items: FeedbackDatasetItem[]; total: number }> {
    const limit = FEEDBACK_EXPORT_PAGE_SIZE;
    const maxPages = Math.max(1, Math.min(20, options?.maxPages ?? FEEDBACK_EXPORT_MAX_PAGES));
    const first = await incidentService.getFeedbackDataset(
      { ...params, page: 1, limit },
      { signal: options?.signal },
    );
    const collected: FeedbackDatasetItem[] = [...first.items];
    const total = first.meta?.total ?? collected.length;
    const totalPages = Math.min(first.meta?.totalPages ?? 1, maxPages);

    for (let page = 2; page <= totalPages; page += 1) {
      if (options?.signal?.aborted) break;
      const next = await incidentService.getFeedbackDataset(
        { ...params, page, limit },
        { signal: options?.signal, suppressToast: true },
      );
      collected.push(...next.items);
    }

    return { items: collected, total };
  },

  /**
   * POST /api/v1/incidents/:id/resolve
   * Đánh dấu sự cố đã được khắc phục tại hiện trường.
   */
  async resolveIncident(id: string, payload: ResolveIncidentPayload): Promise<IncidentItem> {
    const res = await apiClient.post<unknown>(
      `/incidents/${id}/resolve`,
      {
        resolutionNote: payload.resolutionNote,
        ...(payload.resolutionAction ? { resolutionAction: payload.resolutionAction } : {}),
      },
    );
    return unwrapData<IncidentItem>(res);
  },

  /**
   * POST /api/v1/incidents/:id/close
   * Nghiệm thu và đóng hoàn tất hồ sơ sự cố.
   */
  async closeIncident(id: string, payload?: CloseIncidentPayload): Promise<IncidentItem> {
    const res = await apiClient.post<unknown>(
      `/incidents/${id}/close`,
      payload || {},
    );
    return unwrapData<IncidentItem>(res);
  },

  /**
   * GET /api/v1/incidents/:id/assignments
   * Lấy lịch sử phân công cán bộ xử lý sự cố.
   */
  async getAssignments(
    id: string,
    options?: { signal?: AbortSignal; suppressToast?: boolean },
  ): Promise<IncidentAssignmentItem[]> {
    const res = await apiClient.get<unknown>(`/incidents/${id}/assignments`, {
      signal: options?.signal,
      ...(options?.suppressToast ? { suppressToast: true } : {}),
    } as Record<string, unknown>);
    return unwrapArray<IncidentAssignmentItem>(res);
  },

  /**
   * POST /api/v1/incidents/:id/assignments
   * Phân công cán bộ an toàn điều phối hiện trường.
   */
  async assignOfficer(
    id: string,
    payload: CreateAssignmentPayload,
  ): Promise<IncidentAssignmentItem> {
    const note = payload.note?.trim();
    const finalPayload = {
      assignedTo: payload.assignedTo || payload.assignedToUserId,
      ...(note ? { note } : {}),
    };
    const res = await apiClient.post<unknown>(
      `/incidents/${id}/assignments`,
      finalPayload,
    );
    return unwrapData<IncidentAssignmentItem>(res);
  },

  /**
   * GET /api/v1/incidents/:id/comments
   * Lấy danh sách trao đổi bình luận nội bộ.
   */
  async getComments(id: string): Promise<IncidentCommentItem[]> {
    const res = await apiClient.get<unknown>(
      `/incidents/${id}/comments`,
    );
    return unwrapArray<IncidentCommentItem>(res);
  },

  /**
   * POST /api/v1/incidents/:id/comments
   * Gửi bình luận trao đổi hiện trường.
   */
  async addComment(id: string, comment: string): Promise<IncidentCommentItem> {
    const res = await apiClient.post<unknown>(
      `/incidents/${id}/comments`,
      { comment },
    );
    return unwrapData<IncidentCommentItem>(res);
  },

  /**
   * GET /api/v1/evidences/:id
   * Lấy thông tin chi tiết một tệp bằng chứng số.
   */
  async getEvidenceById(evidenceId: string): Promise<EvidenceItem> {
    const res = await apiClient.get<unknown>(`/evidences/${evidenceId}`);
    return unwrapData<EvidenceItem>(res);
  },

  /**
   * GET /api/v1/evidences/:id/download-url
   * Lấy link presigned tải ảnh bằng chứng gốc từ MinIO (hỗ trợ action VIEW | DOWNLOAD).
   */
  async getEvidenceDownloadUrl(
    evidenceId: string,
    params?: { action?: "VIEW" | "DOWNLOAD"; expiresInSeconds?: number },
    options?: { signal?: AbortSignal; suppressToast?: boolean },
  ): Promise<{ downloadUrl: string; expiresInSeconds?: number; expiresIn?: number; fileName?: string; mimeType?: string }> {
    const res = await apiClient.get<unknown>(
      `/evidences/${evidenceId}/download-url`,
      { params, ...options },
    );
    return unwrapData<{ downloadUrl: string; expiresInSeconds?: number; expiresIn?: number; fileName?: string; mimeType?: string }>(res);
  },

  /**
   * PUT <presignedEvidenceUploadUrl>
   */
  async uploadEvidenceToPresignedUrl(uploadUrl: string, file: File): Promise<void> {
    await axios.put(uploadUrl, file, {
      headers: { "Content-Type": file.type || "application/octet-stream" },
    });
  },

  /**
   * GET /api/v1/evidences/:id/verify-checksum
   * Giám định tính toàn vẹn mã băm SHA-256 chống can thiệp bằng chứng.
   */
  async verifyEvidenceIntegrity(evidenceId: string): Promise<ChecksumVerifyResult> {
    const res = await apiClient.get<unknown>(
      `/evidences/${evidenceId}/verify-checksum`,
    );
    return unwrapData<ChecksumVerifyResult>(res);
  },

  /**
   * GET /api/v1/evidences/:id/access-logs
   * Truy xuất nhật ký truy cập bằng chứng số (Chain of Custody: VIEW, DOWNLOAD, VERIFY, DELETE).
   */
  async getEvidenceAccessLogs(
    evidenceId: string,
    params?: EvidenceAccessLogQuery,
    options?: { signal?: AbortSignal; suppressToast?: boolean },
  ): Promise<{ items: EvidenceAccessLogItem[]; meta?: PaginationMeta }> {
    const res = await apiClient.get<unknown>(`/evidences/${evidenceId}/access-logs`, {
      params,
      signal: options?.signal,
      ...(options?.suppressToast ? { suppressToast: true } : {}),
    } as Record<string, unknown>);
    return unwrapPaginated<EvidenceAccessLogItem>(res);
  },

  /**
   * DELETE /api/v1/incidents/:id
   * Xóa hồ sơ sự cố.
   */
  async deleteIncident(id: string): Promise<{ message: string }> {
    const res = await apiClient.delete<unknown, any>(
      `/incidents/${id}`,
    );
    markIncidentDeletedLocally(id);
    return { message: res?.message || "Incident deleted successfully" };
  },

  /**
   * PUT /api/v1/incidents/:id
   * Cập nhật thông tin phân loại, mức độ hoặc mô tả sự cố.
   */
  async updateIncident(
    id: string,
    payload: UpdateIncidentPayload,
  ): Promise<IncidentItem> {
    const res = await apiClient.put<unknown>(`/incidents/${id}`, payload);
    return unwrapData<IncidentItem>(res);
  },

  /**
   * POST /api/v1/incidents/:id/evidences
   * Thêm bằng chứng số mới (ảnh chụp / video clip) vào sự cố.
   */
  async addEvidence(
    incidentId: string,
    payload: CreateEvidencePayload,
  ): Promise<EvidenceItem> {
    const res = await apiClient.post<unknown>(
      `/incidents/${incidentId}/evidences`,
      payload,
    );
    return unwrapData<EvidenceItem>(res);
  },

  /**
   * POST /api/v1/evidences/upload-url
   * Lấy presigned URL để tải lên tệp bằng chứng trực tiếp lên MinIO.
   */
  async requestEvidenceUploadUrl(
    payload: RequestEvidenceUploadUrlPayload,
  ): Promise<EvidenceUploadUrlResponse> {
    const res = await apiClient.post<unknown>(
      "/evidences/upload-url",
      payload,
    );
    return unwrapData<EvidenceUploadUrlResponse>(res);
  },

  /**
   * GET /api/v1/evidences
   * Lấy danh sách toàn bộ bằng chứng số có lọc và phân trang.
   */
  async getAllEvidences(
    params?: EvidenceQueryParams,
  ): Promise<{ items: EvidenceItem[]; meta?: PaginationMeta }> {
    const res = await apiClient.get<unknown>("/evidences", { params });
    return unwrapPaginated<EvidenceItem>(res);
  },

  /**
   * GET /api/v1/evidences/summary
   * Tổng hợp toàn kho (tổng số, theo loại, dung lượng, số tệp có SHA-256) theo đúng bộ lọc server-side.
   */
  async getEvidencesSummary(params?: EvidenceFilterParams): Promise<EvidenceSummary> {
    const res = await apiClient.get<unknown>("/evidences/summary", { params });
    const data = unwrapData<Partial<EvidenceSummary> | null>(res) ?? {};
    const toNum = (v: unknown) => {
      const n = Number(v ?? 0);
      return Number.isFinite(n) && n > 0 ? n : 0;
    };
    const byType: Record<string, number> = {};
    for (const [k, v] of Object.entries(data.byType ?? {})) byType[k] = toNum(v);
    return {
      total: toNum(data.total),
      byType,
      totalBytes: toNum(data.totalBytes),
      withChecksumCount: toNum(data.withChecksumCount),
    };
  },

  /**
   * POST /api/v1/evidences/batch-delete
   * Xóa hàng loạt tối đa 100 bằng chứng/lần. BE bỏ qua (skippedIds) bằng chứng không tồn tại,
   * ngoài phạm vi công trường hoặc thuộc sự cố đã CLOSED.
   */
  async batchDeleteEvidences(ids: string[]): Promise<BatchDeleteEvidencesResult> {
    const res = await apiClient.post<unknown>("/evidences/batch-delete", { ids }, {
      timeout: LONG_REQUEST_TIMEOUT_MS,
    });
    const data = unwrapData<Partial<BatchDeleteEvidencesResult> | null>(res) ?? {};
    const deletedIds = Array.isArray(data.deletedIds) ? data.deletedIds : [];
    const skippedIds = Array.isArray(data.skippedIds) ? data.skippedIds : [];
    return {
      total: Number(data.total ?? ids.length) || ids.length,
      deletedCount: Number(data.deletedCount ?? deletedIds.length) || deletedIds.length,
      deletedIds,
      skippedIds,
    };
  },

  /**
   * DELETE /api/v1/evidences/:id
   * Xóa một tệp bằng chứng số khỏi hệ thống.
   */
  async deleteEvidence(evidenceId: string): Promise<{ message: string }> {
    const res = await apiClient.delete<unknown, any>(
      `/evidences/${evidenceId}`,
    );
    return { message: res?.message || "Evidence deleted successfully" };
  },

  /**
   * POST /api/v1/evidences/direct-upload
   * Tải tệp bằng chứng thực tế lên Object Storage (MinIO) và liên kết trực tiếp vào sự cố.
   */
  async uploadEvidenceDirect(data: {
    incidentId: string;
    cameraId: string;
    evidenceType?: EvidenceType | string;
    file: File | Blob;
    fileName?: string;
    aiDetections?: Record<string, unknown>;
  }): Promise<EvidenceItem> {
    const formData = new FormData();
    formData.append("incidentId", data.incidentId);
    formData.append("cameraId", data.cameraId);
    formData.append("evidenceType", data.evidenceType || "SNAPSHOT");
    if (data.aiDetections) {
      formData.append("aiDetections", JSON.stringify(data.aiDetections));
    }
    const finalFile =
      data.file instanceof File
        ? data.file
        : new File(
            [data.file],
            data.fileName || `evidence_${Date.now()}.jpg`,
            { type: "image/jpeg" },
          );
    formData.append("file", finalFile);

    const res = await apiClient.post<unknown>("/evidences/direct-upload", formData, {
      timeout: LONG_REQUEST_TIMEOUT_MS,
      headers: { "Content-Type": "multipart/form-data" },
    });
    return unwrapData<EvidenceItem>(res);
  },
};
