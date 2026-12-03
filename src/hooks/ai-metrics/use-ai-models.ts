"use client";

import { useQuery } from "@tanstack/react-query";
import { aiMetricsService } from "@/services/ai-metrics.service";
import { aiMetricsKeys } from "./ai-metrics.query-keys";
import type { AiModelDto, AiModelListResponse, AiModelQueryDto } from "@/types";

export function useAiModels(options?: { enabled?: boolean }) {
  return useQuery<AiModelDto[]>({
    queryKey: aiMetricsKeys.models(),
    queryFn: ({ signal }) => aiMetricsService.getAiModels({ signal, strict: true }),
    ...options,
    staleTime: 60 * 1000,
  });
}

export function useAiModelsPage(
  params?: AiModelQueryDto,
  options?: { enabled?: boolean },
) {
  return useQuery<AiModelListResponse>({
    queryKey: aiMetricsKeys.modelsPage(params),
    queryFn: ({ signal }) => aiMetricsService.getAiModelsPage(params, { signal }),
    ...options,
    staleTime: 60 * 1000,
  });
}

export function useAiModelDetail(id: string, enabled = true) {
  return useQuery<AiModelDto>({
    queryKey: aiMetricsKeys.model(id),
    queryFn: () => aiMetricsService.getAiModelById(id),
    enabled: Boolean(id) && enabled,
    staleTime: 60 * 1000,
  });
}
