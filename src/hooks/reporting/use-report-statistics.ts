"use client";

import { useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { AuthContext } from "@/contexts/AuthContext";
import { hasAssignedSiteScope, isAdminRole } from "@/lib/roles";
import { reportingService } from "@/services/reporting.service";
import { reportingKeys } from "./reporting.query-keys";
import type {
  CameraStatDto,
  DashboardKpiDto,
  HourlyRiskResponseDto,
  ReportingFilterParams,
  SiteSummaryItemDto,
  StatisticsSummaryDto,
  TrendItemDto,
  ViolationTypeStatDto,
  ZoneStatDto,
} from "@/types";

function useCanQueryReporting(enabled = true): boolean {
  const authUser = useContext(AuthContext)?.user;
  const hasReadPerm =
    !authUser ||
    isAdminRole(authUser.role) ||
    Boolean(authUser.permissions?.includes("PPE_REPORTING_READ"));
  const hasScope = !authUser || hasAssignedSiteScope(authUser);
  return enabled && hasReadPerm && hasScope;
}

export function useDashboardKpi(
  siteId?: string | null,
  options?: { enabled?: boolean },
) {
  const canQuery = useCanQueryReporting(options?.enabled ?? true);
  return useQuery<DashboardKpiDto | null>({
    queryKey: reportingKeys.dashboardKpi(siteId),
    queryFn: () => reportingService.getDashboardKpi(siteId || undefined),
    staleTime: 30 * 1000,
    enabled: canQuery,
  });
}

export function useHourlyRisk(
  params?: {
    siteId?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
  },
  options?: { enabled?: boolean },
) {
  const canQuery = useCanQueryReporting(options?.enabled ?? true);
  return useQuery<HourlyRiskResponseDto | null>({
    queryKey: reportingKeys.hourlyRisk(params),
    queryFn: () => reportingService.getHourlyRisk(params),
    staleTime: 30 * 1000,
    enabled: canQuery,
  });
}

export function useReportSummary(
  params?: ReportingFilterParams,
  options?: { enabled?: boolean },
) {
  const canQuery = useCanQueryReporting(options?.enabled ?? true);
  return useQuery<StatisticsSummaryDto>({
    queryKey: reportingKeys.summary(params),
    queryFn: ({ signal }) => reportingService.getSummary(params, { signal, strict: true, suppressToast: true }),
    staleTime: 30 * 1000,
    enabled: canQuery,
  });
}

export function useViolationTrends(
  params?: ReportingFilterParams,
  options?: { enabled?: boolean },
) {
  const canQuery = useCanQueryReporting(options?.enabled ?? true);
  return useQuery<TrendItemDto[]>({
    queryKey: reportingKeys.trends(params),
    queryFn: ({ signal }) => reportingService.getTrends(params, { signal, strict: true, suppressToast: true }),
    staleTime: 30 * 1000,
    enabled: canQuery,
  });
}

export function useViolationDistribution(
  params?: ReportingFilterParams,
  options?: { enabled?: boolean },
) {
  const canQuery = useCanQueryReporting(options?.enabled ?? true);
  return useQuery<ViolationTypeStatDto[]>({
    queryKey: reportingKeys.distribution(params),
    queryFn: ({ signal }) => reportingService.getViolationDistribution(params, { signal, strict: true, suppressToast: true }),
    staleTime: 30 * 1000,
    enabled: canQuery,
  });
}

export function useCameraRankings(
  params?: ReportingFilterParams & { limit?: number },
  options?: { enabled?: boolean },
) {
  const canQuery = useCanQueryReporting(options?.enabled ?? true);
  return useQuery<CameraStatDto[]>({
    queryKey: reportingKeys.rankings(params),
    queryFn: ({ signal }) => reportingService.getCameraRankings(params, { signal, strict: true, suppressToast: true }),
    staleTime: 30 * 1000,
    enabled: canQuery,
  });
}

/**
 * Thống kê tóm tắt theo từng công trường bằng endpoint batch GET /statistics/by-site.
 */
export function useSiteBreakdown(
  params?: Omit<ReportingFilterParams, "siteId">,
  options?: { enabled?: boolean },
) {
  const canQuery = useCanQueryReporting(options?.enabled ?? true);
  return useQuery<SiteSummaryItemDto[]>({
    queryKey: reportingKeys.siteBreakdown(params),
    queryFn: ({ signal }) =>
      reportingService.getSiteBreakdown(params, {
        signal,
        strict: true,
        suppressToast: true,
      }),
    staleTime: 30 * 1000,
    enabled: canQuery,
  });
}

/**
 * Thống kê vi phạm theo từng khu vực (Zone Breakdown) từ GET /statistics/by-zone.
 */
export function useZoneBreakdown(
  params?: ReportingFilterParams & { limit?: number },
  options?: { enabled?: boolean },
) {
  const canQuery = useCanQueryReporting(options?.enabled ?? true);
  return useQuery<ZoneStatDto[]>({
    queryKey: reportingKeys.zoneBreakdown(params),
    queryFn: ({ signal }) =>
      reportingService.getZoneBreakdown(params, {
        signal,
        strict: true,
        suppressToast: true,
      }),
    staleTime: 30 * 1000,
    enabled: canQuery,
  });
}
