"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ruleCatalogService } from "@/services/rule-catalog.service";
import type {
  CreateRuleCatalogPayload,
  RuleCategory,
  SafetyRuleCatalogItem,
  UpdateRuleCatalogPayload,
} from "@/types/rule-catalog.types";

export const ruleCatalogKeys = {
  all: ["safety-rules", "catalog"] as const,
  list: (params?: { category?: RuleCategory; includeArchived?: boolean }) =>
    [...ruleCatalogKeys.all, params ?? {}] as const,
};

export function useRuleCatalogQuery(
  params?: { category?: RuleCategory; includeArchived?: boolean },
  enabled = true,
) {
  return useQuery<SafetyRuleCatalogItem[]>({
    queryKey: ruleCatalogKeys.list(params),
    queryFn: () => ruleCatalogService.getCatalog(params),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useCreateRuleCatalogMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateRuleCatalogPayload) =>
      ruleCatalogService.createRule(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ruleCatalogKeys.all });
      void qc.invalidateQueries({ queryKey: ["safety-rules"] });
    },
  });
}

export function useUpdateRuleCatalogMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateRuleCatalogPayload }) =>
      ruleCatalogService.updateRule(id, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ruleCatalogKeys.all });
      void qc.invalidateQueries({ queryKey: ["safety-rules"] });
    },
  });
}

export function useArchiveRuleCatalogMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isArchived }: { id: string; isArchived: boolean }) =>
      ruleCatalogService.archiveRule(id, isArchived),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ruleCatalogKeys.all });
      void qc.invalidateQueries({ queryKey: ["safety-rules"] });
    },
  });
}
