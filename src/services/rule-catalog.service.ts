import { apiClient } from "@/lib/axios";
import { unwrapData } from "@/lib/api-unwrap";
import type {
  CreateRuleCatalogPayload,
  RuleCategory,
  SafetyRuleCatalogItem,
  UpdateRuleCatalogPayload,
  UpdateZoneSafetyConfigPayload,
  ZoneSafetyConfigItem,
} from "@/types/rule-catalog.types";

const BASE = "/safety-rules";

export const ruleCatalogService = {
  async getCatalog(params?: {
    category?: RuleCategory;
    includeArchived?: boolean;
  }): Promise<SafetyRuleCatalogItem[]> {
    const query = new URLSearchParams();
    if (params?.category) query.set("category", params.category);
    if (params?.includeArchived) query.set("includeArchived", "true");
    const qs = query.toString();
    const res = await apiClient.get<unknown>(
      `${BASE}/catalog${qs ? `?${qs}` : ""}`,
    );
    const data = unwrapData<SafetyRuleCatalogItem[]>(res);
    return Array.isArray(data) ? data : [];
  },

  async createRule(payload: CreateRuleCatalogPayload): Promise<SafetyRuleCatalogItem> {
    const res = await apiClient.post<unknown>(`${BASE}/catalog`, payload);
    return unwrapData<SafetyRuleCatalogItem>(res);
  },

  async updateRule(
    id: string,
    payload: UpdateRuleCatalogPayload,
  ): Promise<SafetyRuleCatalogItem> {
    const res = await apiClient.patch<unknown>(`${BASE}/catalog/${id}`, payload);
    return unwrapData<SafetyRuleCatalogItem>(res);
  },

  async archiveRule(id: string, isArchived: boolean): Promise<SafetyRuleCatalogItem> {
    const res = await apiClient.patch<unknown>(`${BASE}/catalog/${id}/archive`, {
      isArchived,
    });
    return unwrapData<SafetyRuleCatalogItem>(res);
  },

  async getZoneSafetyConfig(zoneId: string): Promise<ZoneSafetyConfigItem> {
    const res = await apiClient.get<unknown>(`${BASE}/zones/${zoneId}`);
    return unwrapData<ZoneSafetyConfigItem>(res);
  },

  async updateZoneSafetyConfig(
    zoneId: string,
    payload: UpdateZoneSafetyConfigPayload,
  ): Promise<ZoneSafetyConfigItem> {
    const res = await apiClient.put<unknown>(`${BASE}/zones/${zoneId}`, payload);
    return unwrapData<ZoneSafetyConfigItem>(res);
  },

  async deleteZoneSafetyConfig(zoneId: string): Promise<void> {
    await apiClient.delete(`${BASE}/zones/${zoneId}`);
  },
};
