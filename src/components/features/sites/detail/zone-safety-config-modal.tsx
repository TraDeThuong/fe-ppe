"use client";

import { useEffect, useState } from "react";
import { RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { RuleConfigEditorList } from "@/components/features/safety-rules/rule-config-editor-list";
import {
  useDeleteZoneSafetyConfig,
  useUpdateZoneSafetyConfig,
  useZoneSafetyConfig,
} from "@/hooks/sites/use-zone-safety-config";
import { useRuleCatalog } from "@/providers/rule-catalog-provider";
import { useLocale } from "@/providers/locale-provider";
import { toast } from "@/lib/toast";
import type {
  ModelCapabilityManifest,
  RuleConfigItem,
} from "@/types/rule-catalog.types";

export interface ZoneSafetyConfigModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  zone: { id: string; name: string; code: string } | null;
  canManage?: boolean;
  modelCapabilities?: ModelCapabilityManifest | null;
}

export function ZoneSafetyConfigModal({
  open,
  onOpenChange,
  zone,
  canManage = true,
  modelCapabilities,
}: ZoneSafetyConfigModalProps) {
  const { locale } = useLocale();
  const isVi = locale === "vi-VN";
  const { activeRules } = useRuleCatalog();
  const { data: zoneConfig, isLoading } = useZoneSafetyConfig(
    zone?.id,
    open && Boolean(zone?.id),
  );
  const updateMutation = useUpdateZoneSafetyConfig();
  const deleteMutation = useDeleteZoneSafetyConfig();

  const [ruleConfigs, setRuleConfigs] = useState<RuleConfigItem[]>([]);

  useEffect(() => {
    if (zoneConfig) {
      setRuleConfigs(Array.isArray(zoneConfig.ruleConfigs) ? zoneConfig.ruleConfigs : []);
    } else if (open) {
      setRuleConfigs([]);
    }
  }, [zoneConfig, open]);

  const handleSave = async () => {
    if (!zone?.id) return;
    try {
      await updateMutation.mutateAsync({
        zoneId: zone.id,
        payload: { ruleConfigs },
      });
      toast.success(
        isVi
          ? `Đã lưu ghi đè quy tắc cho khu vực ${zone.name}`
          : `Saved zone rule overrides for ${zone.name}`,
      );
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.message || (isVi ? "Không thể lưu cấu hình khu vực" : "Failed to save zone config"));
    }
  };

  const handleReset = async () => {
    if (!zone?.id) return;
    try {
      await deleteMutation.mutateAsync(zone.id);
      toast.success(
        isVi
          ? "Đã xóa ghi đè khu vực, quay về kế thừa từ công trường"
          : "Reset zone overrides back to site defaults",
      );
      setRuleConfigs([]);
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.message || (isVi ? "Không thể đặt lại cấu hình" : "Failed to reset zone config"));
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={
        zone
          ? isVi
            ? `Quy tắc an toàn khu vực: ${zone.name}`
            : `Zone Safety Rules: ${zone.name}`
          : isVi
            ? "Quy tắc an toàn khu vực"
            : "Zone Safety Rules"
      }
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <Button
            variant="outline"
            size="sm"
            disabled={!canManage || deleteMutation.isPending || !zoneConfig?.id}
            onClick={() => void handleReset()}
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1" />
            {isVi ? "Về mặc định công trường" : "Reset to site default"}
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              {isVi ? "Đóng" : "Close"}
            </Button>
            {canManage && (
              <Button
                size="sm"
                disabled={updateMutation.isPending}
                onClick={() => void handleSave()}
              >
                <Save className="h-3.5 w-3.5 mr-1" />
                {isVi ? "Lưu ghi đè" : "Save overrides"}
              </Button>
            )}
          </div>
        </div>
      }
    >
      {isLoading ? (
        <div className="py-8 text-center text-xs text-muted-foreground">
          {isVi ? "Đang tải cấu hình khu vực..." : "Loading zone configuration..."}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            {isVi
              ? "Các thay đổi tại đây ghi đè cấu hình cấp công trường cho toàn bộ camera thuộc khu vực này."
              : "Changes here override site-level settings for all cameras inside this zone."}
          </p>
          <RuleConfigEditorList
            catalog={activeRules}
            value={ruleConfigs}
            onChange={setRuleConfigs}
            disabled={!canManage}
            modelCapabilities={modelCapabilities}
          />
        </div>
      )}
    </Modal>
  );
}
