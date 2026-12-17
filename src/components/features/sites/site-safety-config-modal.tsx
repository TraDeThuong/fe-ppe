"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertOctagon,
  Cpu,
  HardHat,
  Loader2,
  Save,
  Shield,
  Shirt,
  Timer,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/form";
import { useAuth } from "@/contexts/AuthContext";
import { useSiteSafetyConfig, useUpdateSiteSafetyConfig } from "@/hooks/sites";
import { useCan } from "@/hooks/use-can";
import { useLocale } from "@/providers/locale-provider";
import { aiMetricsService } from "@/services/ai-metrics.service";
import {
  clampSiteConfirmationDuration,
  formatModelVersionLabel,
  isAdminRole,
  resolveSiteConfirmationDurations,
} from "./site-helpers";
import type { AiModelDto, SiteItem, UpdateSiteSafetyConfigPayload } from "@/types";

export interface SiteSafetyConfigModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  site: SiteItem | null;
}

function safeClampDuration(value: number | null | undefined, fallback: number): number {
  if (typeof clampSiteConfirmationDuration === "function") {
    return clampSiteConfirmationDuration(value, fallback);
  }
  const num = Number(value);
  if (value == null || !Number.isFinite(num)) return fallback;
  return Number(Math.min(60, Math.max(1, num)).toFixed(1));
}

function safeResolveDurations(source?: {
  helmetConfirmationDuration?: number | null;
  confirmationDuration?: number | null;
  vestConfirmationDuration?: number | null;
  restrictedAreaConfirmationDuration?: number | null;
} | null) {
  if (typeof resolveSiteConfirmationDurations === "function") {
    return resolveSiteConfirmationDurations(source);
  }
  const helmetConfirmationDuration = safeClampDuration(
    source?.helmetConfirmationDuration ?? source?.confirmationDuration,
    2,
  );
  return {
    helmetConfirmationDuration,
    vestConfirmationDuration: safeClampDuration(
      source?.vestConfirmationDuration,
      4,
    ),
    // Thiếu trường Vùng cấm -> fallback theo Mũ đang hiệu lực
    restrictedAreaConfirmationDuration: safeClampDuration(
      source?.restrictedAreaConfirmationDuration,
      helmetConfirmationDuration,
    ),
  };
}

