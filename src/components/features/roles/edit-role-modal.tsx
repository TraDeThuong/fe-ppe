"use client";

import { useEffect, useState } from "react";
import { Edit2, Loader2, Lock, Shield } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/providers/locale-provider";
import type { RoleDto, UpdateRolePayload } from "@/types";

export interface EditRoleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: RoleDto | null;
  onSubmit: (id: string, payload: UpdateRolePayload) => Promise<void>;
  loading?: boolean;
}

export function EditRoleModal({
  open,
  onOpenChange,
  role,
  onSubmit,
  loading = false,
}: EditRoleModalProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && role) {
      setName(role.name);
      setDescription(role.description || "");
      setError(null);
    } else if (!open) {
      setName("");
      setDescription("");
      setError(null);
    }
  }, [open, role]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!role) return;
    setError(null);

    const formattedName = name.trim().toUpperCase().replace(/\s+/g, "_");
    if (!formattedName) {
      setError(t("roles.modals.nameRequired"));
      return;
    }

    if (!role.isSystem) {
      if (formattedName.length < 2 || formattedName.length > 50) {
        setError(
          isVietnamese
            ? "Tên vai trò phải có độ dài từ 2 đến 50 ký tự."
            : "Role name must be between 2 and 50 characters.",
        );
        return;
      }
      if (!/^[A-Z0-9_]+$/.test(formattedName)) {
        setError(t("roles.modals.nameInvalid"));
        return;
      }
    }

    const trimmedDesc = description.trim();
    if (trimmedDesc.length > 255) {
      setError(
        isVietnamese
          ? "Mô tả vai trò không được vượt quá 255 ký tự."
          : "Role description must not exceed 255 characters.",
      );
      return;
    }

    try {
      await onSubmit(role.id, {
        name: role.isSystem ? undefined : formattedName,
        description: trimmedDesc || undefined,
      });
      onOpenChange(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t("roles.modals.updateError");
      setError(msg);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next && loading) return;
        onOpenChange(next);
      }}
      preventClose={loading}
      title={t("roles.modals.editTitle")}
      description={t("roles.modals.editDesc")}
      icon={<Edit2 className="h-5 w-5 text-primary" />}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="edit-role-name" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("roles.modals.nameLabel")} <span className="text-danger">*</span>
            </label>
            {role?.isSystem && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                <Lock className="h-3 w-3" />
                {t("roles.modals.systemRoleLocked")}
              </span>
            )}
          </div>
          <input
            id="edit-role-name"
            name="name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={loading || role?.isSystem}
            placeholder={t("roles.modals.namePlaceholder")}
            aria-label={t("roles.modals.nameLabel")}
            maxLength={50}
            className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 font-mono text-xs uppercase tracking-wide shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-60 dark:border-black/50"
            required
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="edit-role-description" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t("roles.modals.descLabel")}
          </label>
          <textarea
            id="edit-role-description"
            name="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("roles.modals.descPlaceholder")}
            aria-label={t("roles.modals.descLabel")}
            maxLength={255}
            rows={3}
            className="w-full resize-none rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary dark:border-black/50"
            disabled={loading}
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-4">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            {t("common.cancel")}
          </Button>

          <Button
            type="submit"
            variant="primary"
            disabled={loading}
            className="flex items-center gap-2"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Shield className="h-4 w-4" />
            )}
            <span>{t("roles.modals.saveAction")}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}
