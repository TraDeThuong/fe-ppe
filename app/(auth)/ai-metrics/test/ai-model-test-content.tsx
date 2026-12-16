"use client";

import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AiTestHeader,
  EvidenceGalleryPanel,
  EvidenceLightboxModal,
  LiveStreamPanel,
  OfflinePlayerPanel,
} from "@/components/features/ai-test";
import {
  aiSandboxService,
  isAiEndpointNotFoundError,
} from "@/services/ai-test.service";
import { Loader } from "@/components/ui/loader";
import { ForbiddenView } from "@/components/features/app-shell/forbidden-view";
import { useAuth } from "@/contexts/AuthContext";
import { canAccessAiSandbox } from "@/config/navigation";
import { useLocale } from "@/providers/locale-provider";
import type {
  AiTestViewTab,
  EvidenceItem,
  JobSummary,
  ModelInfo,
} from "@/types/ai-test.types";

const AI_TEST_KEYS = {
  models: ["ai-test", "models"] as const,
  liveConfig: ["ai-test", "live-config"] as const,
  jobs: ["ai-test", "jobs"] as const,
};

export default function AiModelTestContent() {
  const { status, user } = useAuth();
  if (status !== "authenticated" || !user) {
    return (
      <div className="flex min-h-[400px] items-center justify-center text-muted-foreground">
        <Loader showLabel />
      </div>
    );
  }
  if (!canAccessAiSandbox(user.permissions, user.role)) return <ForbiddenView />;
  return <AiSandboxStudio />;
}

