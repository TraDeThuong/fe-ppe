import { useEffect, useMemo, useState } from "react";
import { ReportCameraRanking } from "@/components/features/reports/report-camera-ranking";
import { ReportFilterToolbar } from "@/components/features/reports/report-filter-toolbar";
import { ReportKpiSummary } from "@/components/features/reports/report-kpi-summary";
import {
  ReportResolutionFunnelCard,
  type FunnelCardViewMode,
} from "@/components/features/reports/report-resolution-funnel-card";
import type { ReportStatKey } from "@/components/features/reports/report-stats-detail-panel";
import { ReportTrendChart, type TrendGroupBy } from "@/components/features/reports/report-trend-chart";
import { ReportViolationDonut } from "@/components/features/reports/report-violation-donut";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import {
  useCameraRankings,
  useReportSummary,
  useSiteBreakdown,
  useViolationDistribution,
  useViolationTrends,
  useZoneBreakdown,
} from "@/hooks/reporting/use-report-statistics";
import { addCalendarDays, vietnamToday } from "@/lib/dashboard-data";
import {
  buildSiteComparisonFromSummaries,
  computeResolutionFunnelFromSummary,
  getReportDateRange,
  reconcileReportTrends,
} from "@/lib/report-analytics-data";
import { isAdminRole } from "@/lib/roles";
import { useLocale } from "@/providers/locale-provider";
import type { SiteItem, StatisticsSummaryDto, TrendItemDto, ZoneStatDto } from "@/types";

const MAX_DATE_RANGE_DAYS = 90;
const EMPTY_TRENDS: TrendItemDto[] = [];
const EMPTY_ZONES: ZoneStatDto[] = [];

function normalizeSummary(summary?: StatisticsSummaryDto) {
  if (!summary || summary.meanTimeToResolveHours > 0 || !summary.severityBreakdown) {
    return summary;
  }

  let weightedMinutes = 0;
  let resolvedWithMttr = 0;
  for (const entry of Object.values(summary.severityBreakdown)) {
    if (entry && entry.actualMttrMinutes > 0 && entry.resolved > 0) {
      weightedMinutes += entry.actualMttrMinutes * entry.resolved;
      resolvedWithMttr += entry.resolved;
    }
  }

  return {
    ...summary,
    meanTimeToResolveHours: resolvedWithMttr
      ? Number((weightedMinutes / resolvedWithMttr / 60).toFixed(2))
      : 0,
  };
}

