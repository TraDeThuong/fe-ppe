/**
 * Contract Site & Spatial Management theo Backend smart-ppe-site-service.
 * Nguồn đối chiếu:
 * - Prisma Schema: smart-ppe-site-service/prisma/schema.prisma
 * - DTOs & Validation: smart-ppe-site-service/src/modules/site/site.dto.ts
 * - Routes: smart-ppe-site-service/src/modules/site/site.route.ts
 */

import type { PaginationMeta } from "./rbac.types";

// ============================================================================
// 1. CONSTANTS & ENUMS
// ============================================================================

export const SITE_STATUS = {
  ACTIVE: "ACTIVE",
  INACTIVE: "INACTIVE",
  COMPLETED: "COMPLETED",
  ARCHIVED: "ARCHIVED",
} as const;

export type SiteStatus = (typeof SITE_STATUS)[keyof typeof SITE_STATUS];

export const ZONE_STATUS = {
  ACTIVE: "ACTIVE",
  INACTIVE: "INACTIVE",
  MAINTENANCE: "MAINTENANCE",
} as const;

export type ZoneStatus = (typeof ZONE_STATUS)[keyof typeof ZONE_STATUS];

export const RESTRICTED_AREA_STATUS = {
  ACTIVE: "ACTIVE",
  INACTIVE: "INACTIVE",
} as const;

export type RestrictedAreaStatus =
  (typeof RESTRICTED_AREA_STATUS)[keyof typeof RESTRICTED_AREA_STATUS];

// ============================================================================
// 2. DTOs
// ============================================================================

export interface ZoneItem {
  id: string;
  siteId: string;
  name: string;
  code: string;
  description?: string | null;
  status: ZoneStatus | string;
  cameraCount?: number;
  createdAt: string;
  updatedAt: string;
  site?: {
    id: string;
    name: string;
    code: string;
  };
}

export interface RestrictedAreaPoint {
  x: number;
  y: number;
}

export interface RestrictedAreaItem {
  id: string;
  siteId: string;
  zoneId?: string | null;
  zoneName?: string;
  name: string;
  description?: string | null;
  boundary: RestrictedAreaPoint[] | unknown;
  status: RestrictedAreaStatus | string;
  createdAt: string;
  updatedAt: string;
  site?: {
    id: string;
    name: string;
    code: string;
  };
  zone?: {
    id: string;
    name: string;
    code: string;
  };
}

import type {
  EffectiveRuleConfigItem,
  RuleConfigItem,
} from "./rule-catalog.types";

