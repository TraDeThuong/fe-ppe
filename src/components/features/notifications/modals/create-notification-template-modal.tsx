"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { SculptedModal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-can";
import { useLocale } from "@/providers/locale-provider";
import {
  useCreateNotificationTemplate,
  useNotificationTemplatesCatalog,
} from "@/hooks/notifications/use-notification-templates";
import {
  generateUniqueEntityCode,
  isCodeTaken,
  sanitizeManualCode,
} from "@/lib/code-generator";
import { PREDEFINED_SYSTEM_TEMPLATES } from "../notification-predefined-data";
import type {
  CreateNotificationTemplatePayload,
  NotificationChannel,
} from "@/types";

export interface CreateNotificationTemplateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

const COMMON_PLACEHOLDERS = [
  { key: "{{userName}}", labelVi: "Tên người nhận", labelEn: "Recipient name", sample: "Lê Hoàng Nam" },
  { key: "{{siteName}}", labelVi: "Tên công trường", labelEn: "Site name", sample: "KCN VSIP II" },
  { key: "{{zoneName}}", labelVi: "Khu vực / Tầng", labelEn: "Zone / Floor", sample: "Khu A - Tầng 3" },
  { key: "{{cameraCode}}", labelVi: "Mã Camera", labelEn: "Camera code", sample: "CAM-01" },
  { key: "{{violationType}}", labelVi: "Loại vi phạm", labelEn: "Violation type", sample: "NO_HELMET" },
  { key: "{{timestamp}}", labelVi: "Thời gian", labelEn: "Timestamp", sample: "14:30 28/10/2026" },
  { key: "{{actionUrl}}", labelVi: "Liên kết xử lý", labelEn: "Action URL", sample: "/incidents/inc-01" },
];

