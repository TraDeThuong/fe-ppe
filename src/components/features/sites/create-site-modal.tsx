"use client";

import { useEffect, useMemo, useState } from "react";
import { Building2, Loader2, Plus, RefreshCw } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-can";
import { useSitesCatalog } from "@/hooks/sites";
import { useUsers } from "@/hooks/users";
import {
  generateUniqueEntityCode,
  isCodeTaken,
  sanitizeManualCode,
} from "@/lib/code-generator";
import { useLocale } from "@/providers/locale-provider";
import {
  SiteOfficersEditor,
  buildValidOfficersPayload,
  createDefaultOfficer,
  validateOfficersAndDates,
  type OfficerFormState,
} from "./site-officers-editor";
import type { CreateSitePayload, UserResponseDto } from "@/types";

export interface CreateSiteModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: CreateSitePayload) => Promise<void>;
  loading?: boolean;
}

export function CreateSiteModal({
  open,
  onOpenChange,
  onSubmit,
  loading = false,
}: CreateSiteModalProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const can = useCan();
  const canReadSites = can("PPE_SITE_READ");
  const canReadUsers = can("USER_READ");

  // Fetch existing sites catalog to guarantee unique site code
  const { data: sitesCatalog } = useSitesCatalog({
    enabled: open && canReadSites,
  });
  const existingSiteCodes = useMemo(
    () => (sitesCatalog ?? []).map((s) => s.code),
    [sitesCatalog],
  );

  // Fetch users for the dropdown (only when modal is open and user has USER_READ)
  const { data: usersData, isLoading: usersLoading } = useUsers(
    { limit: 100 },
    { enabled: open && canReadUsers },
  );
  const allUsers: UserResponseDto[] = useMemo(() => usersData?.data ?? [], [usersData]);

  // Form states
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [isCodeManual, setIsCodeManual] = useState(false);
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCode((prev) => {
      if (prev.trim() && !isCodeTaken(prev, existingSiteCodes)) return prev;
      return generateUniqueEntityCode({
        prefix: "SITE",
        nameHint: name,
        existingCodes: existingSiteCodes,
      });
    });
  }, [open, existingSiteCodes]);

  const handleRandomizeCode = () => {
    const nextCode = generateUniqueEntityCode({
      prefix: "SITE",
      nameHint: name,
      existingCodes: [...existingSiteCodes, code],
    });
    setCode(nextCode);
    setIsCodeManual(false);
    setError(null);
  };

  const handleNameChange = (nextName: string) => {
    setName(nextName);
    if (!isCodeManual) {
      setCode(
        generateUniqueEntityCode({
          prefix: "SITE",
          nameHint: nextName,
          existingCodes: existingSiteCodes,
        }),
      );
    }
  };

  const isDuplicateCode = useMemo(
    () => Boolean(code.trim()) && isCodeTaken(code, existingSiteCodes),
    [code, existingSiteCodes],
  );

  // Officers list state (at least 1 officer by default)
  const [officers, setOfficers] = useState<OfficerFormState[]>(() => [
    createDefaultOfficer(0, isVietnamese),
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError(
        isVietnamese ? "Vui lòng nhập tên công trường." : "Please enter site name.",
      );
      return;
    }

    const sanitizedManual = sanitizeManualCode(code, "standard");
    const formattedCode =
      sanitizedManual.length >= 2
        ? sanitizedManual
        : generateUniqueEntityCode({
            prefix: "SITE",
            nameHint: name,
            existingCodes: existingSiteCodes,
          });

    if (isCodeTaken(formattedCode, existingSiteCodes)) {
      setError(
        isVietnamese
          ? `Mã công trường "${formattedCode}" đã tồn tại. Vui lòng nhập mã khác hoặc tạo mã mới.`
          : `Site code "${formattedCode}" already exists. Please enter another code or randomize.`,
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
        : undefined;

    try {
      await onSubmit({
        name: name.trim(),
        code: formattedCode,
        address: address.trim() || undefined,
        description: description.trim() || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        contactPerson: primaryOfficer?.name || undefined,
        contactPhone: primaryPhone,
        contactOfficers: validOfficers,
      });

      setName("");
      setCode("");
      setIsCodeManual(false);
      setAddress("");
      setDescription("");
      setStartDate("");
      setEndDate("");
      setOfficers([createDefaultOfficer(0, isVietnamese)]);
      onOpenChange(false);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : isVietnamese
            ? "Đã có lỗi xảy ra khi tạo công trường"
            : "Failed to create construction site";
      setError(msg);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t("sites.modals.createTitle")}
      description={t("sites.modals.createDesc")}
      icon={<Building2 className="h-5 w-5 text-primary" />}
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
            form="create-site-form"
            variant="primary"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 sm:w-auto"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>{t("sites.form.createButton")}</span>
          </Button>
        </div>
      }
    >
      <form id="create-site-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs font-medium text-danger">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Site Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="create-site-name"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {t("sites.form.name")} <span className="text-danger">*</span>
            </label>
            <input
              id="create-site-name"
              name="siteName"
              type="text"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder={t("sites.form.namePlaceholder")}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              disabled={loading}
              required
            />
          </div>

          {/* Site Code */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="create-site-code"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                {t("sites.form.code")}
              </label>
              <button
                type="button"
                onClick={handleRandomizeCode}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary transition hover:bg-primary/20 disabled:opacity-50"
                title={
                  isVietnamese
                    ? "Tự động tạo mã ngẫu nhiên không trùng"
                    : "Generate a unique random site code"
                }
              >
                <RefreshCw className="h-3 w-3" />
                <span>{isVietnamese ? "Tạo mã" : "Randomize"}</span>
              </button>
            </div>
            <input
              id="create-site-code"
              name="siteCode"
              type="text"
              value={code}
              onChange={(e) => {
                const nextVal = e.target.value;
                setCode(nextVal);
                setIsCodeManual(Boolean(nextVal.trim()));
                if (error) setError(null);
              }}
              placeholder={
                isVietnamese
                  ? "Tự động sinh nếu bỏ trống (VD: SITE-9F4X)"
                  : "Auto-generated if left blank (e.g., SITE-9F4X)"
              }
              className={`w-full rounded-xl border bg-background/50 px-3.5 py-2.5 font-mono text-xs uppercase shadow-nm-inset focus:outline-none focus:ring-1 ${
                isDuplicateCode
                  ? "border-danger text-danger focus:border-danger focus:ring-danger"
                  : "border-border/50 focus:border-primary focus:ring-primary"
              }`}
              disabled={loading}
            />
            {isDuplicateCode && (
              <p className="text-[11px] font-medium text-danger">
                {isVietnamese
                  ? "Mã này đã tồn tại trong danh sách công trường. Bấm nút Tạo mã để đổi mã mới."
                  : "This code already exists. Click Randomize to generate a unique code."}
              </p>
            )}
          </div>
        </div>

        {/* Address */}
        <div className="space-y-1.5">
          <label
            htmlFor="create-site-address"
            className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            {t("sites.form.address")}
          </label>
          <input
            id="create-site-address"
            name="siteAddress"
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={t("sites.form.addressPlaceholder")}
            className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            disabled={loading}
          />
        </div>

        {/* Project Start & End Date */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="create-site-start-date"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {isVietnamese ? "Ngày khởi công" : "Start Date"}
            </label>
            <input
              id="create-site-start-date"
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
              htmlFor="create-site-end-date"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {isVietnamese ? "Ngày dự kiến hoàn thành" : "End Date"}
            </label>
            <input
              id="create-site-end-date"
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
            htmlFor="create-site-description"
            className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            {t("sites.form.description")}
          </label>
          <textarea
            id="create-site-description"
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