export function useReportsAnalytics({
  enabled,
  siteIdParam,
  sites,
}: {
  enabled: boolean;
  siteIdParam: string;
  sites: SiteItem[];
}) {
  const { t } = useLocale();
  const { user } = useAuth();
  const isAdmin = isAdminRole(user?.role);
  const { siteId: globalSiteId, setSiteId: setGlobalSiteId } = useSite();
  const lockedSingleSiteId = !isAdmin && sites.length === 1 ? sites[0].id : "";

  const [selectedSiteId, setSelectedSiteIdState] = useState(
    () => lockedSingleSingleFallback(lockedSingleSiteId, siteIdParam, globalSiteId),
  );
  const [period, setPeriod] = useState("30d");
  const [customStartDate, setCustomStartDate] = useState(
    () => addCalendarDays(vietnamToday(), -29),
  );
  const [customEndDate, setCustomEndDate] = useState(() => vietnamToday());
  const [trendGroupBy, setTrendGroupBy] = useState<TrendGroupBy>("DAY");
  const [funnelViewMode, setFunnelViewMode] = useState<FunnelCardViewMode>("funnel");

  useEffect(() => {
    if (lockedSingleSiteId) {
      setSelectedSiteIdState(lockedSingleSiteId);
      return;
    }
    if (siteIdParam) {
      setSelectedSiteIdState(siteIdParam);
      return;
    }
    setSelectedSiteIdState(globalSiteId || "");
  }, [lockedSingleSiteId, siteIdParam, globalSiteId]);

  const setSelectedSiteId = (nextId: string) => {
    const resolved = lockedSingleSiteId || nextId;
    setSelectedSiteIdState(resolved);
    setGlobalSiteId(resolved || null);
  };

  const { startDate, endDate } = useMemo(
    () => getReportDateRange(period, customStartDate, customEndDate),
    [period, customStartDate, customEndDate],
  );

  const diffDays = (Date.parse(endDate) - Date.parse(startDate)) / 86_400_000;
  const rangeError = startDate > endDate
    ? t("reports.toolbar.invalidRange")
    : diffDays > MAX_DATE_RANGE_DAYS
      ? t("reports.toolbar.rangeExceeds90")
      : null;

  const filterParams = { siteId: selectedSiteId || undefined, startDate, endDate };
  const queryOptions = { enabled: enabled && !rangeError };
  const summaryQuery = useReportSummary(filterParams, queryOptions);
  const trendsQuery = useViolationTrends(
    { ...filterParams, groupBy: trendGroupBy },
    queryOptions,
  );
  const distributionQuery = useViolationDistribution(filterParams, queryOptions);
  const rankingsQuery = useCameraRankings({ ...filterParams, limit: 5 }, queryOptions);

  const rawSummary = summaryQuery.data;
  const rawTrends = trendsQuery.data ?? EMPTY_TRENDS;
  const summary = useMemo(() => normalizeSummary(rawSummary), [rawSummary]);
  const trends = useMemo(
    () =>
      reconcileReportTrends({
        rawTrends,
        rawSummary,
        filteredIncidents: [],
        startDate,
        endDate,
        groupBy: trendGroupBy,
      }),
    [rawTrends, rawSummary, startDate, endDate, trendGroupBy],
  );
  const distribution = useMemo(
    () => distributionQuery.data?.filter((item) => item.violationType !== "TOTAL_AGGREGATED") ?? [],
    [distributionQuery.data],
  );
  const resolutionFunnel = useMemo(() => computeResolutionFunnelFromSummary(summary), [summary]);

  const siteBreakdownQuery = useSiteBreakdown(
    { startDate, endDate },
    {
      enabled:
        queryOptions.enabled &&
        funnelViewMode === "sites" &&
        !selectedSiteId &&
        sites.length > 1,
    },
  );
  const zoneBreakdownQuery = useZoneBreakdown(
    { ...filterParams, limit: 10 },
    { enabled: queryOptions.enabled && funnelViewMode === "zones" },
  );

  const unknownSiteName = t("reports.charts.unknownSite");
  const siteComparisonStats = useMemo(() => {
    if (!summary) return [];

    if (selectedSiteId) {
      return buildSiteComparisonFromSummaries(
        [{ siteId: selectedSiteId, summary }],
        sites.filter((s) => s.id === selectedSiteId),
        () => unknownSiteName,
        (sid) => Boolean(sites.find((s) => s.id === sid)) && !lockedSingleSiteId,
      );
    }

    const batched = siteBreakdownQuery.data;
    if (batched && batched.length > 0) {
      return buildSiteComparisonFromSummaries(
        batched,
        sites,
        () => unknownSiteName,
        (sid) => Boolean(sites.find((s) => s.id === sid)),
      );
    }

    if (rawSummary?.siteBreakdown && rawSummary.siteBreakdown.length > 0) {
      return buildSiteComparisonFromSummaries(
        rawSummary.siteBreakdown.map((item) => ({
          siteId: item.siteId,
          summary: {
            ...item,
            periodStart: summary.periodStart,
            periodEnd: summary.periodEnd,
          },
        })),
        sites,
        () => unknownSiteName,
        (sid) => Boolean(sites.find((s) => s.id === sid)),
      );
    }

    if (sites.length === 1) {
      return buildSiteComparisonFromSummaries(
        [{ siteId: sites[0].id, summary }],
        sites,
        () => unknownSiteName,
        () => false,
      );
    }

    return [];
  }, [sites, selectedSiteId, lockedSingleSiteId, summary, rawSummary?.siteBreakdown, siteBreakdownQuery.data, unknownSiteName]);

  const activeDateRangeLabel = startDate === endDate
    ? formatDate(startDate)
    : `${formatDate(startDate)} – ${formatDate(endDate)}`;

  function refresh() {
    if (rangeError) return;
    void Promise.all([
      summaryQuery.refetch(),
      trendsQuery.refetch(),
      distributionQuery.refetch(),
      rankingsQuery.refetch(),
      ...(funnelViewMode === "sites" && !selectedSiteId && sites.length > 1
        ? [siteBreakdownQuery.refetch()]
        : []),
      ...(funnelViewMode === "zones" ? [zoneBreakdownQuery.refetch()] : []),
    ]);
  }

  return {
    sites,
    isSiteLocked: Boolean(lockedSingleSiteId),
    selectedSiteId,
    setSelectedSiteId,
    period,
    setPeriod,
    startDate,
    endDate,
    customStartDate,
    setCustomStartDate,
    customEndDate,
    setCustomEndDate,
    activeDateRangeLabel,
    rangeError,
    trendGroupBy,
    setTrendGroupBy,
    funnelViewMode,
    setFunnelViewMode,
    summary,
    trends,
    distribution,
    rankings: rankingsQuery.data,
    zoneStats: zoneBreakdownQuery.data ?? EMPTY_ZONES,
    resolutionFunnel,
    siteComparisonStats,
    isSummaryLoading: summaryQuery.isLoading,
    isTrendsLoading: trendsQuery.isLoading,
    isDistributionLoading: distributionQuery.isLoading,
    isRankingsLoading: rankingsQuery.isLoading,
    isSiteStatsLoading: siteBreakdownQuery.isLoading,
    isZoneStatsLoading: zoneBreakdownQuery.isLoading,
    isStatsUnavailable: [summaryQuery, trendsQuery, distributionQuery, rankingsQuery].some(
      (query) => query.isError && query.data === undefined,
    ),
    isRefreshing:
      summaryQuery.isRefetching ||
      trendsQuery.isFetching ||
      distributionQuery.isFetching ||
      rankingsQuery.isFetching,
    refresh,
  };
}

