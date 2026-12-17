"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { incidentKeys } from "@/hooks/incidents/incident.query-keys";
import { useCan } from "@/hooks/use-can";
import { useEntityLookup } from "@/hooks/use-entity-lookup";
import {
  buildIncidentSignalMap,
  type NotificationEnrichedSignals,
} from "@/lib/notification-enrichment";
import {
  incidentService,
  isIncidentDeletedLocally,
  subscribeDeletedIncidents,
} from "@/services/incident.service";
import type { IncidentItem, IncidentQueryParams, PaginationMeta } from "@/types";

export interface UseNotificationEnrichmentOptions {
  enabled?: boolean;
  /** Số lượng sự cố gần nhất tối đa dùng để đối chiếu track_id & bbox (mặc định 200 = tối đa 2 page) */
  maxIncidents?: number;
}

export type IncidentExistenceStatus =
  | "loading"
  | "exists"
  | "deleted"
  | "unavailable";

/** Vị trí (camera / công trường) của sự cố, lấy kèm từ cùng request xác minh tồn tại (không tốn thêm API). */
export interface IncidentLocationRef {
  cameraId?: string;
  siteId?: string;
}

type IncidentLocationSource = Pick<IncidentItem, "id"> &
  Partial<Pick<IncidentItem, "cameraId" | "siteId">>;

function toLocationRef(item: IncidentLocationSource): IncidentLocationRef | null {
  if (!item.cameraId && !item.siteId) return null;
  return { cameraId: item.cameraId || undefined, siteId: item.siteId || undefined };
}

const MAX_PAGE_SIZE = 100;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidIncidentUuid(value: string): boolean {
  return UUID_RE.test(value.trim());
}

export async function batchVerifyIncidentIds(
  ids: readonly string[],
  fetchPage: (
    params: IncidentQueryParams,
  ) => Promise<{ items: IncidentLocationSource[]; meta?: PaginationMeta }>,
  locations?: Map<string, IncidentLocationRef>,
): Promise<Set<string>> {
  const uniqueValidIds = Array.from(
    new Set(ids.map((id) => id.trim()).filter((id) => isValidIncidentUuid(id))),
  ).sort();

  const existing = new Set<string>();
  if (uniqueValidIds.length === 0) return existing;

  for (let i = 0; i < uniqueValidIds.length; i += MAX_PAGE_SIZE) {
    const batch = uniqueValidIds.slice(i, i + MAX_PAGE_SIZE);
    const res = await fetchPage({
      ids: batch,
      page: 1,
      limit: Math.min(MAX_PAGE_SIZE, batch.length),
    });
    for (const item of res.items ?? []) {
      if (!item?.id) continue;
      existing.add(item.id);
      const ref = locations ? toLocationRef(item) : null;
      if (ref) locations?.set(item.id, ref);
    }
  }

  return existing;
}

export function resolveIncidentExistenceStatus(params: {
  id: string;
  deletedLocally: boolean;
  canReadIncidents: boolean;
  enabled: boolean;
  inActiveCatalog: boolean;
  querySuccess: boolean;
  queryError: boolean;
  queryLoading: boolean;
  verifiedIds?: ReadonlySet<string>;
}): IncidentExistenceStatus {
  const {
    id,
    deletedLocally,
    canReadIncidents,
    enabled,
    inActiveCatalog,
    querySuccess,
    queryError,
    queryLoading,
    verifiedIds,
  } = params;

  if (!id) return "unavailable";
  if (deletedLocally) return "deleted";
  if (!canReadIncidents || !enabled) return "unavailable";
  if (inActiveCatalog) return "exists";
  if (!isValidIncidentUuid(id)) return "unavailable";
  if (queryError) return "unavailable";
  if (querySuccess && verifiedIds) {
    return verifiedIds.has(id) ? "exists" : "deleted";
  }
  if (queryLoading) return "loading";
  return "loading";
}

