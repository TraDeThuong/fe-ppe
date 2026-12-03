import type { AiModelQueryDto, AiPerformanceFilter } from "@/types";

export const aiMetricsKeys = {
  all: ["ai-metrics"] as const,
  performance: (filter: Pick<AiPerformanceFilter, "cameraId" | "startDate" | "endDate">) =>
    [...aiMetricsKeys.all, "performance", filter] as const,
  models: () => [...aiMetricsKeys.all, "models"] as const,
  modelsPage: (params?: AiModelQueryDto) =>
    [...aiMetricsKeys.models(), "page", params] as const,
  model: (id: string) => [...aiMetricsKeys.models(), id] as const,
  activeVersion: () => [...aiMetricsKeys.all, "active-version"] as const,
  version: (versionId: string) => [...aiMetricsKeys.all, "version", versionId] as const,
};