function lockedSingleSingleFallback(locked: string, param: string, globalSiteId: string | null) {
  return locked || param || globalSiteId || "";
}

function formatDate(date: string) {
  const [year, month, day] = date.split("-");
  return year && month && day ? `${day}/${month}/${year}` : date;
}

export function ReportsAnalyticsTab({
  analytics,
  selectedStat,
  onSelectStat,
}: {
  analytics: ReturnType<typeof useReportsAnalytics>;
  selectedStat: ReportStatKey | null;
  onSelectStat: (stat: ReportStatKey | null) => void;
}) {
  const { t } = useLocale();
  const showStats = !analytics.rangeError && !analytics.isStatsUnavailable;
  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {showStats ? (
        <ReportKpiSummary
          summary={analytics.summary}
          loading={analytics.isSummaryLoading}
          selectedStat={selectedStat}
          onSelectStat={onSelectStat}
        />
      ) : null}

      <ReportFilterToolbar
        sites={analytics.sites}
        selectedSiteId={analytics.selectedSiteId}
        onSiteChange={analytics.setSelectedSiteId}
        siteLocked={analytics.isSiteLocked}
        period={analytics.period}
        onPeriodChange={analytics.setPeriod}
        startDate={analytics.customStartDate}
        endDate={analytics.customEndDate}
        activeDateRangeLabel={analytics.activeDateRangeLabel}
        rangeError={analytics.rangeError}
        onStartDateChange={analytics.setCustomStartDate}
        onEndDateChange={analytics.setCustomEndDate}
      />

      {analytics.isStatsUnavailable ? (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          {t("reports.analytics.statsUnavailable")}
        </p>
      ) : null}

      {showStats ? (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
            <div className="flex flex-col lg:col-span-8">
              <ReportTrendChart
                trends={analytics.trends}
                loading={analytics.isTrendsLoading && analytics.trends.length === 0}
                dateRangeLabel={analytics.activeDateRangeLabel}
                groupBy={analytics.trendGroupBy}
                onGroupByChange={analytics.setTrendGroupBy}
              />
            </div>
            <div className="flex flex-col lg:col-span-4">
              <ReportViolationDonut
                distribution={analytics.distribution}
                loading={analytics.isDistributionLoading && analytics.distribution.length === 0}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
            <div className="flex flex-col lg:col-span-5">
              <ReportResolutionFunnelCard
                funnel={analytics.resolutionFunnel}
                siteStats={analytics.siteComparisonStats}
                zoneStats={analytics.zoneStats}
                viewMode={analytics.funnelViewMode}
                onViewModeChange={analytics.setFunnelViewMode}
                selectedSiteId={analytics.selectedSiteId}
                onSelectSite={analytics.isSiteLocked ? undefined : analytics.setSelectedSiteId}
                loading={analytics.isSummaryLoading}
                sitesLoading={analytics.isSiteStatsLoading}
                zonesLoading={analytics.isZoneStatsLoading}
              />
            </div>
            <div className="flex flex-col lg:col-span-7">
              <ReportCameraRanking
                rankings={analytics.rankings}
                loading={analytics.isRankingsLoading}
              />
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
