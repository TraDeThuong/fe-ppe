"use client";

import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { cameraService } from "@/services/camera.service";
import type { CameraStatusCountsItem } from "@/types";
import { cameraKeys } from "./camera.query-keys";

export type CameraStatusCountsResult = CameraStatusCountsItem;

export type UseCameraStatusCountsOptions = Omit<
  UseQueryOptions<CameraStatusCountsResult, Error>,
  "queryKey" | "queryFn"
> & {
  includeBreakdown?: boolean;
};

async function fetchCameraStatusCounts(
  siteId?: string | null,
  includeBreakdown = false,
  signal?: AbortSignal,
): Promise<CameraStatusCountsResult> {
  try {
    return await cameraService.getStatusCounts(siteId || undefined, {
      includeBreakdown,
      signal,
    });
  } catch (error) {
    const status =
      error && typeof error === "object" && "status" in error
        ? Number((error as { status?: unknown }).status)
        : undefined;
    if (status === 401 || status === 403) {
      throw error;
    }

    // Fallback khi backend /cameras/status-counts chưa khả dụng hoặc trả 422
    const [allPage, onlinePage] = await Promise.all([
      cameraService.getCameras(
        {
          siteId: siteId || undefined,
          page: 1,
          limit: 1,
        },
        { signal },
      ),
      cameraService.getCameras(
        {
          siteId: siteId || undefined,
          status: "ONLINE",
          page: 1,
          limit: 1,
        },
        { signal },
      ),
    ]);
    const total = allPage.meta?.total ?? allPage.items.length;
    const online = onlinePage.meta?.total ?? onlinePage.items.length;
    const offline = Math.max(0, total - online);
    return {
      total,
      online,
      offline,
    };
  }
}

/**
 * Lấy bộ đếm trạng thái camera theo công trường (hỗ trợ includeBreakdown cho bảng phân rã KPI).
 */
export function useCameraStatusCounts(
  siteId?: string | null,
  options?: UseCameraStatusCountsOptions,
) {
  const { includeBreakdown = false, ...queryOptions } = options ?? {};
  return useQuery<CameraStatusCountsResult, Error>({
    queryKey: cameraKeys.statusCounts(siteId, includeBreakdown),
    queryFn: ({ signal }) =>
      fetchCameraStatusCounts(siteId, includeBreakdown, signal),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
    retry: false,
    ...queryOptions,
  });
}