export interface UseNotificationIncidentExistenceOptions {
  enabled?: boolean;
  /** Danh sách ID đã xác nhận tồn tại từ catalog đang tải sẵn (VD: enrichment signalsMap). */
  knownExistingIds?: ReadonlySet<string>;
}

/**
 * Kiểm tra tồn tại hàng loạt cho các `incidentId` hiển thị trên hộp thư / chuông / lưu trữ
 * bằng `GET /api/v1/incidents?ids=...&limit=100` (200 OK) kết hợp catalog đang có trong cache,
 * tránh tuyệt đối việc gọi `GET /incidents/:id` 404 khi sự cố đã bị xóa.
 */
export function useNotificationIncidentExistence(
  itemsOrIds: readonly (string | { incidentId?: string | null } | null | undefined)[],
  options?: UseNotificationIncidentExistenceOptions,
) {
  const can = useCan();
  const canReadIncidents = can("PPE_INCIDENT_READ");
  const queryClient = useQueryClient();
  const [deletedVersion, setDeletedVersion] = useState(0);

  useEffect(() => {
    return subscribeDeletedIncidents(() => {
      setDeletedVersion((v) => v + 1);
      void queryClient.invalidateQueries({
        queryKey: [...incidentKeys.lists(), "notification-existence"],
      });
    });
  }, [queryClient]);

  const rawIds = useMemo(() => {
    const out = new Set<string>();
    for (const entry of itemsOrIds) {
      if (!entry) continue;
      const raw = typeof entry === "string" ? entry : entry.incidentId;
      const trimmed = raw?.trim();
      if (trimmed) out.add(trimmed);
    }
    return Array.from(out).sort();
  }, [itemsOrIds]);

  const { activeCatalogIds, catalogLocations } = useMemo(() => {
    const set = new Set<string>(options?.knownExistingIds ?? []);
    const locations = new Map<string, IncidentLocationRef>();
    const remember = (item: IncidentItem) => {
      set.add(item.id);
      const ref = toLocationRef(item);
      if (ref) locations.set(item.id, ref);
    };
    const cachedLists = queryClient.getQueriesData<{ items?: IncidentItem[] }>({
      queryKey: incidentKeys.lists(),
    });
    for (const [key, value] of cachedLists) {
      if (Array.isArray(key) && key.includes("notification-existence")) continue;
      for (const item of value?.items ?? []) {
        if (item?.id && !isIncidentDeletedLocally(item.id)) remember(item);
      }
    }
    const cachedDetails = queryClient.getQueriesData<IncidentItem>({
      queryKey: incidentKeys.details(),
    });
    for (const [, item] of cachedDetails) {
      if (item?.id && !isIncidentDeletedLocally(item.id)) remember(item);
    }
    return { activeCatalogIds: set, catalogLocations: locations };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, options?.knownExistingIds, rawIds, deletedVersion]);

  const idsToVerify = useMemo(
    () =>
      rawIds.filter(
        (id) =>
          isValidIncidentUuid(id) &&
          !isIncidentDeletedLocally(id) &&
          !activeCatalogIds.has(id),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawIds, activeCatalogIds, deletedVersion],
  );

  const enabled = (options?.enabled ?? true) && canReadIncidents;
  const queryEnabled = enabled && idsToVerify.length > 0;

  const query = useQuery<{ ids: Set<string>; locations: Map<string, IncidentLocationRef> }>({
    queryKey: [
      ...incidentKeys.lists(),
      "notification-existence",
      idsToVerify,
    ] as const,
    queryFn: async ({ signal }) => {
      const locations = new Map<string, IncidentLocationRef>();
      const ids = await batchVerifyIncidentIds(
        idsToVerify,
        (params) => incidentService.getIncidents(params, { signal, suppressToast: true }),
        locations,
      );
      return { ids, locations };
    },
    enabled: queryEnabled,
    staleTime: 30_000,
    gcTime: typeof window === "undefined" ? 0 : 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  const statusMap = useMemo(() => {
    const map = new Map<string, IncidentExistenceStatus>();
    for (const id of rawIds) {
      map.set(
        id,
        resolveIncidentExistenceStatus({
          id,
          deletedLocally: isIncidentDeletedLocally(id),
          canReadIncidents,
          enabled: options?.enabled ?? true,
          inActiveCatalog: activeCatalogIds.has(id),
          querySuccess: !queryEnabled || query.isSuccess,
          queryError: queryEnabled && query.isError,
          queryLoading: queryEnabled && (query.isLoading || query.isFetching),
          verifiedIds: query.data?.ids,
        }),
      );
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    rawIds,
    canReadIncidents,
    options?.enabled,
    activeCatalogIds,
    queryEnabled,
    query.isSuccess,
    query.isError,
    query.isLoading,
    query.isFetching,
    query.data,
    deletedVersion,
  ]);

  const locationMap = useMemo(() => {
    const map = new Map<string, IncidentLocationRef>(catalogLocations);
    for (const [id, ref] of query.data?.locations ?? []) map.set(id, ref);
    return map;
  }, [catalogLocations, query.data]);

  return {
    statusMap,
    locationMap,
    isChecking: queryEnabled && query.isLoading,
  };
}

async function fetchRecentIncidentsForEnrichment(
  maxIncidents: number,
  signal?: AbortSignal,
): Promise<IncidentItem[]> {
  const first = await incidentService.getIncidents(
    {
      page: 1,
      limit: Math.min(MAX_PAGE_SIZE, maxIncidents),
      sortBy: "detectedAt",
      sortOrder: "desc",
    },
    { signal, suppressToast: true },
  );

  const items = [...first.items];
  const totalPages = first.meta?.totalPages ?? 1;

  if (maxIncidents > MAX_PAGE_SIZE && totalPages >= 2 && items.length >= MAX_PAGE_SIZE) {
    try {
      const second = await incidentService.getIncidents(
        {
          page: 2,
          limit: Math.min(MAX_PAGE_SIZE, maxIncidents - MAX_PAGE_SIZE),
          sortBy: "detectedAt",
          sortOrder: "desc",
        },
        { signal, suppressToast: true },
      );
      items.push(...second.items);
    } catch {
      // Giữ trang 1 nếu trang 2 lỗi mạng nhẹ
    }
  }

  return items;
}

/**
 * Tải nhẹ ngữ cảnh sự cố từ `GET /api/v1/incidents` (đã gồm sẵn `evidences[0].metadata.aiDetections`
 * và `storageKey` chứa `track_id`) để lập chỉ mục `Map<incidentId, NotificationEnrichedSignals>`
 * phục vụ gom nhóm cùng người / đa vi phạm / theo camera hoàn toàn phía Frontend.
 */
export function useNotificationEnrichment(
  options?: UseNotificationEnrichmentOptions,
) {
  const can = useCan();
  const canReadIncidents = can("PPE_INCIDENT_READ");
  const maxIncidents = options?.maxIncidents ?? 200;
  const enabled = (options?.enabled ?? true) && canReadIncidents;

  const { getCameraCode, getSiteName } = useEntityLookup({ enabled });

  const query = useQuery({
    queryKey: ["incident-enrichment", "notifications", maxIncidents],
    queryFn: ({ signal }) => fetchRecentIncidentsForEnrichment(maxIncidents, signal),
    enabled,
    staleTime: 60_000,
    gcTime: typeof window === "undefined" ? 0 : 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  const signalsMap = useMemo<Map<string, NotificationEnrichedSignals>>(() => {
    const rawMap = buildIncidentSignalMap(query.data ?? []);
    if (rawMap.size === 0) return rawMap;

    const enriched = new Map<string, NotificationEnrichedSignals>();
    for (const [id, sig] of rawMap.entries()) {
      enriched.set(id, {
        ...sig,
        cameraCode: sig.cameraCode || getCameraCode(sig.cameraId, "") || undefined,
        siteName: sig.siteName || getSiteName(sig.siteId, "") || undefined,
      });
    }
    return enriched;
  }, [query.data, getCameraCode, getSiteName]);

  return {
    signalsMap,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    refetch: query.refetch,
  };
}
