export type RuleCategory = "PPE" | "ZONE" | "HAZARD" | "BEHAVIOR";

export type AiStrategyType =
  | "PPE_BODY_REGION"
  | "POLYGON_ROI"
  | "STANDALONE_EVENT"
  | "POSE_BEHAVIOR";

export type RuleConfigSource =
  | "CATALOG_DEFAULT"
  | "SITE_LEVEL"
  | "ZONE_OVERRIDE"
  | "CAMERA_OVERRIDE";

export interface RuleScheduleItem {
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
  timezone: string;
}

export interface RuleAiMetadata {
  targetClass?: string;
  aliases?: string[];
  bodyRegion?: "head" | "face" | "torso" | "hands" | "feet" | "full_body" | "none";
  iouMin?: number;
  xMargin?: number;
  yMin?: number;
  yMax?: number;
  presenceMode?: "ABSENCE" | "PRESENCE";
  [key: string]: unknown;
}

export interface RuleDefaultParams {
  enabled: boolean;
  confirmationSeconds: number;
  cooldownSeconds: number;
  minConfidence: number;
  graceSeconds?: number;
  [key: string]: unknown;
}

export interface SafetyRuleCatalogItem {
  id?: string;
  code: string;
  category: RuleCategory;
  displayNameVi: string;
  displayNameEn: string;
  icon: string;
  colorHex: string;
  defaultSeverity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  alertTemplateVi: string;
  aiStrategyType: AiStrategyType;
  aiRuleMetadata: RuleAiMetadata;
  defaultParams: RuleDefaultParams;
  isArchived: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface RuleConfigItem {
  code: string;
  enabled?: boolean | null;
  confirmationSeconds?: number | null;
  cooldownSeconds?: number | null;
  minConfidence?: number | null;
  severityOverride?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | null;
  schedules?: RuleScheduleItem[] | null;
  extraParams?: Record<string, unknown> | null;
}

export interface EffectiveRuleConfigItem {
  code: string;
  category: RuleCategory;
  displayNameVi: string;
  displayNameEn: string;
  icon: string;
  colorHex: string;
  defaultSeverity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  enabled: boolean;
  confirmationSeconds: number;
  cooldownSeconds: number;
  minConfidence: number;
  severityOverride: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | null;
  effectiveSeverity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  schedules: RuleScheduleItem[];
  extraParams: Record<string, unknown>;
  effectiveSource: RuleConfigSource;
  modelSupported: boolean;
  isArchived: boolean;
  sortOrder: number;
}

export interface ZoneSafetyConfigItem {
  id: string;
  zoneId: string;
  siteId?: string;
  ruleConfigs: RuleConfigItem[];
  configVersion: number;
  modelVersionId: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ModelCapabilityManifest {
  modelFamily: string;
  task: string;
  supportedClasses: string[];
  supportedRuleCodes: string[];
}

export interface CreateRuleCatalogPayload {
  code: string;
  category: RuleCategory;
  displayNameVi: string;
  displayNameEn: string;
  icon?: string;
  colorHex?: string;
  defaultSeverity?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  alertTemplateVi?: string;
  aiStrategyType?: AiStrategyType;
  aiRuleMetadata?: RuleAiMetadata;
  defaultParams?: RuleDefaultParams;
  sortOrder?: number;
}

export interface UpdateRuleCatalogPayload {
  category?: RuleCategory;
  displayNameVi?: string;
  displayNameEn?: string;
  icon?: string;
  colorHex?: string;
  defaultSeverity?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  alertTemplateVi?: string;
  aiStrategyType?: AiStrategyType;
  aiRuleMetadata?: RuleAiMetadata;
  defaultParams?: Partial<RuleDefaultParams>;
  sortOrder?: number;
}

export interface UpdateZoneSafetyConfigPayload {
  ruleConfigs?: RuleConfigItem[];
  modelVersionId?: string | null;
}

export const DEFAULT_MODEL_CAPABILITIES: ModelCapabilityManifest = {
  modelFamily: "YOLO11",
  task: "OBJECT_DETECTION",
  supportedClasses: ["person", "helmet", "safety_vest"],
  supportedRuleCodes: ["NO_HELMET", "NO_VEST", "RESTRICTED_AREA"],
};

export const FALLBACK_RULE_CATALOG: readonly SafetyRuleCatalogItem[] = [
  {
    code: "NO_HELMET",
    category: "PPE",
    displayNameVi: "Thiếu mũ bảo hộ",
    displayNameEn: "No Helmet",
    icon: "HardHat",
    colorHex: "#ef4444",
    defaultSeverity: "HIGH",
    alertTemplateVi: "Phát hiện {displayName} tại camera {cameraName} ({zoneName})",
    aiStrategyType: "PPE_BODY_REGION",
    aiRuleMetadata: { targetClass: "helmet", bodyRegion: "head", presenceMode: "ABSENCE" },
    defaultParams: { enabled: true, confirmationSeconds: 2, cooldownSeconds: 30, minConfidence: 0.8 },
    isArchived: false,
    sortOrder: 10,
  },
  {
    code: "NO_VEST",
    category: "PPE",
    displayNameVi: "Thiếu áo phản quang",
    displayNameEn: "No Safety Vest",
    icon: "Shirt",
    colorHex: "#f59e0b",
    defaultSeverity: "HIGH",
    alertTemplateVi: "Phát hiện {displayName} tại camera {cameraName} ({zoneName})",
    aiStrategyType: "PPE_BODY_REGION",
    aiRuleMetadata: { targetClass: "safety_vest", bodyRegion: "torso", presenceMode: "ABSENCE" },
    defaultParams: { enabled: true, confirmationSeconds: 4, cooldownSeconds: 30, minConfidence: 0.8 },
    isArchived: false,
    sortOrder: 20,
  },
  {
    code: "RESTRICTED_AREA",
    category: "ZONE",
    displayNameVi: "Xâm nhập vùng cấm",
    displayNameEn: "Restricted Area Intrusion",
    icon: "AlertOctagon",
    colorHex: "#dc2626",
    defaultSeverity: "CRITICAL",
    alertTemplateVi: "Phát hiện {displayName} tại camera {cameraName} ({zoneName})",
    aiStrategyType: "POLYGON_ROI",
    aiRuleMetadata: { targetClass: "person", bodyRegion: "feet", presenceMode: "PRESENCE" },
    defaultParams: { enabled: true, confirmationSeconds: 2, cooldownSeconds: 30, minConfidence: 0.65 },
    isArchived: false,
    sortOrder: 30,
  },
  {
    code: "NO_GLOVES",
    category: "PPE",
    displayNameVi: "Thiếu găng tay bảo hộ",
    displayNameEn: "No Safety Gloves",
    icon: "Hand",
    colorHex: "#8b5cf6",
    defaultSeverity: "MEDIUM",
    alertTemplateVi: "Phát hiện {displayName} tại camera {cameraName} ({zoneName})",
    aiStrategyType: "PPE_BODY_REGION",
    aiRuleMetadata: { targetClass: "safety_gloves", bodyRegion: "hands", presenceMode: "ABSENCE" },
    defaultParams: { enabled: false, confirmationSeconds: 3, cooldownSeconds: 45, minConfidence: 0.45 },
    isArchived: false,
    sortOrder: 40,
  },
  {
    code: "NO_GOGGLES",
    category: "PPE",
    displayNameVi: "Thiếu kính bảo hộ",
    displayNameEn: "No Safety Goggles",
    icon: "Glasses",
    colorHex: "#06b6d4",
    defaultSeverity: "MEDIUM",
    alertTemplateVi: "Phát hiện {displayName} tại camera {cameraName} ({zoneName})",
    aiStrategyType: "PPE_BODY_REGION",
    aiRuleMetadata: { targetClass: "safety_goggles", bodyRegion: "face", presenceMode: "ABSENCE" },
    defaultParams: { enabled: false, confirmationSeconds: 3, cooldownSeconds: 45, minConfidence: 0.45 },
    isArchived: false,
    sortOrder: 50,
  },
  {
    code: "NO_BOOTS",
    category: "PPE",
    displayNameVi: "Thiếu giày bảo hộ",
    displayNameEn: "No Safety Boots",
    icon: "Footprints",
    colorHex: "#0ea5e9",
    defaultSeverity: "MEDIUM",
    alertTemplateVi: "Phát hiện {displayName} tại camera {cameraName} ({zoneName})",
    aiStrategyType: "PPE_BODY_REGION",
    aiRuleMetadata: { targetClass: "safety_boots", bodyRegion: "feet", presenceMode: "ABSENCE" },
    defaultParams: { enabled: false, confirmationSeconds: 3, cooldownSeconds: 45, minConfidence: 0.5 },
    isArchived: false,
    sortOrder: 60,
  },
  {
    code: "NO_HARNESS",
    category: "PPE",
    displayNameVi: "Thiếu dây đai an toàn",
    displayNameEn: "No Safety Harness",
    icon: "ShieldAlert",
    colorHex: "#ec4899",
    defaultSeverity: "CRITICAL",
    alertTemplateVi: "Phát hiện {displayName} tại camera {cameraName} ({zoneName})",
    aiStrategyType: "PPE_BODY_REGION",
    aiRuleMetadata: { targetClass: "safety_harness", bodyRegion: "torso", presenceMode: "ABSENCE" },
    defaultParams: { enabled: false, confirmationSeconds: 2, cooldownSeconds: 30, minConfidence: 0.55 },
    isArchived: false,
    sortOrder: 70,
  },
];
