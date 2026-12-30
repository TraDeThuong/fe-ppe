"use client";

import { Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input, Switch } from "@/components/ui/form";
import { useLocale } from "@/providers/locale-provider";
import { RuleIcon } from "./rule-icon";
import type {
  ModelCapabilityManifest,
  RuleConfigItem,
  RuleConfigSource,
  SafetyRuleCatalogItem,
} from "@/types/rule-catalog.types";

export interface RuleConfigEditorListProps {
  catalog: SafetyRuleCatalogItem[];
  value: RuleConfigItem[];
  onChange: (next: RuleConfigItem[]) => void;
  disabled?: boolean;
  allowInheritNull?: boolean;
  modelCapabilities?: ModelCapabilityManifest | null;
  sourcesByCode?: Record<string, RuleConfigSource>;
}

function sourceLabel(source: RuleConfigSource | undefined, isVi: boolean): string | null {
  switch (source) {
    case "CAMERA_OVERRIDE":
      return isVi ? "Ghi đè Camera" : "Camera Override";
    case "ZONE_OVERRIDE":
      return isVi ? "Ghi đè Khu vực" : "Zone Override";
    case "SITE_LEVEL":
      return isVi ? "Công trường" : "Site Level";
    case "CATALOG_DEFAULT":
      return isVi ? "Mặc định hệ thống" : "System Default";
    default:
      return null;
  }
}

export function isRuleSupportedByModel(
  ruleCode: string,
  modelCapabilities?: ModelCapabilityManifest | null,
): boolean {
  if (!modelCapabilities) return true;
  if (!Array.isArray(modelCapabilities.supportedRuleCodes)) return true;
  const set = new Set(
    modelCapabilities.supportedRuleCodes.map((c) => c.trim().toUpperCase()),
  );
  return set.has(ruleCode.trim().toUpperCase());
}

export function RuleConfigEditorList({
  catalog,
  value,
  onChange,
  disabled = false,
  modelCapabilities,
  sourcesByCode,
}: RuleConfigEditorListProps) {
  const { locale } = useLocale();
  const isVi = locale === "vi-VN";

  const activeCatalog = catalog
    .filter((item) => !item.isArchived)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));

  const valueMap = new Map(value.map((r) => [r.code.toUpperCase(), r]));

  const updateRule = (code: string, patch: Partial<RuleConfigItem>) => {
    const upper = code.toUpperCase();
    const existing = valueMap.get(upper) ?? { code: upper };
    const nextItem: RuleConfigItem = { ...existing, ...patch, code: upper };
    const next = [...value.filter((r) => r.code.toUpperCase() !== upper), nextItem];
    onChange(next);
  };

  return (
    <div className="space-y-2.5">
      {activeCatalog.map((rule) => {
        const entry = valueMap.get(rule.code.toUpperCase());
        const supported = isRuleSupportedByModel(rule.code, modelCapabilities);
        const lockedByModel = !supported;
        const rowDisabled = disabled || lockedByModel;
        const isEnabled =
          entry?.enabled !== undefined && entry?.enabled !== null
            ? entry.enabled
            : Boolean(rule.defaultParams.enabled);
        const confirmSec =
          entry?.confirmationSeconds ?? rule.defaultParams.confirmationSeconds ?? 2;
        const cooldownSec =
          entry?.cooldownSeconds ?? rule.defaultParams.cooldownSeconds ?? 30;
        const minConf =
          entry?.minConfidence ?? rule.defaultParams.minConfidence ?? 0.65;
        const srcText = sourceLabel(sourcesByCode?.[rule.code.toUpperCase()], isVi);

        return (
          <div
            key={rule.code}
            className={`rounded-xl border p-3 transition ${
              lockedByModel
                ? "border-border/30 bg-muted/20 opacity-75"
                : isEnabled
                  ? "border-primary/25 bg-surface"
                  : "border-border/40 bg-muted/10"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/30"
                  style={{
                    backgroundColor: `${rule.colorHex}18`,
                    color: rule.colorHex,
                  }}
                >
                  <RuleIcon name={rule.icon} className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-foreground">
                      {isVi ? rule.displayNameVi : rule.displayNameEn}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {rule.category}
                    </Badge>
                    {srcText && (
                      <Badge variant="secondary" className="text-[10px]">
                        {srcText}
                      </Badge>
                    )}
                    {lockedByModel && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-warning dark:text-amber-300">
                        <Lock className="h-3 w-3" />
                        {isVi
                          ? "Model hiện tại chưa hỗ trợ — cần nâng cấp model"
                          : "Unsupported by current model"}
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground">
                    {rule.code}
                  </div>
                </div>
              </div>

              <Switch
                checked={isEnabled && !lockedByModel}
                disabled={rowDisabled}
                onCheckedChange={(checked) => updateRule(rule.code, { enabled: checked })}
              />
            </div>

            {isEnabled && !lockedByModel && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 border-t border-border/30 pt-2.5 text-[11px]">
                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {isVi ? "Xác nhận (giây)" : "Confirm (s)"}
                  </label>
                  <Input
                    type="number"
                    min={0.5}
                    max={60}
                    step={0.5}
                    disabled={rowDisabled}
                    value={confirmSec}
                    onChange={(e) =>
                      updateRule(rule.code, {
                        confirmationSeconds: Number(e.target.value),
                      })
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {isVi ? "Chống lặp (giây)" : "Cooldown (s)"}
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={3600}
                    step={1}
                    disabled={rowDisabled}
                    value={cooldownSec}
                    onChange={(e) =>
                      updateRule(rule.code, {
                        cooldownSeconds: Math.round(Number(e.target.value)),
                      })
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-muted-foreground">
                    {isVi ? "Độ tin cậy AI" : "Min confidence"}
                  </label>
                  <Input
                    type="number"
                    min={0.05}
                    max={0.99}
                    step={0.05}
                    disabled={rowDisabled}
                    value={minConf}
                    onChange={(e) =>
                      updateRule(rule.code, {
                        minConfidence: Number(e.target.value),
                      })
                    }
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
