"use client";

import {
  AlertOctagon,
  Flame,
  Footprints,
  Glasses,
  Hand,
  HardHat,
  Layers,
  ShieldAlert,
  Shirt,
  Users,
  Activity,
  type LucideIcon,
} from "lucide-react";

const ICON_MAP: Record<string, LucideIcon> = {
  HardHat,
  Shirt,
  AlertOctagon,
  Hand,
  Glasses,
  Footprints,
  ShieldAlert,
  Layers,
  Flame,
  Users,
  Activity,
};

export function getRuleIconComponent(iconName?: string): LucideIcon {
  if (!iconName) return ShieldAlert;
  return ICON_MAP[iconName] ?? ShieldAlert;
}

export const AVAILABLE_RULE_ICONS = Object.keys(ICON_MAP);

export function RuleIcon({
  name,
  className,
  style,
}: {
  name?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Icon = getRuleIconComponent(name);
  return <Icon className={className} style={style} />;
}