export function CreateNotificationTemplateModal({
  open,
  onOpenChange,
  onSuccess,
}: CreateNotificationTemplateModalProps) {
  const { locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const formId = useId();

  const [code, setCode] = useState("");
  const [isCodeManual, setIsCodeManual] = useState(false);
  const [name, setName] = useState("");
  const [channel, setChannel] = useState<NotificationChannel>("IN_APP");
  const [subjectTemplate, setSubjectTemplate] = useState("");
  const [contentTemplate, setContentTemplate] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const can = useCan();
  const canReadTemplates =
    can("NOTIFICATION_TEMPLATE_READ") || can("NOTIFICATION_TEMPLATE_MANAGE");

  const { data: templatesCatalog = [] } = useNotificationTemplatesCatalog({
    enabled: open && canReadTemplates,
  });
  const existingTemplateCodes = useMemo(() => {
    const codes = new Set<string>();
    for (const item of PREDEFINED_SYSTEM_TEMPLATES) {
      codes.add(item.code.toUpperCase());
    }
    for (const item of templatesCatalog) {
      if (item.code) codes.add(item.code.toUpperCase());
    }
    return Array.from(codes);
  }, [templatesCatalog]);

  useEffect(() => {
    if (!open) return;
    setCode((prev) => {
      if (prev.trim() && !isCodeTaken(prev, existingTemplateCodes)) return prev;
      return generateUniqueEntityCode({
        prefix: "TPL",
        extraHint: channel,
        nameHint: name,
        existingCodes: existingTemplateCodes,
        separator: "_",
      });
    });
  }, [open, existingTemplateCodes]);

  const handleRandomizeCode = () => {
    const nextCode = generateUniqueEntityCode({
      prefix: "TPL",
      extraHint: channel,
      nameHint: name,
      existingCodes: [...existingTemplateCodes, code],
      separator: "_",
    });
    setCode(nextCode);
    setIsCodeManual(false);
  };

  const isDuplicateCode = useMemo(
    () => Boolean(code.trim()) && isCodeTaken(code, existingTemplateCodes),
    [code, existingTemplateCodes],
  );

  const createMutation = useCreateNotificationTemplate({
    onSuccess: () => {
      onOpenChange(false);
      resetForm();
      onSuccess?.();
    },
  });

  const resetForm = () => {
    setCode("");
    setIsCodeManual(false);
    setName("");
    setChannel("IN_APP");
    setSubjectTemplate("");
    setContentTemplate("");
    setDescription("");
    setStatus("ACTIVE");
  };

  const handleInsertPlaceholder = (placeholderKey: string) => {
    setContentTemplate((prev) => `${prev} ${placeholderKey} `);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !contentTemplate.trim() || isDuplicateCode) return;

    const sanitizedManual = sanitizeManualCode(code, "underscore_upper");
    const finalCode =
      sanitizedManual.length >= 2
        ? sanitizedManual
        : generateUniqueEntityCode({
            prefix: "TPL",
            extraHint: channel,
            nameHint: name,
            existingCodes: existingTemplateCodes,
            separator: "_",
          });

    const payload: CreateNotificationTemplatePayload = {
      code: finalCode,
      name: name.trim(),
      channel,
      subjectTemplate: subjectTemplate.trim() || null,
      contentTemplate: contentTemplate.trim(),
      status,
      description: description.trim() || undefined,
    };

    createMutation.mutate(payload);
  };

  return (
    <SculptedModal
      open={open}
      onOpenChange={onOpenChange}
      preventClose={createMutation.isPending}
      title={isVietnamese ? "Tạo mẫu thông báo tùy chỉnh" : "Create Custom Notification Template"}
      description={
        isVietnamese
          ? "Tạo khuôn mẫu thông báo mới kèm các biến nội suy động"
          : "Define a reusable notification template with dynamic variables"
      }
      icon={<Plus className="size-5 text-primary" />}
      size="lg"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={createMutation.isPending}
          >
            {isVietnamese ? "Hủy bỏ" : "Cancel"}
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="sm"
            disabled={
              createMutation.isPending ||
              isDuplicateCode ||
              !name.trim() ||
              !contentTemplate.trim()
            }
            className="flex items-center gap-1.5 font-bold shadow-[2px_2px_6px_var(--shadow-dark)]"
          >
            <Plus className="size-4" />
            <span>
              {createMutation.isPending
                ? isVietnamese
                  ? "Đang lưu..."
                  : "Saving..."
                : isVietnamese
                  ? "Lưu mẫu thông báo"
                  : "Create Template"}
            </span>
          </Button>
        </>
      }
    >
      {/* Form Body */}
      <form id={formId} onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Tên hiển thị */}
          <div>
            <label htmlFor={`${formId}-name`} className="mb-1 block text-xs font-semibold text-foreground">
              {isVietnamese ? "Tên hiển thị mẫu *" : "Template Display Name *"}
            </label>
            <input
              id={`${formId}-name`}
              name="name"
              type="text"
              required
              value={name}
              onChange={(e) => {
                const nextName = e.target.value;
                setName(nextName);
                if (!isCodeManual) {
                  setCode(
                    generateUniqueEntityCode({
                      prefix: "TPL",
                      extraHint: channel,
                      nameHint: nextName,
                      existingCodes: existingTemplateCodes,
                      separator: "_",
                    }),
                  );
                }
              }}
              placeholder={
                isVietnamese
                  ? "VD: Cảnh báo công nhân vào vùng cấm"
                  : "e.g., Worker entered restricted area alert"
              }
              className="w-full rounded-xl border border-border/40 bg-background px-3 py-2 text-xs text-foreground shadow-[inset_2px_2px_4px_var(--shadow-dark)] outline-none focus:border-primary/60"
            />
          </div>

          {/* Mã mẫu (Template Code) */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor={`${formId}-code`} className="block text-xs font-semibold text-foreground">
                {isVietnamese ? "Mã khuôn mẫu" : "Template Code"}
              </label>
              <button
                type="button"
                onClick={handleRandomizeCode}
                disabled={createMutation.isPending}
                className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary transition hover:bg-primary/20 disabled:opacity-50"
                title={
                  isVietnamese
                    ? "Tự động tạo mã mẫu thông báo ngẫu nhiên không trùng"
                    : "Generate a unique random template code"
                }
              >
                <RefreshCw className="size-3" />
                <span>{isVietnamese ? "Tạo mã ngẫu nhiên" : "Randomize"}</span>
              </button>
            </div>
            <input
              id={`${formId}-code`}
              name="code"
              type="text"
              value={code}
              onChange={(e) => {
                const nextVal = sanitizeManualCode(
                  e.target.value,
                  "underscore_upper",
                );
                setCode(nextVal);
                setIsCodeManual(Boolean(nextVal.trim()));
              }}
              placeholder={
                isVietnamese
                  ? "Tự động sinh nếu bỏ trống (VD: TPL_IN_APP_8F2K)"
                  : "Auto-generated if blank (e.g., TPL_IN_APP_8F2K)"
              }
              className={`w-full rounded-xl border bg-background px-3 py-2 font-mono text-xs text-foreground shadow-[inset_2px_2px_4px_var(--shadow-dark)] outline-none ${
                isDuplicateCode
                  ? "border-danger text-danger focus:border-danger"
                  : "border-border/40 focus:border-primary/60"
              }`}
            />
            {isDuplicateCode ? (
              <p role="alert" className="mt-0.5 text-[10px] font-medium text-danger">
                {isVietnamese
                  ? "Mã này đã tồn tại. Vui lòng đổi mã khác hoặc bấm Tạo mã ngẫu nhiên."
                  : "This code already exists. Choose another code or click Randomize."}
              </p>
            ) : (
              <p className="mt-0.5 text-[10px] text-muted-foreground">
                {isVietnamese
                  ? "Tự động chuẩn hóa IN_HOA_KHONG_DAU hoặc bấm Tạo mã ngẫu nhiên"
                  : "Uppercase letters, digits, and underscores (auto-generated)"}
              </p>
            )}
          </div>
        </div>

        {/* Kênh truyền phát & Trạng thái */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`${formId}-channel`} className="mb-1 block text-xs font-semibold text-foreground">
              {isVietnamese ? "Kênh truyền phát" : "Channel"}
            </label>
            <select
              id={`${formId}-channel`}
              name="channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value as NotificationChannel)}
              className="w-full rounded-xl border border-border/40 bg-background px-3 py-2 text-xs font-semibold text-foreground shadow-[inset_2px_2px_4px_var(--shadow-dark)] outline-none focus:border-primary/60"
            >
              <option value="IN_APP">{isVietnamese ? "Thông báo trên Web" : "In-App Web"}</option>
              <option value="EMAIL">{isVietnamese ? "Thư điện tử" : "Email"}</option>
              <option value="WEBHOOK">{isVietnamese ? "Webhook hệ thống" : "Webhook"}</option>
              <option value="ZALO_BOT">Zalo Bot</option>
            </select>
          </div>

          <div>
            <label htmlFor={`${formId}-status`} className="mb-1 block text-xs font-semibold text-foreground">
              {isVietnamese ? "Trạng thái kích hoạt" : "Status"}
            </label>
            <select
              id={`${formId}-status`}
              name="status"
              value={status}
              onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")}
              className="w-full rounded-xl border border-border/40 bg-background px-3 py-2 text-xs font-semibold text-foreground shadow-[inset_2px_2px_4px_var(--shadow-dark)] outline-none focus:border-primary/60"
            >
              <option value="ACTIVE">{isVietnamese ? "Kích hoạt — Sẵn sàng phát" : "Active — Ready to send"}</option>
              <option value="INACTIVE">{isVietnamese ? "Tạm ngừng — Chặn gửi" : "Inactive — Muted"}</option>
            </select>
          </div>
        </div>

        {/* Tiêu đề khuôn mẫu */}
        <div>
          <label htmlFor={`${formId}-subject`} className="mb-1 block text-xs font-semibold text-foreground">
            {isVietnamese ? "Tiêu đề mẫu" : "Subject Template"}
          </label>
          <input
            id={`${formId}-subject`}
            name="subjectTemplate"
            type="text"
            value={subjectTemplate}
            onChange={(e) => setSubjectTemplate(e.target.value)}
            placeholder={isVietnamese ? "VD: Cảnh báo an toàn tại {{siteName}}" : "e.g., Safety Alert at {{siteName}}"}
            className="w-full rounded-xl border border-border/40 bg-background px-3 py-2 text-xs text-foreground shadow-[inset_2px_2px_4px_var(--shadow-dark)] outline-none focus:border-primary/60"
          />
        </div>

        {/* Biến động chèn nhanh (Placeholders) */}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor={`${formId}-content`} className="flex items-center gap-1 text-xs font-semibold text-foreground">
              <span>{isVietnamese ? "Nội dung khuôn mẫu *" : "Content Template *"}</span>
              <span className="font-normal text-[10px] text-muted-foreground">
                ({isVietnamese ? "Bấm vào thẻ bên dưới để chèn biến" : "Click tags to insert variable"})
              </span>
            </label>
          </div>

          <div className="mb-2 flex flex-wrap gap-1.5">
            {COMMON_PLACEHOLDERS.map((ph) => (
              <button
                key={ph.key}
                type="button"
                onClick={() => handleInsertPlaceholder(ph.key)}
                className="rounded-lg border border-border/40 bg-background/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary shadow-[1px_1px_3px_var(--shadow-dark)] transition-all hover:bg-primary/10 active:shadow-[inset_1px_1px_2px_var(--shadow-dark)]"
                title={`${isVietnamese ? ph.labelVi : ph.labelEn} (${isVietnamese ? "VD" : "e.g."}: ${ph.sample})`}
              >
                + {ph.key}
              </button>
            ))}
          </div>

          <textarea
            id={`${formId}-content`}
            name="contentTemplate"
            required
            rows={4}
            value={contentTemplate}
            onChange={(e) => setContentTemplate(e.target.value)}
            placeholder={
              isVietnamese
                ? "Nhập nội dung mẫu thông báo. Ví dụ: Phát hiện sự cố an toàn tại {{siteName}}, khu vực {{zoneName}}. Đề nghị cán bộ {{userName}} kiểm tra ngay..."
                : "Enter template message. Example: Safety violation detected at {{siteName}}, zone {{zoneName}}. Officer {{userName}} please inspect immediately..."
            }
            className="w-full rounded-xl border border-border/40 bg-background p-3 font-sans text-xs leading-relaxed text-foreground shadow-[inset_2px_2px_4px_var(--shadow-dark)] outline-none focus:border-primary/60"
          />
        </div>

        {/* Mô tả nghiệp vụ */}
        <div>
          <label htmlFor={`${formId}-description`} className="mb-1 block text-xs font-semibold text-foreground">
            {isVietnamese ? "Ghi chú & Hướng dẫn sử dụng mẫu" : "Usage Notes & Description"}
          </label>
          <input
            id={`${formId}-description`}
            name="description"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              isVietnamese
                ? "Ghi chú hoàn cảnh áp dụng mẫu này trong thực tế công trường..."
                : "Notes on when to trigger this template on site..."
            }
            className="w-full rounded-xl border border-border/40 bg-background px-3 py-2 text-xs text-foreground shadow-[inset_2px_2px_4px_var(--shadow-dark)] outline-none focus:border-primary/60"
          />
        </div>
      </form>
    </SculptedModal>
  );
}
