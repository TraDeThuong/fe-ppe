"use client";

import { useEffect, useId, useState } from "react";
import { FileEdit, Check } from "lucide-react";
import { SculptedModal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/providers/locale-provider";
import {
  useCreateNotificationTemplate,
  useUpdateNotificationTemplate,
} from "@/hooks/notifications/use-notification-templates";
import { COMMON_TEMPLATE_PLACEHOLDERS } from "../notification-template-helpers";
import type { NotificationTemplateItemDto, NotificationChannel } from "@/types";

export interface EditNotificationTemplateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: NotificationTemplateItemDto | null;
  onSuccess?: () => void;
}

const COMMON_PLACEHOLDERS = COMMON_TEMPLATE_PLACEHOLDERS.map((item) => item.token);

export function EditNotificationTemplateModal({
  open,
  onOpenChange,
  template,
  onSuccess,
}: EditNotificationTemplateModalProps) {
  const { locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const formId = useId();

  const [name, setName] = useState("");
  const [channel, setChannel] = useState<NotificationChannel>("IN_APP");
  const [subjectTemplate, setSubjectTemplate] = useState("");
  const [contentTemplate, setContentTemplate] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");

  useEffect(() => {
    if (template) {
      setName(template.name || "");
      setChannel(template.channel || "IN_APP");
      setSubjectTemplate(template.subjectTemplate || "");
      setContentTemplate(template.contentTemplate || "");
      setDescription(template.description || "");
      setStatus(template.status || "ACTIVE");
    }
  }, [template]);

  const createMutation = useCreateNotificationTemplate({
    onSuccess: () => {
      onOpenChange(false);
      onSuccess?.();
    },
  });

  const updateMutation = useUpdateNotificationTemplate({
    onSuccess: () => {
      onOpenChange(false);
      onSuccess?.();
    },
  });

  const handleInsertPlaceholder = (placeholderKey: string) => {
    setContentTemplate((prev) => `${prev} ${placeholderKey} `);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!template || !name.trim() || !contentTemplate.trim()) return;

    // Mẫu hệ thống định sẵn chưa lưu vào DB (id = "sys-...") -> tạo bản ghi trong DB để kích hoạt/chỉnh sửa
    if (template.id.startsWith("sys-")) {
      createMutation.mutate({
        code: template.code,
        name: name.trim(),
        channel,
        subjectTemplate: subjectTemplate.trim() || null,
        contentTemplate: contentTemplate.trim(),
        status,
        description: description.trim() || undefined,
      });
      return;
    }

    updateMutation.mutate({
      id: template.id,
      payload: {
        name: name.trim(),
        channel,
        subjectTemplate: subjectTemplate.trim() || null,
        contentTemplate: contentTemplate.trim(),
        status,
        description: description.trim() || undefined,
      },
    });
  };

  if (!template) return null;

  const isSaving = updateMutation.isPending || createMutation.isPending;

  return (
    <SculptedModal
      open={open}
      onOpenChange={onOpenChange}
      preventClose={isSaving}
      title={
        isVietnamese
          ? `Chỉnh sửa mẫu: ${template.code}`
          : `Edit Template: ${template.code}`
      }
      description={
        isVietnamese
          ? "Cập nhật tiêu đề, nội dung mẫu và trạng thái kích hoạt"
          : "Update subject, message text, and activation state"
      }
      icon={<FileEdit className="size-5 text-primary" />}
      size="lg"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
          >
            {isVietnamese ? "Hủy" : "Cancel"}
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="sm"
            disabled={isSaving || !name.trim() || !contentTemplate.trim()}
            className="flex items-center gap-1.5 font-bold shadow-[2px_2px_6px_var(--shadow-dark)]"
          >
            <Check className="size-4" />
            <span>
              {isSaving
                ? isVietnamese
                  ? "Đang cập nhật..."
                  : "Updating..."
                : isVietnamese
                  ? "Cập nhật mẫu"
                  : "Save Changes"}
            </span>
          </Button>
        </>
      }
    >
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
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-border/40 bg-background px-3 py-2 text-xs text-foreground shadow-[inset_2px_2px_4px_var(--shadow-dark)] outline-none focus:border-primary/60"
            />
          </div>

          {/* Trạng thái hoạt động */}
          <div>
            <label htmlFor={`${formId}-status`} className="mb-1 block text-xs font-semibold text-foreground">
              {isVietnamese ? "Trạng thái kích hoạt" : "Template Status"}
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

        <div>
          <label htmlFor={`${formId}-channel`} className="mb-1 block text-xs font-semibold text-foreground">
            {isVietnamese ? "Kênh truyền phát" : "Delivery Channel"}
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

        {/* Tiêu đề */}
        <div>
          <label htmlFor={`${formId}-subject`} className="mb-1 block text-xs font-semibold text-foreground">
            {isVietnamese ? "Tiêu đề khuôn mẫu" : "Subject Template"}
          </label>
          <input
            id={`${formId}-subject`}
            name="subjectTemplate"
            type="text"
            value={subjectTemplate}
            onChange={(e) => setSubjectTemplate(e.target.value)}
            className="w-full rounded-xl border border-border/40 bg-background px-3 py-2 text-xs text-foreground shadow-[inset_2px_2px_4px_var(--shadow-dark)] outline-none focus:border-primary/60"
          />
        </div>

        {/* Nội dung */}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor={`${formId}-content`} className="text-xs font-semibold text-foreground">
              {isVietnamese ? "Nội dung khuôn mẫu *" : "Content Template *"}
            </label>
          </div>

          <div className="mb-2 flex flex-wrap gap-1">
            {COMMON_PLACEHOLDERS.map((ph) => (
              <button
                key={ph}
                type="button"
                onClick={() => handleInsertPlaceholder(ph)}
                className="rounded-lg border border-border/40 bg-background/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary shadow-[1px_1px_3px_var(--shadow-dark)] transition-all hover:bg-primary/10 active:shadow-[inset_1px_1px_2px_var(--shadow-dark)]"
              >
                + {ph}
              </button>
            ))}
          </div>

          <textarea
            id={`${formId}-content`}
            name="contentTemplate"
            required
            rows={5}
            value={contentTemplate}
            onChange={(e) => setContentTemplate(e.target.value)}
            className="w-full rounded-xl border border-border/40 bg-background p-3 font-sans text-xs leading-relaxed text-foreground shadow-[inset_2px_2px_4px_var(--shadow-dark)] outline-none focus:border-primary/60"
          />
        </div>

        {/* Mô tả */}
        <div>
          <label htmlFor={`${formId}-description`} className="mb-1 block text-xs font-semibold text-foreground">
            {isVietnamese ? "Ghi chú & Hướng dẫn sử dụng" : "Usage Notes"}
          </label>
          <input
            id={`${formId}-description`}
            name="description"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-border/40 bg-background px-3 py-2 text-xs text-foreground shadow-[inset_2px_2px_4px_var(--shadow-dark)] outline-none focus:border-primary/60"
          />
        </div>
      </form>
    </SculptedModal>
  );
}