export interface SiteSafetyConfigItem {
  id: string;
  siteId: string;
  confidenceThreshold: number;
  helmetConfirmationDuration?: number;
  confirmationDuration: number;
  vestConfirmationDuration?: number;
  restrictedAreaConfirmationDuration?: number;
  cooldownDuration: number;
  enableNoHelmet: boolean;
  enableNoVest: boolean;
  enableRestrictedArea: boolean;
  ruleConfigs?: RuleConfigItem[];
  configVersion?: number;
  modelVersionId?: string | null;
  updatedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SiteContactOfficer {
  userId?: string;
  name: string;
  roleTitle?: string;
  phones: string[];
}

export interface SiteItem {
  id: string;
  name: string;
  code: string;
  address?: string | null;
  description?: string | null;
  status: SiteStatus;
  startDate?: string | null;
  endDate?: string | null;
  createdAt: string;
  updatedAt: string;
  zones?: ZoneItem[];
  safetyConfigs?: SiteSafetyConfigItem[];
  restrictedAreas?: RestrictedAreaItem[];
  cameraCount?: number;
  zoneCount?: number;
  restrictedAreaCount?: number;
  complianceRate?: number;
  contactPerson?: string;
  contactPhone?: string;
  contactOfficers?: SiteContactOfficer[];
  _count?: {
    zones?: number;
    restrictedAreas?: number;
    cameras?: number;
  };
}

// ============================================================================
// 3. QUERY & MUTATION PAYLOADS
// ============================================================================

export interface SiteQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: SiteStatus | string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface ZoneQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  siteId?: string;
  status?: ZoneStatus | string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface RestrictedAreaQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  siteId?: string;
  zoneId?: string;
  status?: RestrictedAreaStatus | string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface CreateSitePayload {
  name: string;
  code: string;
  address?: string;
  description?: string;
  status?: SiteStatus;
  startDate?: string;
  endDate?: string;
  contactPerson?: string;
  contactPhone?: string;
  contactOfficers?: SiteContactOfficer[];
}

export interface UpdateSitePayload {
  name?: string;
  code?: string;
  address?: string | null;
  description?: string | null;
  status?: SiteStatus;
  startDate?: string | null;
  endDate?: string | null;
  contactPerson?: string | null;
  contactPhone?: string | null;
  contactOfficers?: SiteContactOfficer[];
}

export interface CreateZonePayload {
  name: string;
  code: string;
  description?: string;
  status?: ZoneStatus;
}

export interface CreateRestrictedAreaPayload {
  zoneId?: string | null;
  name: string;
  description?: string | null;
  boundary?: RestrictedAreaPoint[];
  status?: RestrictedAreaStatus;
}

export interface UpdateSiteSafetyConfigPayload {
  confidenceThreshold?: number;
  helmetConfirmationDuration?: number;
  confirmationDuration?: number;
  vestConfirmationDuration?: number;
  restrictedAreaConfirmationDuration?: number;
  cooldownDuration?: number;
  enableNoHelmet?: boolean;
  enableNoVest?: boolean;
  enableRestrictedArea?: boolean;
  ruleConfigs?: RuleConfigItem[];
  modelVersionId?: string | null;
}

export interface UpdateZonePayload {
  name?: string;
  code?: string;
  description?: string | null;
  status?: ZoneStatus;
}

export interface UpdateRestrictedAreaPayload {
  zoneId?: string | null;
  name?: string;
  description?: string | null;
  boundary?: RestrictedAreaPoint[];
  status?: RestrictedAreaStatus;
}

export interface InvalidateSafetyRuleCachePayload {
  siteId?: string;
  cameraId?: string;
}

export interface SystemDefaultSafetyConfigResponse {
  confidenceThreshold: number;
  helmetConfirmationDuration?: number;
  confirmationDuration: number;
  vestConfirmationDuration?: number;
  restrictedAreaConfirmationDuration?: number;
  cooldownDuration: number;
  rules?: {
    enableNoHelmet: boolean;
    enableNoVest: boolean;
    enableRestrictedArea: boolean;
  };
  enableNoHelmet?: boolean;
  enableNoVest?: boolean;
  enableRestrictedArea?: boolean;
  modelVersionId?: string | null;
  source?: string;
}

export interface CameraSafetyConfigItem {
  id: string;
  cameraId: string;
  confidenceThreshold: number | null;
  helmetConfirmationDuration?: number | null;
  confirmationDuration: number | null;
  vestConfirmationDuration?: number | null;
  restrictedAreaConfirmationDuration?: number | null;
  cooldownDuration: number | null;
  enableNoHelmet: boolean | null;
  enableNoVest: boolean | null;
  enableRestrictedArea: boolean | null;
  ruleConfigs?: RuleConfigItem[];
  configVersion?: number;
  modelVersionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ArchiveSiteResponse {
  message: string;
  site: SiteItem;
}

export interface UpdateCameraSafetyConfigPayload {
  confidenceThreshold?: number | null;
  helmetConfirmationDuration?: number | null;
  confirmationDuration?: number | null;
  vestConfirmationDuration?: number | null;
  restrictedAreaConfirmationDuration?: number | null;
  cooldownDuration?: number | null;
  enableNoHelmet?: boolean | null;
  enableNoVest?: boolean | null;
  enableRestrictedArea?: boolean | null;
  ruleConfigs?: RuleConfigItem[];
  modelVersionId?: string | null;
}

export interface EffectiveSafetyConfigResponse {
  siteId: string;
  zoneId?: string | null;
  ruleConfigs?: EffectiveRuleConfigItem[];
  configVersion?: number;
  siteName: string | null;
  siteCode: string | null;
  cameraId: string | null;
  cameraName: string | null;
  cameraCode: string | null;
  captureFps?: number;
  roiPolygon?: any;
  motionSensitivity?: number;
  confidenceThreshold: number;
  helmetConfirmationDuration?: number;
  confirmationDuration: number;
  vestConfirmationDuration?: number;
  restrictedAreaConfirmationDuration?: number;
  cooldownDuration: number;
  rules: {
    enableNoHelmet: boolean;
    enableNoVest: boolean;
    enableRestrictedArea: boolean;
  };
  modelVersion?: any;
  restrictedAreas?: any[];
  source: string;
  resolvedAt: string;
}

export interface SiteListResponse {
  data: SiteItem[];
  meta: PaginationMeta;
}