function AiSandboxStudio() {
  const { t } = useLocale();
  const [activeTab, setActiveTab] = useState<AiTestViewTab>("live");
  const [liveRefreshNonce, setLiveRefreshNonce] = useState<number>(0);

  const [activeLiveCameraId, setActiveLiveCameraId] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  const [liveEvidences, setLiveEvidences] = useState<EvidenceItem[]>([]);
  const [jobEvidences, setJobEvidences] = useState<EvidenceItem[]>([]);

  const [seekRequest, setSeekRequest] = useState<{
    timeSec: number;
    nonce: number;
  } | null>(null);

  const [lightbox, setLightbox] = useState<{
    open: boolean;
    items: EvidenceItem[];
    index: number;
  }>({
    open: false,
    items: [],
    index: 0,
  });

  const modelsQuery = useQuery<ModelInfo[]>({
    queryKey: AI_TEST_KEYS.models,
    queryFn: ({ signal }) => aiSandboxService.getModels({ signal }),
    staleTime: 30_000,
    retry: false,
  });

  const liveConfigQuery = useQuery({
    queryKey: AI_TEST_KEYS.liveConfig,
    queryFn: async ({ signal }) => {
      try {
        return await aiSandboxService.getLiveRuntimeConfig({ signal });
      } catch (err) {
        if (isAiEndpointNotFoundError(err)) {
          // Proxy trả { supported: false } khi sandbox cũ chưa có /live/config
          return {
            supported: false,
            offline_jobs_supported: true,
            max_sessions: null as unknown as number,
            active_sessions: 0,
            dispatch_enabled: false,
            auto_sync_enabled: false,
            sync_interval_s: 30,
          };
        }
        throw err;
      }
    },
    enabled: modelsQuery.isSuccess,
    staleTime: 30_000,
    retry: false,
  });

  const backendOnline = !modelsQuery.isError;
  const backendError = modelsQuery.isError
    ? modelsQuery.error instanceof Error
      ? modelsQuery.error.message
      : t("aiTest.errors.connectFailed")
    : null;
  const models = modelsQuery.data ?? [];
  const maxSessions =
    typeof liveConfigQuery.data?.max_sessions === "number"
      ? liveConfigQuery.data.max_sessions
      : null;
  const dispatchEnabled = Boolean(liveConfigQuery.data?.dispatch_enabled);
  const offlineJobsSupported = liveConfigQuery.data
    ? liveConfigQuery.data.offline_jobs_supported !== false
    : true;

  const jobsQuery = useQuery<JobSummary[]>({
    queryKey: AI_TEST_KEYS.jobs,
    queryFn: ({ signal }) => aiSandboxService.listJobs({ signal }),
    enabled: modelsQuery.isSuccess && activeTab === "player" && offlineJobsSupported,
    staleTime: 15_000,
    retry: false,
  });

  const jobs = jobsQuery.data ?? [];
  const isRefreshing =
    modelsQuery.isFetching ||
    liveConfigQuery.isFetching ||
    (activeTab === "player" && offlineJobsSupported && jobsQuery.isFetching);

  const refreshMetadata = useCallback(async () => {
    setLiveRefreshNonce((prev) => prev + 1);
    await Promise.all([
      modelsQuery.refetch(),
      liveConfigQuery.refetch(),
      ...(activeTab === "player" && offlineJobsSupported ? [jobsQuery.refetch()] : []),
    ]);
  }, [activeTab, jobsQuery, liveConfigQuery, modelsQuery, offlineJobsSupported]);

  const refreshJobsOnly = useCallback(async () => {
    if (!offlineJobsSupported) return;
    await jobsQuery.refetch();
  }, [jobsQuery, offlineJobsSupported]);

  const combinedEvidences = useMemo<EvidenceItem[]>(
    () => [...liveEvidences, ...jobEvidences],
    [liveEvidences, jobEvidences],
  );

  const handleOpenLightbox = useCallback((items: EvidenceItem[], index: number) => {
    setLightbox({
      open: true,
      items,
      index: Math.max(0, Math.min(index, items.length - 1)),
    });
  }, []);

  const handleSeekToJobTime = useCallback((timeSec: number) => {
    setActiveTab("player");
    setSeekRequest({ timeSec, nonce: Date.now() });
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 pb-10">
      <AiTestHeader
        activeTab={activeTab}
        onTabChange={setActiveTab}
        backendOnline={backendOnline}
        backendError={backendError}
        models={models}
        activeLiveCameraId={activeLiveCameraId}
        activeJobId={activeJobId}
        offlineJobsSupported={offlineJobsSupported}
        galleryCount={combinedEvidences.length}
        isRefreshing={isRefreshing}
        onRefreshAll={() => {
          void refreshMetadata();
        }}
      />

      <section className={activeTab === "live" ? "block" : "hidden"}>
        <LiveStreamPanel
          isActive={activeTab === "live"}
          models={models}
          maxSessions={maxSessions}
          dispatchEnabled={dispatchEnabled}
          liveUploadSupported={backendOnline}
          activeCameraId={activeLiveCameraId}
          refreshNonce={liveRefreshNonce}
          onActiveCameraChange={setActiveLiveCameraId}
          onLiveEvidencesChange={setLiveEvidences}
          onInspectEvidence={handleOpenLightbox}
          onOpenGallery={() => setActiveTab("gallery")}
        />
      </section>

      <section className={activeTab === "player" ? "block" : "hidden"}>
        <OfflinePlayerPanel
          models={models}
          jobs={jobs}
          backendOnline={backendOnline}
          offlineJobsSupported={offlineJobsSupported}
          onRefreshJobs={refreshJobsOnly}
          activeJobId={activeJobId}
          onActiveJobChange={setActiveJobId}
          onJobEvidencesChange={setJobEvidences}
          onInspectEvidence={handleOpenLightbox}
          externalSeekTimeSec={seekRequest}
        />
      </section>

      <section className={activeTab === "gallery" ? "block" : "hidden"}>
        <EvidenceGalleryPanel
          items={combinedEvidences}
          onInspectEvidence={handleOpenLightbox}
          onSeekToJobTime={handleSeekToJobTime}
        />
      </section>

      <EvidenceLightboxModal
        open={lightbox.open}
        items={lightbox.items}
        activeIndex={lightbox.index}
        onClose={() => setLightbox((prev) => ({ ...prev, open: false }))}
        onChangeIndex={(nextIndex) =>
          setLightbox((prev) => ({ ...prev, index: nextIndex }))
        }
        onSeekToJobTime={handleSeekToJobTime}
      />
    </div>
  );
}
