"use client";

import { useId, useMemo } from "react";
import { Select, type SelectOption } from "@/components/ui/form/selection-controls/select";
import type { CameraAiHealthItem } from "@/lib/ai-performance";
import { useLocale } from "@/providers/locale-provider";
import type { AiModelDto, CameraItem, SiteItem } from "@/types";

export interface AiMetricsToolbarProps {
  models: AiModelDto[];
  selectedModelId: string;
  onModelChange: (modelId: string) => void;
  sites?: SiteItem[];
  selectedSiteId?: string;
  onSiteChange?: (siteId: string) => void;
  showSiteSelector?: boolean;
  canReadSites?: boolean;
  cameras?: CameraItem[];
  cameraHealthItems?: CameraAiHealthItem[];
  selectedCameraId?: string;
  onCameraChange?: (cameraId: string) => void;
  period: string;
  onPeriodChange: (period: string) => void;
  canReadModels?: boolean;
  canReadCameras?: boolean;
}

export function AiMetricsToolbar({
  models,
  selectedModelId,
  onModelChange,
  sites = [],
  selectedSiteId = "",
  onSiteChange,
  showSiteSelector = false,
  canReadSites = true,
  cameras = [],
  cameraHealthItems = [],
  selectedCameraId = "",
  onCameraChange,
  period,
  onPeriodChange,
  canReadModels = true,
  canReadCameras = true,
}: AiMetricsToolbarProps) {
  const { t } = useLocale();
  const idPrefix = useId().replace(/:/g, "");

  const modelOptions = useMemo<SelectOption[]>(
    () => [
      {
        value: "",
        label: t(canReadModels ? "aiMetrics.toolbar.allModels" : "aiMetrics.modelReadRequired"),
      },
      ...models.map((m) => ({ value: m.id, label: m.name })),
    ],
    [canReadModels, models, t],
  );

  const siteOptions = useMemo<SelectOption[]>(
    () => [
      {
        value: "",
        label: t(canReadSites ? "aiMetrics.toolbar.allSites" : "aiMetrics.siteReadRequired"),
      },
      ...sites.map((site) => ({
        value: site.id,
        label: site.code ? `${site.code} — ${site.name}` : site.name,
      })),
    ],
    [canReadSites, sites, t],
  );

  const periodOptions = useMemo<SelectOption[]>(
    () => [
      { value: "all", label: t("aiMetrics.toolbar.periodAll") },
      { value: "24h", label: t("aiMetrics.toolbar.period24h") },
      { value: "7d", label: t("aiMetrics.toolbar.period7d") },
      { value: "30d", label: t("aiMetrics.toolbar.period30d") },
    ],
    [t],
  );

  const cameraOptions = useMemo<SelectOption[]>(() => {
    const activeIds = new Set(cameras.map((cam) => cam.id));
    const options: SelectOption[] = [
      {
        value: "",
        label: canReadCameras
          ? t("aiMetrics.toolbar.allCameras")
          : t("aiMetrics.cameraReadRequired"),
      },
      ...cameras.map((cam) => ({
        value: cam.id,
        label: `${cam.code} — ${cam.name}`,
      })),
    ];

    for (const item of cameraHealthItems) {
      if (activeIds.has(item.cameraId)) continue;
      options.push({
        value: item.cameraId,
        label: `${item.cameraCode} — ${item.cameraName} (${t("aiMetrics.cameraHealth.archivedBadge")})`,
      });
    }
    return options;
  }, [cameraHealthItems, cameras, canReadCameras, t]);

  return (
    <div className="flex flex-col gap-2.5 sm:gap-3 rounded-2xl border border-border/40 bg-surface p-3 sm:p-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full">
        {showSiteSelector && onSiteChange && (
          <div className="flex-1 min-w-[165px] sm:flex-none sm:min-w-[190px]">
            <label htmlFor={`${idPrefix}-site`} className="sr-only">
              {t("aiMetrics.toolbar.siteLabel")}
            </label>
            <Select
              id={`${idPrefix}-site`}
              name="aiMetricsSite"
              size="sm"
              ariaLabel={t("aiMetrics.toolbar.siteLabel")}
              disabled={!canReadSites}
              options={siteOptions}
              value={selectedSiteId}
              onValueChange={onSiteChange}
            />
          </div>
        )}

        <div className="flex-1 min-w-[150px] sm:flex-none sm:min-w-[180px]">
          <label htmlFor={`${idPrefix}-model`} className="sr-only">
            {t("aiMetrics.toolbar.modelLabel")}
          </label>
          <Select
            id={`${idPrefix}-model`}
            name="aiMetricsModel"
            size="sm"
            ariaLabel={t("aiMetrics.toolbar.modelLabel")}
            disabled={!canReadModels}
            options={modelOptions}
            value={selectedModelId}
            onValueChange={onModelChange}
          />
        </div>

        <div className="flex-1 min-w-[130px] sm:flex-none sm:min-w-[150px]">
          <label htmlFor={`${idPrefix}-period`} className="sr-only">
            {t("aiMetrics.toolbar.periodLabel")}
          </label>
          <Select
            id={`${idPrefix}-period`}
            name="aiMetricsPeriod"
            size="sm"
            ariaLabel={t("aiMetrics.toolbar.periodLabel")}
            options={periodOptions}
            value={period}
            onValueChange={onPeriodChange}
          />
        </div>

        {onCameraChange && (
          <div className="flex-1 min-w-[165px] sm:flex-none sm:min-w-[205px]">
            <label htmlFor={`${idPrefix}-camera`} className="sr-only">
              {t("aiMetrics.toolbar.cameraLabel")}
            </label>
            <Select
              id={`${idPrefix}-camera`}
              name="aiMetricsCamera"
              size="sm"
              ariaLabel={t("aiMetrics.toolbar.cameraLabel")}
              disabled={!canReadCameras && cameraHealthItems.length === 0}
              options={cameraOptions}
              value={selectedCameraId}
              onValueChange={onCameraChange}
            />
          </div>
        )}
      </div>
    </div>
  );
}
