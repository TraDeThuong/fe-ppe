"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ruleCatalogService } from "@/services/rule-catalog.service";
import type {
  UpdateZoneSafetyConfigPayload,
  ZoneSafetyConfigItem,
} from "@/types/rule-catalog.types";

export const zoneSafetyConfigKeys = {
  all: ["safety-rules", "zones"] as const,
  detail: (zoneId: string) => [...zoneSafetyConfigKeys.all, zoneId] as const,
};

export function useZoneSafetyConfig(zoneId: string | undefined, enabled = true) {
  return useQuery<ZoneSafetyConfigItem>({
    queryKey: zoneSafetyConfigKeys.detail(zoneId ?? ""),
    queryFn: () => ruleCatalogService.getZoneSafetyConfig(zoneId!),
    enabled: Boolean(zoneId) && enabled,
    staleTime: 30_000,
  });
}

export function useUpdateZoneSafetyConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      zoneId,
      payload,
    }: {
      zoneId: string;
      payload: UpdateZoneSafetyConfigPayload;
    }) => ruleCatalogService.updateZoneSafetyConfig(zoneId, payload),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({
        queryKey: zoneSafetyConfigKeys.detail(vars.zoneId),
      });
      void qc.invalidateQueries({ queryKey: ["safety-rules", "effective"] });
    },
  });
}

export function useDeleteZoneSafetyConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (zoneId: string) => ruleCatalogService.deleteZoneSafetyConfig(zoneId),
    onSuccess: (_data, zoneId) => {
      void qc.invalidateQueries({
        queryKey: zoneSafetyConfigKeys.detail(zoneId),
      });
      void qc.invalidateQueries({ queryKey: ["safety-rules", "effective"] });
    },
  });
}
