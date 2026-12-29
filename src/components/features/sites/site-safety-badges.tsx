"use client";

import { useLocale } from "@/providers/locale-provider";
import { useRuleCatalog } from "@/providers/rule-catalog-provider";
import { RuleIcon } from "@/components/features/safety-rules/rule-icon";
import type { SiteSafetyConfigItem } from "@/types";

export interface SiteSafetyBadgesProps {
  config?: SiteSafetyConfigItem | null;
}

export function SiteSafetyBadges({ config }: SiteSafetyBadgesProps) {
  const { t } = useLocale();
  const { activeRules, getRuleMeta } = useRuleCatalog();

  if (!config) {
    return (
      <span className="text-[11px] text-muted-foreground italic">
        {t("sites.badges.notConfigured")}
      </span>
    );
  }

  const ruleConfigs = Array.isArray(config.ruleConfigs) ? config.ruleConfigs : [];
  const items =
    ruleConfigs.length > 0
      ? activeRules.map((rule) => {
          const entry = ruleConfigs.find(
            (r) => r.code.toUpperCase() === rule.code.toUpperCase(),
          );
          const meta = getRuleMeta(rule.code);
          const active =
            entry?.enabled !== undefined && entry?.enabled !== null
              ? entry.enabled
              : Boolean(rule.defaultParams.enabled);
          return {
            code: rule.code,
            label: meta.displayName,
            active,
            icon: meta.icon,
          };
        })
      : [
          {
            code: "NO_HELMET",
            label: t("sites.safetyConfig.hardHat"),
            active: config.enableNoHelmet,
            icon: "HardHat",
          },
          {
            code: "NO_VEST",
            label: t("sites.safetyConfig.vest"),
            active: config.enableNoVest,
            icon: "Shirt",
          },
          {
            code: "RESTRICTED_AREA",
            label: t("sites.safetyConfig.restrictedArea"),
            active: config.enableRestrictedArea,
            icon: "AlertOctagon",
          },
        ];

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {items.map((item) => (
        <span
          key={item.code}
          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
            item.active
              ? "bg-primary/10 text-primary border border-primary/20"
              : "bg-muted/30 text-muted-foreground/60 line-through"
          }`}
        >
          <RuleIcon name={item.icon} className="h-3 w-3" />
          <span>{item.label}</span>
        </span>
      ))}
    </div>
  );
}
