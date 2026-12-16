"use client";

import { useEffect, useMemo, useState } from "react";
import { Building2, Edit2, Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-can";
import { useUsers } from "@/hooks/users";
import { useLocale } from "@/providers/locale-provider";
import {
  normalizeOfficerRoleTitle,
  toDateInputValue,
} from "./site-helpers";
import {
  SiteOfficersEditor,
  buildValidOfficersPayload,
  createDefaultOfficer,
  validateOfficersAndDates,
  type OfficerFormState,
} from "./site-officers-editor";
import type {
  SiteItem,
  SiteStatus,
  UpdateSitePayload,
  UserResponseDto,
} from "@/types";

export interface EditSiteModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  site: SiteItem | null;
  onSubmit: (id: string, payload: UpdateSitePayload) => Promise<void>;
  loading?: boolean;
}

export function EditSiteModal({
  open,
  onOpenChange,
  site,
  onSubmit,
  loading = false,
}: EditSiteModalProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const canReadUsers = useCan()("USER_READ");

  // Fetch users for the dropdown (only when modal is open and user has USER_READ)
  const { data: usersData, isLoading: usersLoading } = useUsers(
    { limit: 100 },
    { enabled: open && canReadUsers },
  );
  const allUsers: UserResponseDto[] = useMemo(() => usersData?.data ?? [], [usersData]);

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<SiteStatus>("ACTIVE");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Officers list state
  const [officers, setOfficers] = useState<OfficerFormState[]>([]);

  useEffect(() => {
    if (site) {
      setName(site.name);
      setCode(site.code);
      setStatus(site.status);
      setAddress(site.address || "");
      setDescription(site.description || "");
      setStartDate(toDateInputValue(site.startDate));
      setEndDate(toDateInputValue(site.endDate));
      setError(null);

      if (site.contactOfficers && site.contactOfficers.length > 0) {
        setOfficers(
          site.contactOfficers.map((o, idx) => ({
            id: `edit-officer-${idx}-${Date.now()}`,
            userId: o.userId || undefined,
            name: o.name || "",
            roleTitle: normalizeOfficerRoleTitle(o.roleTitle, isVietnamese),
            isManualName: !o.userId,
            phones: o.phones && o.phones.length > 0 ? o.phones : [""],
          })),
        );
      } else if (site.contactPerson) {
        const splitPhones = site.contactPhone
          ? site.contactPhone.split(",").map((p) => p.trim())
          : [""];
        setOfficers([
          {
            id: "officer-legacy-1",
            name: site.contactPerson,
            roleTitle: normalizeOfficerRoleTitle(undefined, isVietnamese),
            isManualName: true,
            phones: splitPhones,
          },
        ]);
      } else {
        setOfficers([createDefaultOfficer(0, isVietnamese)]);
      }
    }
  }, [site, isVietnamese]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site) return;
    setError(null);

    if (!name.trim()) {
      setError(
        isVietnamese ? "Vui lòng nhập tên công trường." : "Please enter site name.",
      );
      return;
    }

    const validationErr = validateOfficersAndDates({
      startDate,
      endDate,
      officers,
      isVietnamese,
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    const validOfficers = buildValidOfficersPayload(officers);
    const primaryOfficer = validOfficers[0];
    const primaryPhone =
      primaryOfficer?.phones && primaryOfficer.phones.length > 0
        ? primaryOfficer.phones.join(", ")
        : null;

    try {
      await onSubmit(site.id, {
        name: name.trim(),
        code: code.trim().toUpperCase() || undefined,
        status,
        address: address.trim() || null,
        description: description.trim() || null,
        startDate: startDate || null,
        endDate: endDate || null,
        contactPerson: primaryOfficer?.name || null,
        contactPhone: primaryPhone,
        contactOfficers: validOfficers,
      });

      onOpenChange(false);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : isVietnamese
            ? "Đã có lỗi xảy ra khi cập nhật công trường"
            : "Failed to update construction site";
      setError(msg);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t("sites.modals.editTitle")}
      description={t("sites.modals.editDesc")}
      icon={<Edit2 className="h-5 w-5 text-primary" />}
      size="lg"
      preventClose={loading}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={loading}
            className="w-full sm:w-auto"
          >
            {t("common.cancel")}
          </Button>

          <Button
            type="submit"
            form="edit-site-form"
            variant="primary"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 sm:w-auto"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Building2 className="h-4 w-4" />
            )}
            <span>{t("sites.form.saveButton")}</span>
          </Button>
        </div>
      }
    >
      <form id="edit-site-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs font-medium text-danger">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Site Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="edit-site-name"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {t("sites.form.name")} <span className="text-danger">*</span>
            </label>
            <input
              id="edit-site-name"
              name="siteName"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("sites.form.namePlaceholder")}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              disabled={loading}
              required
            />
          </div>

          {/* Site Code */}
          <div className="space-y-1.5">
            <label
              htmlFor="edit-site-code"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {t("sites.form.code")}
            </label>
            <input
              id="edit-site-code"
              name="siteCode"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={t("sites.form.codePlaceholder")}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 font-mono text-xs uppercase shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              disabled={loading}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Status */}
          <div className="space-y-1.5">
            <label
              htmlFor="edit-site-status"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {t("sites.form.status")}
            </label>
            <select
              id="edit-site-status"
              name="siteStatus"
              value={status}
              onChange={(e) => setStatus(e.target.value as SiteStatus)}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              disabled={loading}
            >
              <option value="ACTIVE">{t("sites.status.active")}</option>
              <option value="INACTIVE">{t("sites.status.inactive")}</option>
              <option value="COMPLETED">{t("sites.status.completed")}</option>
              <option value="ARCHIVED">{t("sites.status.archived")}</option>
            </select>
          </div>

          {/* Address */}
          <div className="space-y-1.5">
            <label
              htmlFor="edit-site-address"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {t("sites.form.address")}
            </label>
            <input
              id="edit-site-address"
              name="siteAddress"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={t("sites.form.addressPlaceholder")}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              disabled={loading}
            />
          </div>
        </div>

        {/* Project Start & End Date */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="edit-site-start-date"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {isVietnamese ? "Ngày khởi công" : "Start Date"}
            </label>
            <input
              id="edit-site-start-date"
              name="startDate"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 font-mono text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              disabled={loading}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="edit-site-end-date"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {isVietnamese ? "Ngày dự kiến hoàn thành" : "End Date"}
            </label>
            <input
              id="edit-site-end-date"
              name="endDate"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 font-mono text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              disabled={loading}
            />
          </div>
        </div>

        <SiteOfficersEditor
          officers={officers}
          onChange={setOfficers}
          users={allUsers}
          usersLoading={usersLoading}
          disabled={loading}
        />

        {/* Description */}
        <div className="space-y-1.5">
          <label
            htmlFor="edit-site-description"
            className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            {t("sites.form.description")}
          </label>
          <textarea
            id="edit-site-description"
            name="siteDescription"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("sites.form.descPlaceholder")}
            rows={2}
            className="w-full resize-none rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            disabled={loading}
          />
        </div>
      </form>
    </Modal>
  );
}
