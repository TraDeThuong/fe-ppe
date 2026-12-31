"use client";

import { useCallback, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Activity, Cpu, Database, Eye, Layers, Plus, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/features/app-shell/page-header";
import { Button } from "@/components/ui/button";
import { RefreshButton } from "@/components/ui/refresh-action";
import { useLocale } from "@/providers/locale-provider";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { canAccessAiSandbox } from "@/config/navigation";
import { addCalendarDays, vietnamToday } from "@/lib/dashboard-data";
import { hasAssignedSiteScope, isAdminRole } from "@/lib/roles";
import {
  computeAlertQualitySummary,
  deriveActiveModelVersion,
  resolveAiPerformance,
  resolveCameraAiHealth,
} from "@/lib/ai-performance";
import { useCan } from "@/hooks/use-can";
import {
  AiMetricsKpiSummary,
  ActiveModelBanner,
  AiMetricsToolbar,
  AlertQualityCard,
  CameraAiHealthCard,
  LatencyChartCard,
  ModelGovernanceTable,
  DeployModelDialog,
  CreateAiModelModal,
  CreateModelVersionModal,
  ModelDetailModal,
  AiMetricsGuideModal,
  type AiCardGuideKey,
  type AiMetricStatKey,
} from "@/components/features/ai-metrics";
import { ExportFeedbackDatasetModal } from "@/components/features/incidents/export-feedback-dataset-modal";
import {
  useAiPerformance,
  useAiModels,
  useCameraRankings,
  useCamerasCatalog,
  useCreateAiModel,
  useCreateAiModelVersion,
  useDeployModelVersion,
  useReportSummary,
  useSitesCatalog,
  useViolationDistribution,
} from "@/hooks";
import type { AiModelVersionDto, AiPerformanceFilter } from "@/types";

const STAT_TO_URL: Record<AiMetricStatKey, string> = {
  accuracy: "accuracy",
  map50: "accuracy",
  latency: "latency",
  fps: "fps",
  samples: "samples",
};

const URL_TO_STAT: Record<string, AiMetricStatKey> = {
  accuracy: "accuracy",
  map50: "accuracy",
  map: "accuracy",
  latency: "latency",
  fps: "fps",
  samples: "samples",
  inferences: "samples",
};

export type AiMetricsPageTab = "performance" | "governance";

const VALID_PERIODS = new Set(["all", "24h", "7d", "30d"]);

export default function AiMetricsContent() {
  const { t } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { siteId: contextSiteId, setSiteId: setContextSiteId } = useSite();

  const updateUrlParams = useCallback(
    (patch: Record<string, string | null | undefined>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value) {
          params.set(key, value);
        } else {
          params.delete(key);
        }
      }
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  // URL state synchronization for active tab ("performance" | "governance")
  const tabParam = searchParams.get("tab");
  const activeTab: AiMetricsPageTab =
    tabParam === "governance" ? "governance" : "performance";
  const isPerformanceTab = activeTab === "performance";

  const handleTabChange = (nextTab: AiMetricsPageTab) => {
    updateUrlParams({ tab: nextTab === "governance" ? "governance" : null });
  };

  // URL state synchronization for stats (giống trang Roles)
  const statParam = searchParams.get("stat");
  const selectedStat = statParam && URL_TO_STAT[statParam] ? URL_TO_STAT[statParam] : null;

  const handleSelectStat = (stat: AiMetricStatKey | null) => {
    updateUrlParams({ stat: stat ? STAT_TO_URL[stat] : null });
  };

  const { status, user } = useAuth();
  const can = useCan();
  const authLoading = status !== "authenticated";
  const authenticated = status === "authenticated";
  const hasSiteScope = !authenticated || hasAssignedSiteScope(user);
  const isAdmin = isAdminRole(user?.role);
  const assignedSiteIds = useMemo(
    () => (Array.isArray(user?.siteIds) ? user.siteIds.filter(Boolean) : []),
    [user?.siteIds],
  );
  const showSiteSelector = authenticated && hasSiteScope && (isAdmin || assignedSiteIds.length > 1);
  const singleAssignedSiteId =
    authenticated && !isAdmin && assignedSiteIds.length === 1 ? assignedSiteIds[0] : undefined;

  const canReadMetrics = authenticated && hasSiteScope && can("PPE_AI_METRICS_READ");
  const canReadReporting = canReadMetrics && can("PPE_REPORTING_READ");
  const canReadModels = authenticated && can("PPE_MODEL_READ");
  const canReadCameras = authenticated && hasSiteScope && can("PPE_CAMERA_READ");
  const canReadSites = authenticated && hasSiteScope && can("PPE_SITE_READ");
  const canManageModels = canReadModels && can("PPE_MODEL_MANAGE");
  const canExportDataset =
    authenticated && hasSiteScope && (can("PPE_MODEL_MANAGE") || can("PPE_INCIDENT_READ"));
  const canTestModel = authenticated && canAccessAiSandbox(user?.permissions, user?.role);

  // Filters synced with URL + SiteContext
  const periodParam = searchParams.get("period") || "all";
  const period = VALID_PERIODS.has(periodParam) ? periodParam : "all";
  const selectedModelId = canReadModels ? (searchParams.get("modelId") ?? "") : "";
  const selectedCameraId = canReadMetrics ? (searchParams.get("cameraId") ?? "") : "";
  const siteParam = searchParams.get("siteId");
  const effectiveSiteId = singleAssignedSiteId ?? (siteParam ?? (contextSiteId || ""));

  const handleSiteChange = (nextSiteId: string) => {
    setContextSiteId(nextSiteId || null);
    updateUrlParams({ siteId: nextSiteId || null, cameraId: null });
  };

  const handleModelChange = (nextModelId: string) => {
    updateUrlParams({ modelId: nextModelId || null });
  };

  const handleCameraChange = (nextCameraId: string) => {
    updateUrlParams({ cameraId: nextCameraId || null });
  };

  const handlePeriodChange = (nextPeriod: string) => {
    updateUrlParams({
      period: nextPeriod && nextPeriod !== "all" ? nextPeriod : null,
    });
  };

  const dateRange = useMemo(() => {
    if (period === "all") {
      return { startDate: undefined, endDate: undefined };
    }
    const today = vietnamToday();
    const startDate =
      period === "24h"
        ? addCalendarDays(today, -1)
        : period === "30d"
          ? addCalendarDays(today, -29)
          : addCalendarDays(today, -6);
    return { startDate, endDate: today };
  }, [period]);

  const filter: AiPerformanceFilter = {
    siteId: effectiveSiteId || undefined,
    modelId: canReadModels ? selectedModelId || undefined : undefined,
    cameraId: selectedCameraId || undefined,
    startDate: dateRange.startDate,
    endDate: dateRange.endDate,
  };

  // Queries (tắt toàn bộ query tab Hiệu năng khi đang xem tab Quản trị Model)
  const sitesCatalogQuery = useSitesCatalog({
    enabled: canReadSites && showSiteSelector && isPerformanceTab,
  });
  const sites = useMemo(() => {
    const allSites = canReadSites ? (sitesCatalogQuery.data ?? []) : [];
    if (isAdmin || assignedSiteIds.length === 0) return allSites;
    const allowed = new Set(assignedSiteIds);
    return allSites.filter((site) => allowed.has(site.id));
  }, [assignedSiteIds, canReadSites, isAdmin, sitesCatalogQuery.data]);

  const camerasQuery = useCamerasCatalog({
    enabled: canReadCameras && isPerformanceTab,
  });
  const cameras = useMemo(() => {
    const allCameras = canReadCameras ? (camerasQuery.data ?? []) : [];
    if (!effectiveSiteId) return allCameras;
    return allCameras.filter((cam) => cam.siteId === effectiveSiteId);
  }, [camerasQuery.data, canReadCameras, effectiveSiteId]);

  const {
    data: performanceResponse,
    isLoading: isPerfLoading,
    isError: isPerfError,
    refetch: refetchPerf,
    isRefetching: isPerfRefetching,
  } = useAiPerformance(
    {
      siteId: filter.siteId,
      modelId: filter.modelId,
      startDate: filter.startDate,
      endDate: filter.endDate,
    },
    canReadMetrics && isPerformanceTab,
  );

  const reportDateParams = useMemo(
    () => ({
      siteId: filter.siteId,
      startDate: dateRange.startDate,
      endDate: dateRange.endDate,
    }),
    [filter.siteId, dateRange.startDate, dateRange.endDate],
  );

  const reportSummaryQuery = useReportSummary(reportDateParams, {
    enabled: canReadReporting && isPerformanceTab,
  });
  const violationDistQuery = useViolationDistribution(reportDateParams, {
    enabled: canReadReporting && isPerformanceTab,
  });
  const cameraRankingsQuery = useCameraRankings(
    { ...reportDateParams, limit: 50 },
    { enabled: canReadReporting && isPerformanceTab },
  );

  const {
    data: modelsData,
    isError: isModelsError,
    isLoading: isModelsLoading,
    isFetching: isModelsFetching,
    refetch: refetchModels,
  } = useAiModels({ enabled: canReadModels });

  const models = useMemo(
    () => (canReadModels ? (modelsData ?? []) : []),
    [canReadModels, modelsData],
  );
  const activeVersion = useMemo<AiModelVersionDto | null>(
    () => (canReadModels ? deriveActiveModelVersion(models) : null),
    [canReadModels, models],
  );
  const modelId = filter.modelId;

  const filteredPerformanceResponse = useMemo(() => {
    if (!filter.cameraId || performanceResponse?.kind !== "rows") {
      return performanceResponse;
    }
    return {
      kind: "rows" as const,
      rows: performanceResponse.rows.filter((row) => row.cameraId === filter.cameraId),
    };
  }, [filter.cameraId, performanceResponse]);

  const performance = useMemo(
    () =>
      canReadMetrics
        ? resolveAiPerformance(filteredPerformanceResponse, { modelId }, models, activeVersion)
        : null,
    [canReadMetrics, filteredPerformanceResponse, modelId, models, activeVersion],
  );

  const alertQuality = useMemo(
    () =>
      canReadReporting
        ? computeAlertQualitySummary(
            reportSummaryQuery.data,
            cameraRankingsQuery.data,
            filter.cameraId,
          )
        : null,
    [
      canReadReporting,
      reportSummaryQuery.data,
      cameraRankingsQuery.data,
      filter.cameraId,
    ],
  );

  const cameraHealthItems = useMemo(
    () =>
      resolveCameraAiHealth(
        performanceResponse,
        cameras,
        canReadReporting ? (cameraRankingsQuery.data ?? []) : [],
        { modelId },
        models,
        activeVersion,
      ),
    [
      performanceResponse,
      cameras,
      canReadReporting,
      cameraRankingsQuery.data,
      modelId,
      models,
      activeVersion,
    ],
  );

  // Mutations
  const deployMutation = useDeployModelVersion();
  const createModelMutation = useCreateAiModel();
  const createVersionMutation = useCreateAiModelVersion();

  // Dialog State
  const [selectedCandidate, setSelectedCandidate] = useState<AiModelVersionDto | null>(null);
  const [isDeployOpen, setIsDeployOpen] = useState(false);
  const [isCreateModelOpen, setIsCreateModelOpen] = useState(false);
  const [isCreateVersionOpen, setIsCreateVersionOpen] = useState(false);
  const [versionModalModelId, setVersionModalModelId] = useState<string | undefined>(undefined);
  const [detailModelId, setDetailModelId] = useState<string | null>(null);
  const [guideKey, setGuideKey] = useState<AiCardGuideKey | null>(null);
  const [isExportDatasetOpen, setIsExportDatasetOpen] = useState(false);

  const handleOpenDeploy = (_modelId: string, version: AiModelVersionDto) => {
    setSelectedCandidate(version);
    setIsDeployOpen(true);
  };

  const handleRefreshAll = () => Promise.all([
    ...(canReadMetrics && isPerformanceTab ? [refetchPerf()] : []),
    ...(canReadReporting && isPerformanceTab
      ? [
          reportSummaryQuery.refetch(),
          violationDistQuery.refetch(),
          cameraRankingsQuery.refetch(),
        ]
      : []),
    ...(canReadCameras && isPerformanceTab ? [camerasQuery.refetch()] : []),
    ...(canReadSites && showSiteSelector && isPerformanceTab ? [sitesCatalogQuery.refetch()] : []),
    ...(canReadModels ? [refetchModels()] : []),
  ]);

  const isRefetching =
    (canReadMetrics && isPerformanceTab && isPerfRefetching) ||
    (canReadReporting &&
      isPerformanceTab &&
      (reportSummaryQuery.isFetching ||
        violationDistQuery.isFetching ||
        cameraRankingsQuery.isFetching)) ||
    (canReadCameras && isPerformanceTab && camerasQuery.isFetching) ||
    (canReadSites && showSiteSelector && isPerformanceTab && sitesCatalogQuery.isFetching) ||
    (canReadModels && isModelsFetching);

  const activeModel = activeVersion
    ? models.find((m) => m.id === activeVersion.modelId)
    : undefined;
  const activeModelName = activeVersion
    ? activeModel?.name ||
      (typeof activeVersion.metrics?.modelName === "string"
        ? activeVersion.metrics.modelName
        : undefined) ||
      activeVersion.modelName ||
      activeVersion.model?.name ||
      undefined
    : undefined;

  const allVersionsCount = useMemo(
    () => models.reduce((sum, m) => sum + (m.versions?.length ?? 0), 0),
    [models],
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Page Header */}
      <PageHeader
        icon={Cpu}
        title={t("aiMetrics.title")}
        description={t("aiMetrics.description")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canManageModels && (
              <>
                <Button
                  variant="outline"
                  onClick={() => setIsCreateModelOpen(true)}
                  className="gap-1.5 text-xs sm:text-sm h-8 sm:h-9"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t("aiMetrics.actions.newModel")}</span>
                </Button>
                <Button
                  variant="outline"
                  disabled={models.length === 0}
                  onClick={() => {
                    setVersionModalModelId(selectedModelId || undefined);
                    setIsCreateVersionOpen(true);
                  }}
                  className="gap-1.5 text-xs sm:text-sm h-8 sm:h-9"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{t("aiMetrics.actions.newVersion")}</span>
                </Button>
              </>
            )}
            {canExportDataset && (
              <Button
                variant="outline"
                onClick={() => setIsExportDatasetOpen(true)}
                className="gap-1.5 text-xs sm:text-sm h-8 sm:h-9"
              >
                <Database className="h-3.5 w-3.5" />
                <span>{t("aiMetrics.actions.exportDataset")}</span>
              </Button>
            )}
            {filter.modelId && (
              <Button
                variant="outline"
                onClick={() => setDetailModelId(filter.modelId ?? null)}
                className="gap-1.5 text-xs sm:text-sm h-8 sm:h-9"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{t("aiMetrics.actions.modelDetail")}</span>
              </Button>
            )}

            <RefreshButton
              variant="ghost"
              onRefresh={handleRefreshAll}
              isRefreshing={isRefetching}
              hasError={
                (canReadMetrics && isPerformanceTab && isPerfError) ||
                (canReadCameras && isPerformanceTab && camerasQuery.isError) ||
                (canReadModels && isModelsError)
              }
              iconClassName="h-3.5 w-3.5 sm:h-4 sm:w-4"
              className="gap-2 text-xs sm:text-sm h-8 sm:h-9"
            />
          </div>
        }
      />

      {authenticated && !hasSiteScope && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-accent/35 bg-accent/10 p-3.5 text-xs text-foreground"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <div>
            <p className="font-bold">{t("aiMetrics.missingSiteScopeTitle")}</p>
            <p className="mt-0.5 text-muted-foreground">{t("aiMetrics.missingSiteScopeDesc")}</p>
          </div>
        </div>
      )}

      {isPerfError && canReadMetrics && isPerformanceTab && (
        <p role="alert" className="rounded-xl border border-border/60 bg-surface p-3 text-sm text-foreground">
          {t("aiMetrics.performanceError")}
        </p>
      )}

      {/* Registry version banner */}
      <ActiveModelBanner
        activeVersion={activeVersion}
        modelName={activeModelName}
        loading={authLoading || (canReadModels && isModelsLoading)}
        canReadModels={authLoading || canReadModels}
        canTestModel={canTestModel}
        error={canReadModels && isModelsError}
        onOpenGuide={() => setGuideKey("active-model")}
      />

      {/* 2-Tab Navigation: Hiệu năng & Chỉ số AI | Quản trị Phiên bản Model */}
      <div
        role="tablist"
        aria-label={t("aiMetrics.title")}
        className="overflow-x-auto no-scrollbar flex items-center gap-1.5 sm:gap-2 border-b border-border/40 pb-2.5 dark:border-black/50"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "performance"}
          onClick={() => handleTabChange("performance")}
          className={`flex shrink-0 items-center gap-1.5 sm:gap-2 rounded-xl px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all duration-200 ${
            activeTab === "performance"
              ? "bg-surface-elevated text-primary shadow-[inset_2px_2px_4px_rgba(0,0,0,0.15),inset_-2px_-2px_4px_rgba(255,255,255,0.05)] dark:bg-card dark:text-primary dark:shadow-[inset_2px_2px_4px_rgba(0,0,0,0.7)]"
              : "text-muted-foreground hover:bg-surface-elevated/50 hover:text-foreground dark:hover:bg-card/50"
          }`}
        >
          <Activity
            className={`h-4 w-4 shrink-0 ${
              activeTab === "performance" ? "text-primary" : "text-muted-foreground"
            }`}
          />
          <span>{t("aiMetrics.tabs.performance")}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "governance"}
          onClick={() => handleTabChange("governance")}
          className={`flex shrink-0 items-center gap-1.5 sm:gap-2 rounded-xl px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all duration-200 ${
            activeTab === "governance"
              ? "bg-surface-elevated text-primary shadow-[inset_2px_2px_4px_rgba(0,0,0,0.15),inset_-2px_-2px_4px_rgba(255,255,255,0.05)] dark:bg-card dark:text-primary dark:shadow-[inset_2px_2px_4px_rgba(0,0,0,0.7)]"
              : "text-muted-foreground hover:bg-surface-elevated/50 hover:text-foreground dark:hover:bg-card/50"
          }`}
        >
          <Layers
            className={`h-4 w-4 shrink-0 ${
              activeTab === "governance" ? "text-primary" : "text-muted-foreground"
            }`}
          />
          <span>{t("aiMetrics.tabs.governance")}</span>
          {canReadModels && (
            <span
              className={`ml-0.5 rounded-full px-2 py-0.2 text-[10px] sm:text-xs font-mono font-bold ${
                activeTab === "governance"
                  ? "bg-primary/15 text-primary"
                  : "bg-surface text-muted-foreground dark:bg-muted"
              }`}
            >
              {allVersionsCount}
            </span>
          )}
        </button>
      </div>

      {activeTab === "performance" ? (
        <div className="space-y-4 sm:space-y-6">
          {/* Bento Console KPI Summary với hiệu ứng sunken và Panel giải thích chi tiết */}
          <AiMetricsKpiSummary
            performance={performance}
            alertQuality={alertQuality}
            loading={authLoading || isPerfLoading || (canReadReporting && reportSummaryQuery.isLoading)}
            selectedStat={selectedStat}
            onSelectStat={handleSelectStat}
            onNavigateToGovernance={() => handleTabChange("governance")}
          />

          {/* Filter Toolbar */}
          <AiMetricsToolbar
            models={models}
            selectedModelId={filter.modelId ?? ""}
            canReadModels={authLoading || canReadModels}
            onModelChange={handleModelChange}
            sites={sites}
            selectedSiteId={effectiveSiteId}
            showSiteSelector={showSiteSelector}
            canReadSites={authLoading || canReadSites}
            onSiteChange={handleSiteChange}
            cameras={cameras}
            cameraHealthItems={cameraHealthItems}
            selectedCameraId={filter.cameraId ?? ""}
            canReadCameras={authLoading || canReadCameras}
            onCameraChange={handleCameraChange}
            period={period}
            onPeriodChange={handlePeriodChange}
          />

          {/* 2-Column: Production Alert Quality (Left) & Per-Camera AI Health (Right) */}
          <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2 items-stretch">
            <div id="alert-quality" className="scroll-mt-20 h-full">
              <AlertQualityCard
                alertQuality={alertQuality}
                violationStats={canReadReporting ? (violationDistQuery.data ?? []) : []}
                canReadReporting={authLoading || canReadReporting}
                canTestModel={canTestModel}
                loading={
                  authLoading ||
                  (canReadReporting &&
                    (reportSummaryQuery.isLoading ||
                      violationDistQuery.isLoading ||
                      cameraRankingsQuery.isLoading))
                }
                onOpenGuide={() => setGuideKey("alert-quality")}
              />
            </div>

            <div id="camera-health" className="scroll-mt-20 h-full">
              <CameraAiHealthCard
                items={cameraHealthItems}
                selectedCameraId={filter.cameraId ?? ""}
                onSelectCamera={canReadMetrics ? handleCameraChange : undefined}
                loading={
                  authLoading ||
                  isPerfLoading ||
                  (canReadCameras && camerasQuery.isLoading)
                }
                onOpenGuide={() => setGuideKey("camera-health")}
              />
            </div>
          </div>

          {/* Inference Latency & FPS Stability Chart */}
          <div id="latency-timeline" className="scroll-mt-20">
            <LatencyChartCard
              latencyHistory={performance?.latencyHistory}
              avgLatencyMs={performance?.averageLatencyMs}
              minLatencyMs={performance?.minLatencyMs}
              maxLatencyMs={performance?.maxLatencyMs}
              p95LatencyMs={performance?.p95LatencyMs}
              e2eAlertLatencyMs={performance?.e2eAlertLatencyMs}
              avgFps={performance?.averageFps}
              loading={authLoading || isPerfLoading}
              onOpenGuide={() => setGuideKey("latency-chart")}
            />
          </div>
        </div>
      ) : (
        /* Model Governance & Registered Versions Table */
        <div id="model-governance" className="scroll-mt-20">
          <ModelGovernanceTable
            models={models}
            onDeploy={handleOpenDeploy}
            onViewDetail={(targetModelId) => setDetailModelId(targetModelId)}
            onAddVersion={(targetModelId) => {
              setVersionModalModelId(targetModelId);
              setIsCreateVersionOpen(true);
            }}
            onRefresh={canReadModels ? refetchModels : undefined}
            canReadModels={authLoading || canReadModels}
            error={canReadModels && isModelsError}
            onOpenGuide={() => setGuideKey("governance")}
            canDeploy={canManageModels}
            loading={authLoading || (canReadModels && isModelsLoading)}
            fetching={canReadModels && isModelsFetching}
          />
        </div>
      )}

      {/* Registry update confirmation */}
      <DeployModelDialog
        open={canManageModels && canReadModels && isDeployOpen}
        onOpenChange={setIsDeployOpen}
        activeVersion={activeVersion}
        candidateVersion={selectedCandidate}
        loading={deployMutation.isPending}
        onConfirm={async (modelId, versionId) => {
          await deployMutation.mutateAsync({ modelId, versionId });
        }}
      />

      <CreateAiModelModal
        open={canManageModels && isCreateModelOpen}
        models={models}
        onOpenChange={setIsCreateModelOpen}
        loading={createModelMutation.isPending}
        onSubmit={(dto) => createModelMutation.mutateAsync(dto)}
      />

      <CreateModelVersionModal
        open={canManageModels && canReadModels && isCreateVersionOpen}
        onOpenChange={(open) => {
          setIsCreateVersionOpen(open);
          if (!open) setVersionModalModelId(undefined);
        }}
        models={models}
        defaultModelId={versionModalModelId}
        loading={createVersionMutation.isPending}
        onSubmit={(modelId, dto) =>
          createVersionMutation.mutateAsync({ modelId, dto })
        }
      />

      <ModelDetailModal
        modelId={canReadModels ? detailModelId : null}
        onClose={() => setDetailModelId(null)}
      />

      <AiMetricsGuideModal
        openKey={guideKey}
        onClose={() => setGuideKey(null)}
        activeVersion={activeVersion}
        activeModelName={activeModelName}
      />

      {canExportDataset && (
        <ExportFeedbackDatasetModal
          open={isExportDatasetOpen}
          onOpenChange={setIsExportDatasetOpen}
          siteId={effectiveSiteId || undefined}
          cameraId={selectedCameraId || undefined}
          fromDate={dateRange.startDate}
          toDate={dateRange.endDate}
        />
      )}
    </div>
  );
}
