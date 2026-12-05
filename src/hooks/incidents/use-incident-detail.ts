"use client";

import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@/lib/axios";
import {
  incidentService,
  markIncidentDeletedLocally,
} from "@/services/incident.service";
import { incidentKeys } from "./incident.query-keys";
import type { IncidentItem } from "@/types";

export function useIncidentDetail(
  id: string,
  enabled = true,
  userId?: string,
  /** Chu kỳ tự làm mới (ms); trang chi tiết truyền 30s khi mất SSE, `false` khi SSE online. */
  refetchInterval: number | false = false,
) {
  return useQuery<IncidentItem>({
    queryKey: userId ? [...incidentKeys.detail(id), "user", userId] : incidentKeys.detail(id),
    queryFn: async ({ signal }) => {
      try {
        return await incidentService.getIncidentById(id, { signal });
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          markIncidentDeletedLocally(id);
        }
        throw err;
      }
    },
    enabled: Boolean(id) && enabled,
    staleTime: 30 * 1000,
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 1,
    refetchInterval,
    refetchIntervalInBackground: false,
  });
}
