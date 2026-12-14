import type { AiPerformanceFilter } from "@/types";

export const aiMetricsKeys = {
  all: ["ai-metrics"] as const,
  performance: (
    filter: Pick<
      AiPerformanceFilter,
      "siteId" | "cameraId" | "modelId" | "modelVersionId" | "startDate" | "endDate"
    >,
  ) => [...aiMetricsKeys.all, "performance", filter] as const,
  models: () => [...aiMetricsKeys.all, "models"] as const,
  model: (id: string) => [...aiMetricsKeys.models(), id] as const,
  activeVersion: () => [...aiMetricsKeys.all, "active-version"] as const,
};
