"use client";

import { useState } from "react";
import { Activity, Clock, Database, ExternalLink, FileText, HardDrive, Info, Layers, Radio, Server, Shield, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { env } from "@/config/env";
import { useAuth } from "@/contexts/AuthContext";
import { useCan } from "@/hooks/use-can";
import { isAdminRole } from "@/lib/roles";
import { SYSTEM_CONFIG_KEYS } from "@/lib/system-config";
import { toast } from "@/lib/toast";
import { useLocale } from "@/providers/locale-provider";
import { mediaService } from "@/services/media.service";
import type { CleanupFilesResponse, SystemConfigItem, SystemHealthReport } from "@/types";

export const DEFAULT_UNCONFIRMED_MAX_AGE_HOURS = 24;
export const MIN_SOFT_DELETED_RETENTION_DAYS = 30;

export function buildOrphanCleanupPayload(
  unconfirmedMaxAgeHours = DEFAULT_UNCONFIRMED_MAX_AGE_HOURS,
  softDeletedRetentionDays = MIN_SOFT_DELETED_RETENTION_DAYS,
) {
  const safeHours =
    Number.isFinite(unconfirmedMaxAgeHours) && unconfirmedMaxAgeHours >= 1
      ? Math.floor(unconfirmedMaxAgeHours)
      : DEFAULT_UNCONFIRMED_MAX_AGE_HOURS;
  const safeDays =
    Number.isFinite(softDeletedRetentionDays) &&
    softDeletedRetentionDays >= MIN_SOFT_DELETED_RETENTION_DAYS
      ? Math.floor(softDeletedRetentionDays)
      : MIN_SOFT_DELETED_RETENTION_DAYS;
  return {
    unconfirmedMaxAgeHours: safeHours,
    softDeletedRetentionDays: safeDays,
  };
}

export function normalizeCleanupCounts(res: CleanupFilesResponse) {
  return {
    unconfirmedCleaned: res.unconfirmedCleaned ?? res.unconfirmedDeleted ?? 0,
    softDeletedCleaned: res.softDeletedCleaned ?? res.softDeletedPurged ?? 0,
    cleanedAt: res.cleanedAt,
  };
}

export function AdminOrphanMediaCleanupDialog({
  open,
  onClose,
  onCompleted,
}: {
  open: boolean;
  onClose: () => void;
  onCompleted?: (result: ReturnType<typeof normalizeCleanupCounts>) => void;
}) {
  const { locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const [unconfirmedHoursInput, setUnconfirmedHoursInput] = useState(
    String(DEFAULT_UNCONFIRMED_MAX_AGE_HOURS),
  );
  const [retentionDaysInput, setRetentionDaysInput] = useState(
    String(MIN_SOFT_DELETED_RETENTION_DAYS),
  );
  const [loading, setLoading] = useState(false);

  const normalizeInputs = () => {
    const payload = buildOrphanCleanupPayload(
      Number(unconfirmedHoursInput),
      Number(retentionDaysInput),
    );
    setUnconfirmedHoursInput(String(payload.unconfirmedMaxAgeHours));
    setRetentionDaysInput(String(payload.softDeletedRetentionDays));
    return payload;
  };

  const handleConfirm = async () => {
    setLoading(true);
    try {
      const payload = normalizeInputs();
      const res = await mediaService.cleanupOrphanFiles(payload);
      const summary = normalizeCleanupCounts(res);
      toast.success(
        isVietnamese
          ? `Đã dọn dẹp ${summary.unconfirmedCleaned} tệp chưa xác nhận và ${summary.softDeletedCleaned} tệp đã xóa mềm.`
          : `Cleaned ${summary.unconfirmedCleaned} unconfirmed files and ${summary.softDeletedCleaned} soft-deleted files.`,
      );
      onCompleted?.(summary);
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error && err.message
          ? err.message
          : isVietnamese
            ? "Dọn dẹp tệp mồ côi thất bại."
            : "Failed to cleanup orphan media files.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={handleConfirm}
      variant="warning"
      loading={loading}
      icon={<Trash2 className="h-5 w-5" />}
      title={isVietnamese ? "Dọn dẹp tệp mồ côi" : "Cleanup Orphan Media"}
      description={
        isVietnamese
          ? "Xóa vĩnh viễn các tệp tải lên chưa xác nhận quá hạn và các tệp đã xóa mềm vượt quá thời gian lưu giữ tối thiểu 30 ngày trên Object Storage."
          : "Permanently purge expired unconfirmed uploads and soft-deleted media files older than the mandatory 30-day retention floor."
      }
      confirmText={isVietnamese ? "Chạy dọn dẹp" : "Run Cleanup"}
    >
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-border/40 bg-surface/60 p-3 text-xs sm:grid-cols-2">
        <label className="space-y-1">
          <span className="block font-semibold text-foreground">
            {isVietnamese
              ? "Tệp chưa xác nhận (giờ)"
              : "Unconfirmed max age (hours)"}
          </span>
          <input
            type="number"
            min={1}
            step={1}
            value={unconfirmedHoursInput}
            onChange={(e) => setUnconfirmedHoursInput(e.target.value)}
            onBlur={() => {
              const payload = buildOrphanCleanupPayload(
                Number(unconfirmedHoursInput),
                Number(retentionDaysInput),
              );
              setUnconfirmedHoursInput(String(payload.unconfirmedMaxAgeHours));
            }}
            disabled={loading}
            className="w-full rounded-lg border border-border/50 bg-background px-2.5 py-1.5 font-mono text-xs text-foreground"
          />
        </label>
        <label className="space-y-1">
          <span className="block font-semibold text-foreground">
            {isVietnamese
              ? "Lưu giữ xóa mềm (≥ 30 ngày)"
              : "Soft-delete retention (≥ 30 days)"}
          </span>
          <input
            type="number"
            min={MIN_SOFT_DELETED_RETENTION_DAYS}
            step={1}
            value={retentionDaysInput}
            onChange={(e) => setRetentionDaysInput(e.target.value)}
            onBlur={() => {
              const payload = buildOrphanCleanupPayload(
                Number(unconfirmedHoursInput),
                Number(retentionDaysInput),
              );
              setRetentionDaysInput(String(payload.softDeletedRetentionDays));
            }}
            disabled={loading}
            className="w-full rounded-lg border border-border/50 bg-background px-2.5 py-1.5 font-mono text-xs text-foreground"
          />
        </label>
      </div>
    </ConfirmDialog>
  );
}

export interface SystemInfoPanelProps {
  healthReport?: SystemHealthReport;
  configs?: SystemConfigItem[];
  onOpenCleanupMedia?: () => void;
  lastCleanupResult?: ReturnType<typeof normalizeCleanupCounts> | null;
}

export function SystemInfoPanel({
  healthReport,
  configs = [],
  onOpenCleanupMedia,
  lastCleanupResult,
}: SystemInfoPanelProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const { user } = useAuth();
  const can = useCan();
  const canCleanupMedia = isAdminRole(user?.role) && can("FILE_MANAGE");
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [localLastCleanup, setLocalLastCleanup] = useState<ReturnType<
    typeof normalizeCleanupCounts
  > | null>(null);
  const lastCleanup = lastCleanupResult ?? localLastCleanup;

  const healthy = healthReport?.healthyCount ?? 0;
  const total = healthReport?.totalServices ?? 0;
  const latency = healthReport?.averageLatencyMs ?? 0;
  const identityService = healthReport?.services?.find(
    (s) => s.serviceCode === "identity-service",
  );
  const databaseService =
    healthReport?.services?.find((s) => s.serviceCode === "postgres-db") ??
    identityService;
  const redisService = healthReport?.services?.find(
    (s) => s.serviceCode === "redis-cache",
  );
  const storageService = healthReport?.services?.find(
    (s) => s.serviceCode === "minio-storage",
  );
  const readinessVersion =
    typeof identityService?.details?.version === "string"
      ? identityService.details.version
      : undefined;
  const runtimeEnvironment =
    typeof identityService?.details?.environment === "string"
      ? identityService.details.environment
      : undefined;
  const timezoneConfig = configs.find(
    (item) => item.key === SYSTEM_CONFIG_KEYS.timezone,
  );
  const serverTimezone =
    typeof timezoneConfig?.value === "string" && timezoneConfig.value.trim()
      ? timezoneConfig.value.trim()
      : Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Ho_Chi_Minh";
  const gatewayRoot = env.apiBaseUrl.replace(/\/api\/v1\/?$/, "");
  const docsUrl = `${gatewayRoot}/api/docs`;
  const securityTxtUrl = `${gatewayRoot}/.well-known/security.txt`;

  const formatNodeStatus = (
    status: string | undefined,
    latencyMs: number | undefined,
    labelPrefix: string,
    fallback: string,
  ): string => {
    if (status === "HEALTHY") {
      return isVietnamese
        ? `${labelPrefix} Sẵn sàng (${latencyMs ?? "--"}ms)`
        : `${labelPrefix} Healthy (${latencyMs ?? "--"}ms)`;
    }
    if (status === "DEGRADED") {
      return isVietnamese
        ? `${labelPrefix} Phản hồi chậm (${latencyMs ?? "--"}ms)`
        : `${labelPrefix} Slow (${latencyMs ?? "--"}ms)`;
    }
    if (status === "DOWN") {
      return isVietnamese ? `${labelPrefix} Mất kết nối` : `${labelPrefix} Offline`;
    }
    return fallback;
  };

  const infoItems = [
    {
      label: t("system.platform.version"),
      value: readinessVersion
        ? `v${readinessVersion}`
        : isVietnamese
          ? "Đang đồng bộ từ Gateway..."
          : "Syncing from Gateway...",
      icon: Layers,
    },
    {
      label: t("system.platform.environment"),
      value: runtimeEnvironment
        ? `${runtimeEnvironment} · ${gatewayRoot}`
        : gatewayRoot || "Traefik Gateway",
      icon: Info,
    },
    {
      label: t("system.platform.timezone"),
      value: serverTimezone,
      icon: Clock,
    },
    {
      label: t("system.platform.database"),
      value: formatNodeStatus(
        databaseService?.status,
        databaseService?.latencyMs,
        "PostgreSQL",
        databaseService?.status ?? "CHECKING",
      ),
      icon: Database,
    },
    {
      label: t("system.platform.cache"),
      value: formatNodeStatus(
        redisService?.status,
        redisService?.latencyMs,
        "Redis",
        redisService?.status ?? "CHECKING",
      ),
      icon: Radio,
    },
    {
      label: t("system.platform.storage"),
      value: formatNodeStatus(
        storageService?.status,
        storageService?.latencyMs,
        "MinIO S3",
        "MinIO S3",
      ),
      icon: HardDrive,
    },
    {
      label: t("system.platform.clusterHealth"),
      value: total > 0 ? t("system.platform.clusterHealthValue", { healthy, total }) : "--",
      icon: Server,
    },
    {
      label: t("system.platform.networkLatency"),
      value: total > 0 ? t("system.platform.networkLatencyValue", { latency }) : "-- ms",
      icon: Activity,
    },
  ];

  return (
<div className="space-y-5">
  {/* =========================================================
      1. NEUMORPHIC PLATFORM HEADER & EXTERNAL DOC LINKS
  ========================================================= */}
  <section className="relative overflow-hidden rounded-[24px] border border-white/65 bg-surface p-4 sm:p-5 shadow-[8px_8px_18px_var(--shadow-dark),-8px_-8px_18px_rgba(255,255,255,0.85)] dark:border-white/[0.06] dark:bg-card dark:shadow-[8px_8px_20px_rgba(0,0,0,0.55),-3px_-3px_10px_rgba(255,255,255,0.03)]">
    {/* Specular Rim Top Highlight */}
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-8 top-0 h-[2px] bg-gradient-to-r from-transparent via-primary/40 to-transparent"
    />

    <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3.5">
        {/* Extruded + Debossed Emblem Pod */}
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] border border-white/70 bg-surface text-primary shadow-[4px_4px_10px_var(--shadow-dark),-4px_-4px_10px_rgba(255,255,255,0.9)] dark:border-white/[0.06] dark:bg-card dark:shadow-[4px_4px_10px_rgba(0,0,0,0.5)]">
          <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-primary/[0.08] shadow-[inset_2px_2px_4px_var(--shadow-dark),inset_-2px_-2px_4px_rgba(255,255,255,0.75)] dark:shadow-[inset_2px_2px_5px_rgba(0,0,0,0.65)]">
            <Info className="h-4.5 w-4.5" />
          </div>
        </div>

        <div className="min-w-0">
          <h3 className="truncate text-sm font-extrabold tracking-tight text-foreground sm:text-[15px]">
            {t("system.platform.title")}
          </h3>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {t("system.platform.subTitle")}
          </p>
        </div>
      </div>

      {/* Tactile External Links */}
      <div className="flex flex-wrap items-center gap-2.5">
        {process.env.NODE_ENV !== "production" && (
          <a
            href={docsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-[13px] border border-primary/25 bg-primary/[0.08] px-3.5 text-xs font-extrabold text-primary shadow-[4px_4px_10px_var(--shadow-dark),-4px_-4px_10px_rgba(255,255,255,0.85)] transition-all duration-150 hover:bg-primary/15 active:shadow-[inset_3px_3px_7px_var(--shadow-dark),inset_-3px_-3px_7px_rgba(255,255,255,0.85)] dark:bg-primary/15 dark:shadow-[4px_4px_10px_rgba(0,0,0,0.5),-2px_-2px_6px_rgba(255,255,255,0.03)]"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Swagger API Docs</span>
            <ExternalLink className="h-3 w-3 opacity-80" />
          </a>
        )}

        <a
          href={securityTxtUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-1.5 rounded-[13px] border border-white/70 bg-surface px-3.5 text-xs font-extrabold text-foreground shadow-[4px_4px_10px_var(--shadow-dark),-4px_-4px_10px_rgba(255,255,255,0.85)] transition-all duration-150 hover:text-primary active:shadow-[inset_3px_3px_7px_var(--shadow-dark),inset_-3px_-3px_7px_rgba(255,255,255,0.85)] dark:border-white/[0.06] dark:bg-card dark:shadow-[4px_4px_10px_rgba(0,0,0,0.45),-2px_-2px_6px_rgba(255,255,255,0.03)]"
        >
          <Shield className="h-3.5 w-3.5 text-primary" />
          <span>security.txt</span>
          <ExternalLink className="h-3 w-3 text-muted-foreground" />
        </a>
      </div>
    </div>
  </section>

  {/* =========================================================
      2. TELEMETRY & ENVIRONMENT INFO CARDS GRID
  ========================================================= */}
  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
    {infoItems.map((item) => {
      const Icon = item.icon;

      return (
        <div
          key={item.label}
          className="group relative flex items-center gap-3.5 overflow-hidden rounded-[22px] border border-white/65 bg-surface p-4 shadow-[7px_7px_16px_var(--shadow-dark),-7px_-7px_16px_rgba(255,255,255,0.85)] transition-all duration-300 hover:-translate-y-0.5 dark:border-white/[0.06] dark:bg-card dark:shadow-[7px_7px_18px_rgba(0,0,0,0.55),-3px_-3px_8px_rgba(255,255,255,0.03)]"
        >
          {/* Extruded + Debossed Icon Pod */}
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] border border-white/70 bg-surface text-primary shadow-[4px_4px_9px_var(--shadow-dark),-4px_-4px_9px_rgba(255,255,255,0.9)] dark:border-white/[0.06] dark:bg-card dark:shadow-[4px_4px_10px_rgba(0,0,0,0.55)]">
            <div className="flex h-8.5 w-8.5 items-center justify-center rounded-[11px] bg-primary/[0.08] shadow-[inset_2px_2px_4px_var(--shadow-dark),inset_-2px_-2px_4px_rgba(255,255,255,0.75)] dark:shadow-[inset_2px_2px_5px_rgba(0,0,0,0.65)]">
              <Icon className="h-4.5 w-4.5" />
            </div>
          </div>

          {/* Label & Recessed Value Plate */}
          <div className="min-w-0 flex-1 space-y-1.5">
            <span className="block truncate px-0.5 text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              {item.label}
            </span>

            <div className="rounded-[11px] bg-background/65 px-2.5 py-1.5 shadow-[inset_2px_2px_5px_var(--shadow-dark),inset_-2px_-2px_5px_rgba(255,255,255,0.8)] dark:bg-black/35 dark:shadow-[inset_2px_2px_6px_rgba(0,0,0,0.7)]">
              <p
                title={String(item.value)}
                className="truncate font-mono text-xs font-extrabold text-foreground"
              >
                {item.value}
              </p>
            </div>
          </div>
        </div>
      );
    })}
  </div>

  {canCleanupMedia && (
    <section
      data-testid="admin-orphan-media-cleanup"
      className="rounded-[22px] border border-warning/30 bg-surface p-4 sm:p-5 shadow-[7px_7px_16px_var(--shadow-dark),-7px_-7px_16px_rgba(255,255,255,0.85)] dark:bg-card"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-warning" />
            <h4 className="text-sm font-extrabold text-foreground">
              {isVietnamese
                ? "Dọn dẹp tệp mồ côi trên Object Storage"
                : "Cleanup Orphan Media on Object Storage"}
            </h4>
          </div>
          <p className="text-xs text-muted-foreground">
            {isVietnamese
              ? "Thu hồi dung lượng MinIO từ các tệp chưa xác nhận (> 24h) và tệp đã xóa mềm (≥ 30 ngày)."
              : "Reclaim MinIO storage from unconfirmed uploads (> 24h) and soft-deleted files (≥ 30 days)."}
          </p>
          {lastCleanup && (
            <p className="text-xs font-semibold text-success">
              {isVietnamese
                ? `Lần chạy gần nhất: ${lastCleanup.unconfirmedCleaned} tệp chưa xác nhận · ${lastCleanup.softDeletedCleaned} tệp đã xóa mềm.`
                : `Last run: ${lastCleanup.unconfirmedCleaned} unconfirmed · ${lastCleanup.softDeletedCleaned} soft-deleted purged.`}
            </p>
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => (onOpenCleanupMedia ? onOpenCleanupMedia() : setCleanupOpen(true))}
          className="shrink-0 gap-1.5 rounded-xl border-warning/40 text-xs font-bold text-warning hover:bg-warning/10"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>
            {isVietnamese ? "Dọn dẹp tệp mồ côi" : "Cleanup Orphan Media"}
          </span>
        </Button>
      </div>

      {!onOpenCleanupMedia && (
        <AdminOrphanMediaCleanupDialog
          open={cleanupOpen}
          onClose={() => setCleanupOpen(false)}
          onCompleted={setLocalLastCleanup}
        />
      )}
    </section>
  )}
</div>
  );
}
