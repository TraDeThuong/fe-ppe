import { apiClient } from "@/lib/axios";
import { unwrapArray, unwrapData, unwrapPaginated } from "@/lib/api-unwrap";
import type {
  CameraAuditLogItem,
  CameraConfigItem,
  CameraHealthLogItem,
  CameraItem,
  CameraQueryParams,
  CameraSiteCountItem,
  CameraStatusCountsItem,
  CameraStreamItem,
  CreateCameraPayload,
  CreateCameraStreamPayload,
  PaginationMeta,
  PingCameraResult,
  ResetCameraConfigResponse,
  UpdateCameraConfigPayload,
  UpdateCameraPayload,
  UpdateCameraStreamPayload,
} from "@/types";

export const cameraService = {
  /**
   * GET /api/v1/cameras
   * Lấy danh sách camera theo bộ lọc (site, zone, status, search).
   */
  async getCameras(
    params?: CameraQueryParams,
    options?: { signal?: AbortSignal },
  ): Promise<{ items: CameraItem[]; meta?: PaginationMeta }> {
    const res = await apiClient.get<unknown>("/cameras", {
      params,
      signal: options?.signal,
    });
    return unwrapPaginated<CameraItem>(res);
  },

  /**
   * GET /api/v1/cameras/:id
   * Lấy thông tin chi tiết camera kèm cấu hình và danh sách luồng stream.
   */
  async getCameraById(id: string): Promise<CameraItem> {
    const res = await apiClient.get<unknown, any>(`/cameras/${id}`);
    return unwrapData<CameraItem>(res);
  },

  /**
   * POST /api/v1/cameras
   * Thêm mới camera vào hệ thống.
   */
  async createCamera(payload: CreateCameraPayload): Promise<CameraItem> {
    const res = await apiClient.post<unknown, any>("/cameras", payload);
    return unwrapData<CameraItem>(res);
  },

  /**
   * PUT /api/v1/cameras/:id
   * Cập nhật thông tin camera (tên, luồng RTSP, vị trí...).
   */
  async updateCamera(id: string, payload: UpdateCameraPayload): Promise<CameraItem> {
    const res = await apiClient.put<unknown, any>(`/cameras/${id}`, payload);
    return unwrapData<CameraItem>(res);
  },

  /**
   * DELETE /api/v1/cameras/:id
   * Xóa camera khỏi hệ thống.
   */
  async deleteCamera(id: string): Promise<{ message: string }> {
    const res = await apiClient.delete<unknown, any>(`/cameras/${id}`);
    return { message: res?.message || "Camera deleted successfully" };
  },

  /**
   * GET /api/v1/cameras/:id/config
   * Lấy thông số cấu hình AI ROI của camera.
   */
  async getCameraConfig(id: string): Promise<CameraConfigItem> {
    const res = await apiClient.get<unknown, any>(`/cameras/${id}/config`);
    return unwrapData<CameraConfigItem>(res);
  },

  /**
   * PUT /api/v1/cameras/:id/config
   * Cập nhật thông số cấu hình và tọa độ vùng nhận diện AI ROI.
   */
  async updateCameraConfig(
    id: string,
    payload: UpdateCameraConfigPayload,
  ): Promise<CameraConfigItem> {
    const res = await apiClient.put<unknown, any>(
      `/cameras/${id}/config`,
      payload,
    );
    return unwrapData<CameraConfigItem>(res);
  },

  /**
   * DELETE /api/v1/cameras/:id/config
   * Xóa cấu hình riêng của camera.
   */
  async clearCameraConfig(id: string): Promise<{ message: string }> {
    const res = await apiClient.delete<unknown, any>(`/cameras/${id}/config`);
    return { message: res?.message || "Camera config cleared successfully" };
  },

  /**
   * POST /api/v1/cameras/:id/config/reset
   * Đặt lại cấu hình camera về giá trị mặc định.
   */
  async resetCameraConfig(id: string): Promise<ResetCameraConfigResponse> {
    const res = await apiClient.post<unknown, any>(`/cameras/${id}/config/reset`);
    return unwrapData<ResetCameraConfigResponse>(res);
  },

  /**
   * GET /api/v1/cameras/:id/streams
   * Lấy danh sách luồng stream (RTSP/HLS/WebRTC) của camera.
   */
  async getCameraStreams(id: string): Promise<CameraStreamItem[]> {
    const res = await apiClient.get<unknown>(`/cameras/${id}/streams`);
    return unwrapArray<CameraStreamItem>(res);
  },

  /**
   * POST /api/v1/cameras/:id/streams
   * Tạo luồng stream mới cho camera.
   */
  async createCameraStream(
    cameraId: string,
    payload: CreateCameraStreamPayload,
  ): Promise<CameraStreamItem> {
    const res = await apiClient.post<unknown, any>(
      `/cameras/${cameraId}/streams`,
      payload,
    );
    return unwrapData<CameraStreamItem>(res);
  },

  /**
   * PUT /api/v1/camera-streams/:id
   * Cập nhật thông số luồng stream.
   */
  async updateCameraStream(
    streamId: string,
    payload: UpdateCameraStreamPayload,
  ): Promise<CameraStreamItem> {
    const res = await apiClient.put<unknown, any>(
      `/camera-streams/${streamId}`,
      payload,
    );
    return unwrapData<CameraStreamItem>(res);
  },

  /**
   * DELETE /api/v1/camera-streams/:id
   * Xóa luồng stream.
   */
  async deleteCameraStream(streamId: string): Promise<{ message: string }> {
    const res = await apiClient.delete<unknown, any>(
      `/camera-streams/${streamId}`,
    );
    return { message: res?.message || "Camera stream deleted successfully" };
  },

  /**
   * POST /api/v1/cameras/:id/ping
   * Thực hiện Ping test tức thì kiểm tra độ trễ mạng và phản hồi camera.
   */
  async pingCamera(id: string): Promise<PingCameraResult> {
    const res = await apiClient.post<unknown, any>(`/cameras/${id}/ping`);
    return unwrapData<PingCameraResult>(res);
  },

  /**
   * GET /api/v1/cameras/status-counts
   * Đếm số lượng camera theo trạng thái kết nối (total, online, offline, optional breakdown).
   */
  async getStatusCounts(
    siteId?: string,
    options?: { includeBreakdown?: boolean; signal?: AbortSignal },
  ): Promise<CameraStatusCountsItem> {
    const params: Record<string, string> = {};
    if (siteId) params.siteId = siteId;
    if (options?.includeBreakdown) params.includeBreakdown = "true";
    const res = await apiClient.get<unknown, any>("/cameras/status-counts", {
      params: Object.keys(params).length > 0 ? params : undefined,
      signal: options?.signal,
    });
    const data = unwrapData<CameraStatusCountsItem>(res);
    return {
      total: Number(data?.total ?? 0),
      online: Number(data?.online ?? 0),
      offline: Number(data?.offline ?? 0),
      ...(data?.offlineOnly !== undefined
        ? { offlineOnly: Number(data.offlineOnly ?? 0) }
        : {}),
      ...(data?.error !== undefined ? { error: Number(data.error ?? 0) } : {}),
      ...(data?.maintenance !== undefined
        ? { maintenance: Number(data.maintenance ?? 0) }
        : {}),
      ...(data?.connecting !== undefined
        ? { connecting: Number(data.connecting ?? 0) }
        : {}),
    };
  },

  /**
   * GET /api/v1/cameras/counts-by-site
   * Thống kê gộp số lượng camera theo danh sách công trường (total, online, offline, error).
   */
  async getCountsBySite(
    siteIds?: string[],
    options?: { signal?: AbortSignal; suppressToast?: boolean },
  ): Promise<CameraSiteCountItem[]> {
    const normalizedIds = Array.isArray(siteIds)
      ? Array.from(new Set(siteIds.map((id) => id.trim()).filter(Boolean))).slice(0, 100)
      : [];
    const res = await apiClient.get<unknown, any>("/cameras/counts-by-site", {
      params: normalizedIds.length > 0 ? { siteIds: normalizedIds.join(",") } : undefined,
      signal: options?.signal,
      ...(options?.suppressToast ? { suppressToast: true } : {}),
    } as Record<string, unknown>);
    const data = unwrapArray<CameraSiteCountItem>(res);
    return data.map((item) => ({
      siteId: String(item.siteId),
      total: Number(item.total ?? 0),
      online: Number(item.online ?? 0),
      offline: Number(item.offline ?? 0),
      error: Number(item.error ?? 0),
    }));
  },

  /**
   * GET /api/v1/cameras/:id/health-logs
   * Lấy nhật ký đo sức khỏe nhịp tim camera.
   */
  async getHealthLogs(
    id: string,
    params?: { page?: number; limit?: number; status?: string; sortOrder?: "asc" | "desc" },
  ): Promise<CameraHealthLogItem[]> {
    const res = await apiClient.get<unknown>(
      `/cameras/${id}/health-logs`,
      { params },
    );
    return unwrapArray<CameraHealthLogItem>(res);
  },

  /**
   * GET /api/v1/cameras/:id/audit-logs
   * Lấy nhật ký kiểm toán thao tác trên thiết bị camera.
   */
  async getAuditLogs(
    id: string,
    params?: { page?: number; limit?: number },
  ): Promise<{ items: CameraAuditLogItem[]; meta?: PaginationMeta }> {
    const res = await apiClient.get<unknown>(`/cameras/${id}/audit-logs`, {
      params,
    });
    return unwrapPaginated<CameraAuditLogItem>(res);
  },
};
