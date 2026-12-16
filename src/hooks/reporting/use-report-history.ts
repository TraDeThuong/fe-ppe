"use client";

import { useContext } from "react";
import {
  hashKey,
  useQuery,
  type UseQueryOptions,
} from "@tanstack/react-query";
import { AuthContext } from "@/contexts/AuthContext";
import { hasAssignedSiteScope, isAdminRole } from "@/lib/roles";
import {
  fetchReportHistoryForTypes,
  type ReportArchiveCounts,
} from "@/lib/report-archive";
import { reportingService } from "@/services/reporting.service";
import { reportingKeys } from "./reporting.query-keys";
import type {
  AggregatedReportDataDto,
  PaginationMeta,
  ReportGenerationDto,
  ReportHistoryQueryDto,
} from "@/types";

export interface UseReportHistoryResult {
  items: ReportGenerationDto[];
  meta?: PaginationMeta;
}

export type UseReportHistoryOptions = Omit<
  UseQueryOptions<UseReportHistoryResult, Error>,
  "queryKey" | "queryFn"
> & {
  scopeUserId?: string;
  /**
   * Lọc theo nhiều loại cùng lúc (vd nhóm Định kỳ). BE chỉ nhận 1 reportType,
   * nên mỗi loại được gọi riêng rồi gộp đúng trang ở FE.
   */
  reportTypes?: readonly string[];
};

export function useReportHistory(
  params?: ReportHistoryQueryDto,
  options?: UseReportHistoryOptions,
) {
  const authUser = useContext(AuthContext)?.user;
  const hasReadPerm =
    !authUser ||
    isAdminRole(authUser.role) ||
    Boolean(authUser.permissions?.includes("PPE_REPORTING_READ"));
  const hasScope = !authUser || hasAssignedSiteScope(authUser);
  const { scopeUserId, reportTypes, enabled = true, ...queryOptions } = options ?? {};
  const multiTypes = reportTypes?.length ? reportTypes : undefined;
  const queryKey = reportingKeys.history(params, multiTypes, scopeUserId);
  const scopeHash = hashKey(queryKey.slice(0, -1));
  return useQuery<UseReportHistoryResult, Error>({
    queryKey,
    queryFn: ({ signal }) =>
      multiTypes
        ? fetchReportHistoryForTypes(
            (query) => reportingService.getReportHistory(query, { signal }),
            multiTypes,
            params,
          )
        : reportingService.getReportHistory(params, { signal }),
    placeholderData: (previousData, previousQuery) =>
      previousQuery && hashKey(previousQuery.queryKey.slice(0, -1)) === scopeHash
        ? previousData
        : undefined,
    staleTime: 5 * 1000,
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? [];
      const hasPendingOrProcessing = items.some(
        (item) => item.status === "PENDING" || item.status === "PROCESSING"
      );
      // Auto-poll every 4 seconds if there are reports actively generating
      return hasPendingOrProcessing ? 4000 : false;
    },
    ...queryOptions,
    enabled: Boolean(enabled) && hasReadPerm && hasScope,
  });
}

/**
 * Số đếm của kho báo cáo (tổng, theo loại, theo trạng thái) qua single endpoint GET /reports/history/counts.
 */
export function useReportArchiveCounts(
  params: { siteId?: string },
  options?: { enabled?: boolean },
) {
  const authUser = useContext(AuthContext)?.user;
  const hasReadPerm =
    !authUser ||
    isAdminRole(authUser.role) ||
    Boolean(authUser.permissions?.includes("PPE_REPORTING_READ"));
  const hasScope = !authUser || hasAssignedSiteScope(authUser);
  return useQuery<ReportArchiveCounts, Error>({
    queryKey: reportingKeys.archiveCounts(params),
    queryFn: async ({ signal }) => {
      const dto = await reportingService.getHistoryCounts(params, { signal });
      return {
        total: dto.total,
        byType: dto.byType,
        byStatus: dto.byStatus,
      };
    },
    enabled: (options?.enabled ?? true) && hasReadPerm && hasScope,
    staleTime: 30 * 1000,
  });
}

/**
 * Snapshot đóng băng của 1 hồ sơ báo cáo đã hoàn tất (GET /reports/:id/snapshot).
 */
export function useReportSnapshot(
  reportId?: string | null,
  options?: { enabled?: boolean },
) {
  const authUser = useContext(AuthContext)?.user;
  const hasReadPerm =
    !authUser ||
    isAdminRole(authUser.role) ||
    Boolean(authUser.permissions?.includes("PPE_REPORTING_READ"));
  const hasScope = !authUser || hasAssignedSiteScope(authUser);
  return useQuery<AggregatedReportDataDto, Error>({
    queryKey: reportingKeys.snapshot(reportId || ""),
    queryFn: ({ signal }) =>
      reportingService.getReportSnapshot(reportId as string, {
        signal,
        suppressToast: true,
      }),
    enabled: Boolean(reportId) && (options?.enabled ?? true) && hasReadPerm && hasScope,
    staleTime: 5 * 60 * 1000,
  });
}