export function SiteSafetyConfigModal({
  open,
  onOpenChange,
  site,
}: SiteSafetyConfigModalProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const { user: currentUser } = useAuth();
  const can = useCan();
  const canManage = can("PPE_SAFETY_CONFIG_MANAGE");
  const canReadSafety = can("PPE_SAFETY_CONFIG_READ") || canManage;
  const canReadModels = can("PPE_MODEL_READ");
  const canChangeAiModel = isAdminRole(currentUser?.role) || can("PPE_MODEL_MANAGE");
  const isSiteActive = site?.status === "ACTIVE";

  const { data: config, isLoading: configLoading } = useSiteSafetyConfig(
    site?.id || "",
    open && Boolean(site?.id) && canReadSafety,
  );
  const { data: aiModels = [] } = useQuery<AiModelDto[]>({
    queryKey: ["ai-models", "list"],
    queryFn: () => aiMetricsService.getAiModels(),
    enabled: open && canReadModels,
    staleTime: 60_000,
  });

  const updateConfig = useUpdateSiteSafetyConfig();

  const [enableNoHelmet, setEnableNoHelmet] = useState(true);
  const [enableNoVest, setEnableNoVest] = useState(true);
  const [enableRestrictedArea, setEnableRestrictedArea] = useState(true);
  const [helmetConfirmationDuration, setHelmetConfirmationDuration] = useState(2);
  const [vestConfirmationDuration, setVestConfirmationDuration] = useState(4);
  const [
    restrictedAreaConfirmationDuration,
    setRestrictedAreaConfirmationDuration,
  ] = useState(2);
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.8);
  const [cooldownDuration, setCooldownDuration] = useState(30);
  const [modelVersionId, setModelVersionId] = useState<string>("");

  useEffect(() => {
    const src = config || site?.safetyConfigs?.[0];
    if (src) {
      const durations = safeResolveDurations(src);
      setEnableNoHelmet(src.enableNoHelmet ?? true);
      setEnableNoVest(src.enableNoVest ?? true);
      setEnableRestrictedArea(src.enableRestrictedArea ?? true);
      setHelmetConfirmationDuration(durations.helmetConfirmationDuration);
      setVestConfirmationDuration(durations.vestConfirmationDuration);
      setRestrictedAreaConfirmationDuration(
        durations.restrictedAreaConfirmationDuration,
      );
      setConfidenceThreshold(Number(src.confidenceThreshold) || 0.8);
      setCooldownDuration(src.cooldownDuration ?? 30);
      setModelVersionId(src.modelVersionId ?? "");
    }
  }, [config, site]);

  const modelVersions = aiModels.flatMap((model) =>
    (model.versions || []).map((ver) => ({
      id: ver.id,
      label: formatModelVersionLabel(model.name, ver.version, ver.status, isVietnamese),
    })),
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site || !canManage || !isSiteActive) return;

    const safeHelmetDuration = safeClampDuration(
      helmetConfirmationDuration,
      2,
    );
    const safeVestDuration = safeClampDuration(
      vestConfirmationDuration,
      4,
    );
    const safeRestrictedAreaDuration = safeClampDuration(
      restrictedAreaConfirmationDuration,
      safeHelmetDuration,
    );

    const payload: UpdateSiteSafetyConfigPayload = {
      enableNoHelmet,
      enableNoVest,
      enableRestrictedArea,
      helmetConfirmationDuration: safeHelmetDuration,
      confirmationDuration: safeHelmetDuration,
      vestConfirmationDuration: safeVestDuration,
      restrictedAreaConfirmationDuration: safeRestrictedAreaDuration,
      confidenceThreshold,
      cooldownDuration,
      ...(canChangeAiModel
        ? { modelVersionId: modelVersionId ? modelVersionId : null }
        : {}),
    };

    try {
      await updateConfig.mutateAsync({
        siteId: site.id,
        payload,
      });

      onOpenChange(false);
    } catch {
      // Mutation toast handles API errors; keep modal open so the user can retry.
    }
  };

  const disabled = !canManage || !isSiteActive || configLoading || updateConfig.isPending;
  const siteStatusLabel =
    site?.status === "INACTIVE"
      ? t("sites.status.inactive")
      : site?.status === "COMPLETED"
        ? t("sites.status.completed")
        : site?.status === "ARCHIVED"
          ? t("sites.status.archived")
          : t("sites.status.active");

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t("sites.safetyConfig.title")}
      description={t("sites.safetyConfig.desc")}
      icon={<Shield className="h-5 w-5 text-primary" />}
      size="md"
      preventClose={updateConfig.isPending}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={updateConfig.isPending}
            className="w-full sm:w-auto"
          >
            {canManage ? t("common.cancel") : isVietnamese ? "Đóng" : "Close"}
          </Button>

          {canManage && (
            <Button
              type="submit"
              form="site-safety-config-form"
              variant="primary"
              disabled={disabled}
              className="flex w-full items-center justify-center gap-2 sm:w-auto"
            >
              {updateConfig.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>{t("sites.safetyConfig.save")}</span>
            </Button>
          )}
        </div>
      }
    >
      <form id="site-safety-config-form" onSubmit={handleSave} className="space-y-5">
        {/* Site Header Banner */}
        <div className="flex items-center justify-between rounded-xl border border-border/40 bg-surface/60 p-3">
          <span className="font-mono text-xs font-bold text-primary">
            {site?.code}
          </span>
          <span className="text-xs font-semibold text-foreground">
            {site?.name}
          </span>
        </div>

        {!isSiteActive && site && (
          <div className="rounded-xl border border-amber-300/70 bg-amber-100/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-300">
            {isVietnamese
              ? `Công trường đang ở trạng thái ${siteStatusLabel}. Chỉ công trường đang hoạt động mới được chỉnh sửa quy tắc.`
              : `Site status is ${siteStatusLabel}. Only active sites can update safety rules.`}
          </div>
        )}

        {/* Mandatory PPE Toggles */}
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t("sites.safetyConfig.mandatoryPpe")}
          </p>

          <div className="space-y-2">
            {/* Hard Hat */}
            <div className="flex items-center justify-between rounded-xl border border-border/30 bg-surface/40 p-3 shadow-nm-inset">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <HardHat className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-bold text-foreground">{t("sites.safetyConfig.hardHatTitle")}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {t("sites.safetyConfig.hardHatDesc")}
                  </p>
                </div>
              </div>
              <Switch
                id="modal-toggle-no-helmet"
                checked={enableNoHelmet}
                disabled={disabled}
                onCheckedChange={setEnableNoHelmet}
                size="sm"
              />
            </div>

            {/* Safety Vest */}
            <div className="flex items-center justify-between rounded-xl border border-border/30 bg-surface/40 p-3 shadow-nm-inset">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100/85 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                  <Shirt className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-bold text-foreground">{t("sites.safetyConfig.vestTitle")}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {t("sites.safetyConfig.vestDesc")}
                  </p>
                </div>
              </div>
              <Switch
                id="modal-toggle-no-vest"
                checked={enableNoVest}
                disabled={disabled}
                onCheckedChange={setEnableNoVest}
                size="sm"
              />
            </div>

            {/* Restricted Area Alert */}
            <div className="flex items-center justify-between rounded-xl border border-border/30 bg-surface/40 p-3 shadow-nm-inset">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-danger/10 text-danger">
                  <AlertOctagon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-bold text-foreground">{t("sites.safetyConfig.restrictedTitle")}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {t("sites.safetyConfig.restrictedDesc")}
                  </p>
                </div>
              </div>
              <Switch
                id="modal-toggle-restricted"
                checked={enableRestrictedArea}
                disabled={disabled}
                onCheckedChange={setEnableRestrictedArea}
                size="sm"
              />
            </div>
          </div>
        </div>

        {/* Temporal Confirmation (Helmet, Vest & Restricted Area), AI Confidence & Cooldown */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 rounded-2xl border border-border/40 bg-surface/40 p-4">
          {/* Helmet Confirmation Duration (NO_HELMET) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="modal-range-helmet"
                className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"
              >
                <HardHat className="h-3.5 w-3.5 text-primary" />
                <span>{t("sites.safetyConfig.confirmHelmet")}</span>
              </label>
              <span className="font-mono text-xs font-bold text-primary">
                {helmetConfirmationDuration}s
              </span>
            </div>
            <input
              id="modal-range-helmet"
              type="range"
              min={1}
              max={60}
              step={0.5}
              value={helmetConfirmationDuration}
              disabled={disabled}
              onChange={(e) =>
                setHelmetConfirmationDuration(Number(e.target.value))
              }
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-surface shadow-[inset_2px_2px_4px_rgba(0,0,0,0.12)] accent-primary dark:bg-black/50"
            />
            <p className="text-[10px] text-muted-foreground">
              {t("sites.safetyConfig.confirmHelmetHelp")}
            </p>
          </div>

          {/* Vest Confirmation Duration (NO_VEST) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="modal-range-vest"
                className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"
              >
                <Shirt className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" />
                <span>{t("sites.safetyConfig.confirmVest")}</span>
              </label>
              <span className="font-mono text-xs font-bold text-amber-800 dark:text-amber-300">
                {vestConfirmationDuration}s
              </span>
            </div>
            <input
              id="modal-range-vest"
              type="range"
              min={1}
              max={60}
              step={0.5}
              value={vestConfirmationDuration}
              disabled={disabled}
              onChange={(e) =>
                setVestConfirmationDuration(Number(e.target.value))
              }
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-surface shadow-[inset_2px_2px_4px_rgba(0,0,0,0.12)] accent-amber-600 dark:bg-black/50 dark:accent-amber-400"
            />
            <p className="text-[10px] text-muted-foreground">
              {t("sites.safetyConfig.confirmVestHelp")}
            </p>
          </div>

          {/* Restricted Area Confirmation Duration (RESTRICTED_AREA) */}
          <div
            className={`space-y-1.5 transition-opacity sm:col-span-2 ${
              enableRestrictedArea ? "" : "opacity-50"
            }`}
          >
            <div className="flex items-center justify-between">
              <label
                htmlFor="modal-range-restricted"
                className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"
              >
                <AlertOctagon className="h-3.5 w-3.5 text-danger" />
                <span>{t("sites.safetyConfig.confirmRestricted")}</span>
              </label>
              <span className="font-mono text-xs font-bold text-danger">
                {restrictedAreaConfirmationDuration}s
              </span>
            </div>
            <input
              id="modal-range-restricted"
              type="range"
              min={1}
              max={60}
              step={0.5}
              value={restrictedAreaConfirmationDuration}
              disabled={disabled || !enableRestrictedArea}
              onChange={(e) =>
                setRestrictedAreaConfirmationDuration(Number(e.target.value))
              }
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-surface shadow-[inset_2px_2px_4px_rgba(0,0,0,0.12)] accent-danger disabled:cursor-not-allowed dark:bg-black/50"
            />
            <p className="text-[10px] text-muted-foreground">
              {t("sites.safetyConfig.confirmRestrictedHelp")}
            </p>
          </div>

          {/* AI Confidence Threshold */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="modal-range-confidence"
                className="text-xs font-semibold text-muted-foreground"
              >
                {t("sites.safetyConfig.aiConfidence")}
              </label>
              <span className="font-mono text-xs font-bold text-primary">
                {Math.round(confidenceThreshold * 100)}%
              </span>
            </div>
            <input
              id="modal-range-confidence"
              type="range"
              min={0.1}
              max={0.99}
              step={0.05}
              value={confidenceThreshold}
              disabled={disabled}
              onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-surface shadow-[inset_2px_2px_4px_rgba(0,0,0,0.12)] accent-primary dark:bg-black/50"
            />
            <p className="text-[10px] text-muted-foreground">
              {t("sites.safetyConfig.aiConfidenceHelp")}
            </p>
          </div>

          {/* Cooldown Duration */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="modal-range-cooldown"
                className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"
              >
                <Timer className="h-3.5 w-3.5 text-primary" />
                <span>
                  {isVietnamese
                    ? "Thời gian chờ chống lặp"
                    : "Alert Cooldown Duration"}
                </span>
              </label>
              <span className="font-mono text-xs font-bold text-primary">
                {cooldownDuration}s
              </span>
            </div>
            <input
              id="modal-range-cooldown"
              type="range"
              min={5}
              max={300}
              step={5}
              value={cooldownDuration}
              disabled={disabled}
              onChange={(e) => setCooldownDuration(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-surface shadow-[inset_2px_2px_4px_rgba(0,0,0,0.12)] accent-primary dark:bg-black/50"
            />
            <p className="text-[10px] text-muted-foreground">
              {isVietnamese
                ? "Khoảng nghỉ tối thiểu từ 5 đến 300 giây giữa hai cảnh báo trùng lặp"
                : "Minimum interval from 5 to 300 seconds between repeated alerts"}
            </p>
          </div>

          {/* Model Version Selector */}
          {modelVersions.length > 0 && (
            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="modal-ai-model-version"
                className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"
              >
                <Cpu className="h-3.5 w-3.5 text-primary" />
                <span>{isVietnamese ? "Phiên bản mô hình AI áp dụng" : "AI Model Version"}</span>
              </label>
              <select
                id="modal-ai-model-version"
                name="modelVersionId"
                value={modelVersionId}
                disabled={disabled || !canChangeAiModel}
                onChange={(e) => setModelVersionId(e.target.value)}
                className="w-full rounded-xl border border-border/40 bg-surface px-3 py-2 text-xs text-foreground shadow-nm-inset focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-65"
              >
                <option value="">
                  {isVietnamese ? "Mặc định theo cấu hình toàn hệ thống" : "System global default"}
                </option>
                {modelVersions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
              {!canChangeAiModel && (
                <p className="text-[10px] text-muted-foreground">
                  {isVietnamese
                    ? "Chỉ Quản trị viên hoặc tài khoản có quyền quản lý mô hình AI mới được thay đổi phiên bản mô hình."
                    : "Only Administrators or users with AI model management permission can change the model version."}
                </p>
              )}
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
