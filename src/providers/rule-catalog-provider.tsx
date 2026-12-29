"use client";

import { createContext, useContext, useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useLocale } from "@/providers/locale-provider";
import { useRuleCatalogQuery } from "@/hooks/sites/use-rule-catalog";
import {
  FALLBACK_RULE_CATALOG,
  type RuleCategory,
  type SafetyRuleCatalogItem,
} from "@/types/rule-catalog.types";

export interface ResolvedRuleMeta {
  code: string;
  displayName: string;
  displayNameVi: string;
  displayNameEn: string;
  icon: string;
  colorHex: string;
  category: RuleCategory;
  defaultSeverity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  isArchived: boolean;
}

export interface RuleCatalogContextValue {
  catalog: SafetyRuleCatalogItem[];
  activeRules: SafetyRuleCatalogItem[];
  isLoading: boolean;
  getRuleMeta: (code: string) => ResolvedRuleMeta;
  getViolationLabel: (code: string) => string;
  getViolationColor: (code: string) => string;
  getViolationIcon: (code: string) => string;
}

const FALLBACK_BY_CODE = new Map<string, SafetyRuleCatalogItem>(
  FALLBACK_RULE_CATALOG.map((r) => [r.code.toUpperCase(), r]),
);

export function resolveRuleMetaFromCatalog(
  code: string,
  catalogMap: Map<string, SafetyRuleCatalogItem>,
  locale: string,
): ResolvedRuleMeta {
  const normalized = (code || "").trim().toUpperCase();
  const isVi = locale === "vi-VN" || locale === "vi";

  if (normalized === "MULTI_VIOLATION") {
    return {
      code: "MULTI_VIOLATION",
      displayName: isVi ? "Đa vi phạm" : "Multi-violation",
      displayNameVi: "Đa vi phạm",
      displayNameEn: "Multi-violation",
      icon: "Layers",
      colorHex: "#f97316",
      category: "PPE",
      defaultSeverity: "HIGH",
      isArchived: false,
    };
  }

  const found = catalogMap.get(normalized) ?? FALLBACK_BY_CODE.get(normalized);
  if (found) {
    return {
      code: found.code,
      displayName: isVi ? found.displayNameVi : found.displayNameEn,
      displayNameVi: found.displayNameVi,
      displayNameEn: found.displayNameEn,
      icon: found.icon,
      colorHex: found.colorHex,
      category: found.category,
      defaultSeverity: found.defaultSeverity,
      isArchived: found.isArchived,
    };
  }

  const pretty = normalized
    ? normalized.replace(/_/g, " ")
    : isVi
      ? "Chưa xác định"
      : "Unknown";
  return {
    code: normalized || "UNKNOWN",
    displayName: pretty,
    displayNameVi: pretty,
    displayNameEn: pretty,
    icon: "ShieldAlert",
    colorHex: "#64748b",
    category: "PPE",
    defaultSeverity: "MEDIUM",
    isArchived: false,
  };
}

const DEFAULT_VALUE: RuleCatalogContextValue = {
  catalog: [...FALLBACK_RULE_CATALOG],
  activeRules: [...FALLBACK_RULE_CATALOG],
  isLoading: false,
  getRuleMeta: (code) => resolveRuleMetaFromCatalog(code, FALLBACK_BY_CODE, "vi-VN"),
  getViolationLabel: (code) =>
    resolveRuleMetaFromCatalog(code, FALLBACK_BY_CODE, "vi-VN").displayName,
  getViolationColor: (code) =>
    resolveRuleMetaFromCatalog(code, FALLBACK_BY_CODE, "vi-VN").colorHex,
  getViolationIcon: (code) =>
    resolveRuleMetaFromCatalog(code, FALLBACK_BY_CODE, "vi-VN").icon,
};

const RuleCatalogContext = createContext<RuleCatalogContextValue>(DEFAULT_VALUE);

export function RuleCatalogProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const { locale } = useLocale();
  const { data, isLoading } = useRuleCatalogQuery(
    { includeArchived: true },
    Boolean(user),
  );

  const value = useMemo<RuleCatalogContextValue>(() => {
    const items =
      Array.isArray(data) && data.length > 0 ? data : [...FALLBACK_RULE_CATALOG];
    const catalogMap = new Map(items.map((r) => [r.code.toUpperCase(), r]));
    const activeRules = items
      .filter((r) => !r.isArchived)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));

    return {
      catalog: items,
      activeRules,
      isLoading,
      getRuleMeta: (code: string) =>
        resolveRuleMetaFromCatalog(code, catalogMap, locale),
      getViolationLabel: (code: string) =>
        resolveRuleMetaFromCatalog(code, catalogMap, locale).displayName,
      getViolationColor: (code: string) =>
        resolveRuleMetaFromCatalog(code, catalogMap, locale).colorHex,
      getViolationIcon: (code: string) =>
        resolveRuleMetaFromCatalog(code, catalogMap, locale).icon,
    };
  }, [data, isLoading, locale]);

  return (
    <RuleCatalogContext.Provider value={value}>
      {children}
    </RuleCatalogContext.Provider>
  );
}

export function useRuleCatalog(): RuleCatalogContextValue {
  return useContext(RuleCatalogContext);
}
