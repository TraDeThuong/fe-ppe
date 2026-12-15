"use client";

import { useEffect, useState } from "react";
import { Edit2, Eye, EyeOff, Lock } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import {
  isRedactedConfigValue,
  isSensitiveSystemConfig,
} from "@/lib/system-config";
import { useLocale } from "@/providers/locale-provider";
import type { SystemConfigCategory, SystemConfigItem, UpdateSystemConfigPayload } from "@/types";

export interface EditConfigModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: SystemConfigItem | null;
  onSubmit: (key: string, payload: UpdateSystemConfigPayload) => Promise<void>;
  loading?: boolean;
}

export function EditConfigModal({
  open,
  onOpenChange,
  config,
  onSubmit,
  loading = false,
}: EditConfigModalProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";

  const [category, setCategory] = useState<SystemConfigCategory>("GENERAL");
  const [valueType, setValueType] = useState<"string" | "number" | "boolean" | "json">("string");
  const [valueStr, setValueStr] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [valueTouched, setValueTouched] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSecurityLocked =
    category === "SECURITY" || isSensitiveSystemConfig(config?.key);
  const isSensitiveConfig =
    isSecurityLocked || isSensitiveSystemConfig(config);

  useEffect(() => {
    if (open && config) {
      const nextCategory =
        (config.category as SystemConfigCategory) || "GENERAL";
      const forcePrivate =
        nextCategory === "SECURITY" || isSensitiveSystemConfig(config.key);
      setCategory(nextCategory);
      setDescription(config.description || "");
      setIsPublic(forcePrivate ? false : config.isPublic || false);
      setValueTouched(false);
      setShowSecret(false);

      if (isRedactedConfigValue(config.value)) {
        setValueType("string");
        setValueStr("");
      } else if (typeof config.value === "boolean") {
        setValueType("boolean");
        setValueStr(String(config.value));
      } else if (typeof config.value === "number") {
        setValueType("number");
        setValueStr(String(config.value));
      } else if (typeof config.value === "object" && config.value !== null) {
        setValueType("json");
        setValueStr(JSON.stringify(config.value, null, 2));
      } else {
        setValueType("string");
        setValueStr(String(config.value ?? ""));
      }
      setError(null);
    }
  }, [open, config]);

  const handleValueTypeChange = (
    nextType: "string" | "number" | "boolean" | "json",
  ) => {
    setValueType(nextType);
    if (nextType === "boolean") {
      setValueStr((prev) =>
        prev.trim().toLowerCase() === "false" ? "false" : "true",
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setError(null);

    if (description.trim().length > 255) {
      setError(
        isVietnamese
          ? "Mô tả không được vượt quá 255 ký tự."
          : "Description must not exceed 255 characters.",
      );
      return;
    }

    const shouldOmitSecretValue =
      isSensitiveConfig &&
      valueType !== "boolean" &&
      !valueTouched &&
      valueStr.trim() === "";

    let parsedValue: unknown = valueStr;
    if (!shouldOmitSecretValue) {
      if (valueType === "boolean") {
        parsedValue = valueStr === "true";
      } else if (valueType === "number") {
        const trimmed = valueStr.trim();
        const num = Number(trimmed);
        if (!trimmed || !Number.isFinite(num)) {
          setError(isVietnamese ? "Giá trị phải là một con số hợp lệ." : "Value must be a valid number.");
          return;
        }
        parsedValue = num;
      } else if (valueType === "json") {
        try {
          parsedValue = JSON.parse(valueStr);
        } catch {
          setError(isVietnamese ? "Cú pháp JSON không hợp lệ. Vui lòng kiểm tra lại." : "Invalid JSON syntax. Please check again.");
          return;
        }
      }
    }

    try {
      await onSubmit(config.key, {
        category,
        ...(shouldOmitSecretValue ? {} : { value: parsedValue }),
        description: description.trim(),
        isPublic: isSecurityLocked ? false : isPublic,
      });
      onOpenChange(false);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : isVietnamese
          ? "Không thể cập nhật cấu hình lúc này."
          : "Failed to update configuration.";
      setError(msg);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t("system.modals.editTitle")}
      description={
        isVietnamese
          ? `Chỉnh sửa tham số cấu hình: ${config?.key || ""}`
          : `Edit configuration parameter: ${config?.key || ""}`
      }
      icon={<Edit2 className="h-5 w-5 text-primary" />}
      footer={
        <div className="flex w-full items-center justify-end gap-2.5">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            {t("system.modals.cancel")}
          </Button>

          <Button form="edit-config-form" type="submit" variant="primary" disabled={loading}>
            <span>{loading ? t("system.modals.saving") : t("system.modals.save")}</span>
          </Button>
        </div>
      }
    >
      <form id="edit-config-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-foreground mb-1.5">
            {t("system.modals.keyLabel")} ({isVietnamese ? "Không thể sửa" : "Read-only"})
          </label>
          <input
            type="text"
            disabled
            value={config?.key || ""}
            className="w-full rounded-xl border border-border/40 bg-muted/60 px-3 py-2 text-sm font-mono text-muted-foreground"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">
              {t("system.modals.categoryLabel")}
            </label>
            <select
              value={category}
              onChange={(e) => {
                const nextCategory = e.target.value as SystemConfigCategory;
                setCategory(nextCategory);
                if (nextCategory === "SECURITY") {
                  setIsPublic(false);
                }
              }}
              className="w-full rounded-xl border border-border/40 bg-surface px-3 py-2 text-sm text-foreground shadow-[inset_2px_2px_4px_rgba(0,0,0,0.06)] focus:border-primary focus:outline-none dark:shadow-[inset_2px_2px_4px_rgba(0,0,0,0.3)]"
            >
              <option value="GENERAL">GENERAL</option>
              <option value="SECURITY">SECURITY</option>
              <option value="INTEGRATION">INTEGRATION</option>
              <option value="FEATURE_FLAG">FEATURE_FLAG</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">
              {isVietnamese ? "Kiểu dữ liệu" : "Data Type"}
            </label>
            <select
              value={valueType}
              onChange={(e) =>
                handleValueTypeChange(
                  e.target.value as "string" | "number" | "boolean" | "json",
                )
              }
              className="w-full rounded-xl border border-border/40 bg-surface px-3 py-2 text-sm text-foreground shadow-[inset_2px_2px_4px_rgba(0,0,0,0.06)] focus:border-primary focus:outline-none dark:shadow-[inset_2px_2px_4px_rgba(0,0,0,0.3)]"
            >
              <option value="string">String</option>
              <option value="number">Number</option>
              <option value="boolean">Boolean</option>
              <option value="json">JSON Object</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-foreground mb-1.5">
            {t("system.modals.valueLabel")} {isSensitiveConfig ? "" : "*"}
          </label>
          {valueType === "boolean" ? (
            <select
              value={valueStr}
              onChange={(e) => {
                setValueTouched(true);
                setValueStr(e.target.value);
              }}
              className="w-full rounded-xl border border-border/40 bg-surface px-3 py-2 text-sm text-foreground shadow-[inset_2px_2px_4px_rgba(0,0,0,0.06)] focus:border-primary focus:outline-none dark:shadow-[inset_2px_2px_4px_rgba(0,0,0,0.3)]"
            >
              <option value="true">true</option>
              <option value="false">false</option>
            </select>
          ) : isSensitiveConfig && valueType !== "json" ? (
            <div className="space-y-1.5">
              <div className="relative">
                <input
                  type={showSecret ? "text" : "password"}
                  autoComplete="new-password"
                  value={valueStr}
                  onChange={(e) => {
                    setValueTouched(true);
                    setValueStr(e.target.value);
                  }}
                  placeholder={t("system.configs.leaveBlankToKeep")}
                  className="w-full font-mono rounded-xl border border-border/40 bg-surface pl-3 pr-10 py-2 text-sm text-foreground shadow-[inset_2px_2px_4px_rgba(0,0,0,0.06)] focus:border-primary focus:outline-none dark:shadow-[inset_2px_2px_4px_rgba(0,0,0,0.3)]"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground transition"
                  aria-label={showSecret ? t("system.configs.hideSecret") : t("system.configs.revealSecret")}
                >
                  {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {t("system.configs.secretKeepHint")}
              </p>
            </div>
          ) : (
            <textarea
              required={!isSensitiveConfig}
              rows={valueType === "json" ? 4 : 2}
              value={valueStr}
              onChange={(e) => {
                setValueTouched(true);
                setValueStr(e.target.value);
              }}
              placeholder={isSensitiveConfig ? t("system.configs.leaveBlankToKeep") : undefined}
              className="w-full font-mono rounded-xl border border-border/40 bg-surface px-3 py-2 text-sm text-foreground shadow-[inset_2px_2px_4px_rgba(0,0,0,0.06)] focus:border-primary focus:outline-none dark:shadow-[inset_2px_2px_4px_rgba(0,0,0,0.3)]"
            />
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-foreground mb-1.5">
            {t("system.modals.descLabel")}
          </label>
          <input
            type="text"
            maxLength={255}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-border/40 bg-surface px-3 py-2 text-sm text-foreground shadow-[inset_2px_2px_4px_rgba(0,0,0,0.06)] focus:border-primary focus:outline-none dark:shadow-[inset_2px_2px_4px_rgba(0,0,0,0.3)]"
          />
        </div>

        <div className="space-y-1 pt-1">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="edit-isPublic"
              checked={isSecurityLocked ? false : isPublic}
              disabled={isSecurityLocked}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="h-4 w-4 rounded border-border text-primary focus:ring-primary disabled:opacity-50"
            />
            <label
              htmlFor="edit-isPublic"
              className={`inline-flex items-center gap-1.5 text-xs ${
                isSecurityLocked ? "text-muted-foreground cursor-not-allowed" : "text-foreground cursor-pointer"
              }`}
            >
              {isSecurityLocked && <Lock className="h-3 w-3 shrink-0" />}
              <span>{t("system.modals.publicLabel")}</span>
            </label>
          </div>
          {isSecurityLocked && (
            <p className="pl-6 text-[11px] text-muted-foreground">
              {t("system.configs.securityPrivateLocked")}
            </p>
          )}
        </div>
      </form>
    </Modal>
  );
}
