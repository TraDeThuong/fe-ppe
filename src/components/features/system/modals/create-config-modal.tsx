"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, Lock, Plus, Settings } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { isSensitiveSystemConfig } from "@/lib/system-config";
import { useLocale } from "@/providers/locale-provider";
import type { CreateSystemConfigPayload, SystemConfigCategory } from "@/types";

export interface CreateConfigModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: CreateSystemConfigPayload) => Promise<void>;
  loading?: boolean;
}

export function CreateConfigModal({
  open,
  onOpenChange,
  onSubmit,
  loading = false,
}: CreateConfigModalProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";

  const [key, setKey] = useState("");
  const [category, setCategory] = useState<SystemConfigCategory>("GENERAL");
  const [valueType, setValueType] = useState<"string" | "number" | "boolean" | "json">("string");
  const [valueStr, setValueStr] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSecurityLocked =
    category === "SECURITY" || isSensitiveSystemConfig(key);
  const isSensitiveConfig = isSecurityLocked;

  useEffect(() => {
    if (!open) {
      setKey("");
      setCategory("GENERAL");
      setValueType("string");
      setValueStr("");
      setDescription("");
      setIsPublic(false);
      setShowSecret(false);
      setError(null);
    }
  }, [open]);

  const handleValueTypeChange = (
    nextType: "string" | "number" | "boolean" | "json",
  ) => {
    setValueType(nextType);
    if (nextType === "boolean") {
      setValueStr((prev) => (prev === "false" ? "false" : "true"));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedKey = key.trim();
    if (!trimmedKey) {
      setError(isVietnamese ? "Vui lòng nhập khóa cấu hình." : "Please enter config key.");
      return;
    }
    if (trimmedKey.length < 2 || trimmedKey.length > 100) {
      setError(
        isVietnamese
          ? "Khóa cấu hình phải có độ dài từ 2 đến 100 ký tự."
          : "Config key must be between 2 and 100 characters.",
      );
      return;
    }
    if (!/^[a-z0-9_.-]+$/i.test(trimmedKey)) {
      setError(
        isVietnamese
          ? "Khóa cấu hình chỉ được chứa chữ cái, chữ số, dấu chấm (.), gạch nối (-) và gạch dưới (_)."
          : "Config key may only contain letters, numbers, dots (.), hyphens (-), and underscores (_).",
      );
      return;
    }
    if (description.trim().length > 255) {
      setError(
        isVietnamese
          ? "Mô tả không được vượt quá 255 ký tự."
          : "Description must not exceed 255 characters.",
      );
      return;
    }

    let parsedValue: unknown = valueStr;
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
        setError(
          isVietnamese
            ? "Cú pháp JSON không hợp lệ. Vui lòng kiểm tra lại dấu ngoặc và dấu nháy."
            : "Invalid JSON syntax. Please check quotes and brackets."
        );
        return;
      }
    }

    try {
      await onSubmit({
        key: key.trim(),
        category,
        value: parsedValue,
        description: description.trim() || undefined,
        isPublic: isSecurityLocked ? false : isPublic,
      });
      onOpenChange(false);
      setKey("");
      setValueStr("");
      setDescription("");
      setIsPublic(false);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : isVietnamese
          ? "Không thể tạo cấu hình lúc này."
          : "Failed to create configuration.";
      setError(msg);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t("system.modals.createTitle")}
      description={
        isVietnamese
          ? "Thêm mới một biến tham số vận hành cho hệ thống microservices."
          : "Add a new operational parameter for the microservices system."
      }
      icon={<Settings className="h-5 w-5 text-primary" />}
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

          <Button form="create-config-form" type="submit" variant="primary" disabled={loading}>
            <Plus className="mr-1.5 h-4 w-4" />
            <span>{loading ? t("system.modals.saving") : t("system.modals.save")}</span>
          </Button>
        </div>
      }
    >
      <form id="create-config-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-foreground mb-1.5">
            {t("system.modals.keyLabel")} *
          </label>
          <input
            type="text"
            required
            minLength={2}
            maxLength={100}
            value={key}
            onChange={(e) => {
              const nextKey = e.target.value;
              setKey(nextKey);
              if (isSensitiveSystemConfig(nextKey)) {
                setIsPublic(false);
              }
            }}
            placeholder={isVietnamese ? "ví dụ: app.maintenance_mode" : "e.g.: app.maintenance_mode"}
            className="w-full rounded-xl border border-border/40 bg-surface px-3 py-2 text-sm text-foreground shadow-[inset_2px_2px_4px_rgba(0,0,0,0.06)] focus:border-primary focus:outline-none dark:shadow-[inset_2px_2px_4px_rgba(0,0,0,0.3)]"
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
            {t("system.modals.valueLabel")} *
          </label>
          {valueType === "boolean" ? (
            <select
              value={valueStr}
              onChange={(e) => setValueStr(e.target.value)}
              className="w-full rounded-xl border border-border/40 bg-surface px-3 py-2 text-sm text-foreground shadow-[inset_2px_2px_4px_rgba(0,0,0,0.06)] focus:border-primary focus:outline-none dark:shadow-[inset_2px_2px_4px_rgba(0,0,0,0.3)]"
            >
              <option value="true">true</option>
              <option value="false">false</option>
            </select>
          ) : isSensitiveConfig && valueType === "string" ? (
            <div className="relative">
              <input
                type={showSecret ? "text" : "password"}
                required
                autoComplete="new-password"
                value={valueStr}
                onChange={(e) => setValueStr(e.target.value)}
                placeholder={isVietnamese ? "Nhập giá trị bảo mật..." : "Enter secret value..."}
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
          ) : (
            <textarea
              required
              rows={valueType === "json" ? 4 : 2}
              value={valueStr}
              onChange={(e) => setValueStr(e.target.value)}
              placeholder={valueType === "json" ? '{\n  "enabled": true\n}' : (isVietnamese ? "Nhập giá trị..." : "Enter value...")}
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
            placeholder={isVietnamese ? "Mô tả mục đích cấu hình..." : "Describe config purpose..."}
            className="w-full rounded-xl border border-border/40 bg-surface px-3 py-2 text-sm text-foreground shadow-[inset_2px_2px_4px_rgba(0,0,0,0.06)] focus:border-primary focus:outline-none dark:shadow-[inset_2px_2px_4px_rgba(0,0,0,0.3)]"
          />
        </div>

        <div className="space-y-1 pt-1">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="create-isPublic"
              checked={isSecurityLocked ? false : isPublic}
              disabled={isSecurityLocked}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="h-4 w-4 rounded border-border text-primary focus:ring-primary disabled:opacity-50"
            />
            <label
              htmlFor="create-isPublic"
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
