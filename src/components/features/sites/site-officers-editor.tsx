"use client";

import { useMemo } from "react";
import { Phone, Plus, ShieldCheck, Trash2, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/providers/locale-provider";
import {
  groupUsersBySafetyRole,
  normalizeOfficerRoleTitle,
  suggestSiteRoleTitle,
} from "./site-helpers";
import type { SiteContactOfficer, UserResponseDto } from "@/types";

export interface OfficerFormState {
  id: string;
  userId?: string;
  name: string;
  roleTitle: string;
  isManualName: boolean;
  phones: string[];
}

export function createDefaultOfficer(
  index: number,
  isVietnamese: boolean,
): OfficerFormState {
  const roleTitle =
    index === 0
      ? isVietnamese
        ? "Trưởng ban an toàn"
        : "Lead Safety Officer"
      : index === 1
        ? isVietnamese
          ? "Phó ban an toàn"
          : "Deputy Safety Officer"
        : index === 2
          ? isVietnamese
            ? "Cán bộ giám sát an toàn"
            : "Safety Supervision Officer"
          : isVietnamese
            ? "Cán bộ an toàn"
            : "Safety Officer";

  return {
    id: `officer-${index + 1}-${Date.now()}`,
    name: "",
    roleTitle,
    isManualName: false,
    phones: [""],
  };
}

export function validateOfficersAndDates(params: {
  startDate?: string;
  endDate?: string;
  officers: OfficerFormState[];
  isVietnamese: boolean;
}): string | null {
  const { startDate, endDate, officers, isVietnamese } = params;

  if (startDate && endDate && endDate < startDate) {
    return isVietnamese
      ? "Ngày dự kiến hoàn thành phải lớn hơn hoặc bằng ngày khởi công."
      : "End date must be on or after start date.";
  }

  for (let i = 0; i < officers.length; i += 1) {
    const off = officers[i];
    const trimmedName = off.name.trim();
    const filledPhones = off.phones.map((p) => p.trim()).filter(Boolean);

    if (filledPhones.length > 0 && trimmedName.length < 2) {
      return isVietnamese
        ? `Cán bộ #${i + 1}: Vui lòng nhập hoặc chọn họ tên cán bộ (tối thiểu 2 ký tự).`
        : `Officer #${i + 1}: Please enter or select an officer name (at least 2 characters).`;
    }
    if (trimmedName && trimmedName.length < 2) {
      return isVietnamese
        ? `Cán bộ #${i + 1}: Họ tên phải có ít nhất 2 ký tự.`
        : `Officer #${i + 1}: Officer name must be at least 2 characters.`;
    }
    const invalidPhone = filledPhones.find((p) => p.replace(/[^0-9+]/g, "").length < 5);
    if (invalidPhone) {
      return isVietnamese
        ? `Cán bộ #${i + 1}: Số điện thoại "${invalidPhone}" không hợp lệ (tối thiểu 5 chữ số).`
        : `Officer #${i + 1}: Phone number "${invalidPhone}" is invalid (minimum 5 digits).`;
    }
  }

  return null;
}

export function buildValidOfficersPayload(
  officers: OfficerFormState[],
): SiteContactOfficer[] {
  return officers
    .filter((o) => o.name.trim())
    .map((o) => ({
      userId: o.userId || undefined,
      name: o.name.trim(),
      roleTitle: o.roleTitle.trim(),
      phones: o.phones.map((p) => p.trim()).filter(Boolean),
    }));
}

function formatUserRoleLabel(roleName: string | undefined, isVietnamese: boolean): string {
  const upper = (roleName || "").toUpperCase();
  if (upper === "ADMIN" || upper === "SUPER_ADMIN") {
    return isVietnamese ? "Quản trị viên" : "Administrator";
  }
  if (upper === "SAFETY_MANAGER" || upper === "MANAGER") {
    return isVietnamese ? "Quản lý an toàn" : "Safety Manager";
  }
  if (upper === "SAFETY_OFFICER") {
    return isVietnamese ? "Cán bộ an toàn" : "Safety Officer";
  }
  return isVietnamese ? "Nhân sự" : "Personnel";
}

export interface SiteOfficersEditorProps {
  officers: OfficerFormState[];
  onChange: (next: OfficerFormState[]) => void;
  users: UserResponseDto[];
  usersLoading?: boolean;
  disabled?: boolean;
}

export function SiteOfficersEditor({
  officers,
  onChange,
  users,
  usersLoading = false,
  disabled = false,
}: SiteOfficersEditorProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";

  const {
    managers: safetyManagers,
    officers: safetyOfficers,
    others: otherUsers,
  } = useMemo(() => groupUsersBySafetyRole(users), [users]);

  const roleOptions = useMemo(
    () => [
      { value: "Trưởng ban an toàn", label: t("sites.form.roles.lead") },
      { value: "Phó ban an toàn", label: t("sites.form.roles.deputy") },
      { value: "Cán bộ giám sát an toàn", label: t("sites.form.roles.officer") },
      { value: "Chỉ huy trưởng công trường", label: t("sites.form.roles.commander") },
      { value: "Cán bộ an toàn", label: t("sites.form.roles.custom") },
    ],
    [t],
  );

  const knownRoleValues = useMemo(
    () => new Set(roleOptions.map((r) => r.value)),
    [roleOptions],
  );

  const handleAddOfficer = () => {
    onChange([...officers, createDefaultOfficer(officers.length, isVietnamese)]);
  };

  const handleRemoveOfficer = (id: string) => {
    onChange(officers.filter((o) => o.id !== id));
  };

  const handleUserSelect = (officerId: string, value: string) => {
    onChange(
      officers.map((off) => {
        if (off.id !== officerId) return off;

        if (value === "MANUAL") {
          return {
            ...off,
            userId: undefined,
            isManualName: true,
          };
        }

        if (!value) {
          return {
            ...off,
            userId: undefined,
            name: "",
            isManualName: false,
          };
        }

        const matchedUser = users.find((u) => u.id === value);
        if (!matchedUser) return off;

        const existingPhones = off.phones.filter((p) => p.trim() !== "");
        const updatedPhones =
          matchedUser.phoneNumber && existingPhones.length === 0
            ? [matchedUser.phoneNumber]
            : off.phones.length > 0
              ? off.phones
              : [""];

        const suggestedTitle = suggestSiteRoleTitle(
          matchedUser.role?.name,
          isVietnamese,
        );
        const normalizedCurrent = normalizeOfficerRoleTitle(
          off.roleTitle,
          isVietnamese,
        );
        const isFirstDefault =
          officers[0]?.id === officerId &&
          (normalizedCurrent === "Trưởng ban an toàn" ||
            normalizedCurrent === "Lead Safety Officer");

        return {
          ...off,
          userId: matchedUser.id,
          name: matchedUser.fullName || matchedUser.email || "",
          roleTitle: isFirstDefault ? normalizedCurrent : suggestedTitle || normalizedCurrent,
          isManualName: false,
          phones: updatedPhones,
        };
      }),
    );
  };

  const handleOfficerChange = (
    officerId: string,
    field: "name" | "roleTitle",
    value: string,
  ) => {
    onChange(
      officers.map((off) => (off.id === officerId ? { ...off, [field]: value } : off)),
    );
  };

  const handleAddPhone = (officerId: string) => {
    onChange(
      officers.map((off) =>
        off.id === officerId ? { ...off, phones: [...off.phones, ""] } : off,
      ),
    );
  };

  const handlePhoneChange = (
    officerId: string,
    phoneIdx: number,
    value: string,
  ) => {
    onChange(
      officers.map((off) => {
        if (off.id !== officerId) return off;
        const newPhones = [...off.phones];
        newPhones[phoneIdx] = value;
        return { ...off, phones: newPhones };
      }),
    );
  };

  const handleRemovePhone = (officerId: string, phoneIdx: number) => {
    onChange(
      officers.map((off) => {
        if (off.id !== officerId) return off;
        const newPhones = off.phones.filter((_, idx) => idx !== phoneIdx);
        return { ...off, phones: newPhones.length > 0 ? newPhones : [""] };
      }),
    );
  };

  return (
    <div className="space-y-3 rounded-2xl border border-border/40 bg-surface-elevated/30 p-3 sm:p-4 dark:border-black/50 dark:bg-card/40">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ShieldCheck className="h-3.5 w-3.5" />
          </span>
          <div>
            <h4 className="text-xs font-bold text-foreground">
              {t("sites.form.officersTitle")}
            </h4>
            <p className="hidden text-[11px] text-muted-foreground sm:block">
              {t("sites.form.officersDesc")}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleAddOfficer}
          disabled={disabled}
          className="flex h-7 items-center gap-1 rounded-xl border-primary/30 px-2.5 text-[11px] text-primary hover:bg-primary/10"
        >
          <Plus className="h-3 w-3" />
          <span>{t("sites.form.addOfficer")}</span>
        </Button>
      </div>

      <div className="space-y-3">
        {officers.map((officer, oIdx) => {
          const normalizedRole = normalizeOfficerRoleTitle(
            officer.roleTitle,
            isVietnamese,
          );
          const roleSelectId = `officer-role-${officer.id}`;
          const nameFieldId = `officer-name-${officer.id}`;

          return (
            <div
              key={officer.id}
              className="space-y-3 rounded-xl border border-border/40 bg-background/60 p-3 shadow-nm-inset dark:border-black/50 dark:bg-card/70"
            >
              <div className="flex items-center justify-between gap-2 border-b border-border/20 pb-2">
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <User className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="shrink-0 text-[11px] font-bold text-foreground">
                    #{oIdx + 1}:
                  </span>

                  <select
                    id={roleSelectId}
                    name={`officerRole-${oIdx}`}
                    aria-label={`${t("sites.form.officersTitle")} #${oIdx + 1}`}
                    value={normalizedRole}
                    onChange={(e) =>
                      handleOfficerChange(officer.id, "roleTitle", e.target.value)
                    }
                    disabled={disabled}
                    className="min-w-0 max-w-full rounded-lg border border-border/40 bg-surface px-2 py-1 text-xs font-semibold text-primary focus:border-primary focus:outline-none"
                  >
                    {roleOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    {normalizedRole && !knownRoleValues.has(normalizedRole) && (
                      <option value={normalizedRole}>{normalizedRole}</option>
                    )}
                  </select>
                </div>

                {officers.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveOfficer(officer.id)}
                    disabled={disabled}
                    className="rounded-lg p-1 text-muted-foreground transition hover:text-danger"
                    title={t("sites.form.removeOfficer")}
                    aria-label={t("sites.form.removeOfficer")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor={nameFieldId}
                    className="text-[11px] font-semibold text-muted-foreground"
                  >
                    {t("sites.form.officerName")}
                  </label>

                  {!officer.isManualName ? (
                    <div className="space-y-1">
                      <select
                        id={nameFieldId}
                        name={`officerUser-${oIdx}`}
                        value={officer.userId || ""}
                        onChange={(e) => handleUserSelect(officer.id, e.target.value)}
                        disabled={disabled}
                        className="w-full rounded-xl border border-border/50 bg-surface px-3 py-2 text-xs shadow-nm-inset focus:border-primary focus:outline-none"
                      >
                        <option value="">
                          {usersLoading
                            ? isVietnamese
                              ? "Đang tải danh sách nhân sự..."
                              : "Loading users..."
                            : t("sites.form.selectUser")}
                        </option>
                        {safetyManagers.length > 0 && (
                          <optgroup
                            label={
                              isVietnamese
                                ? "Quản lý an toàn công trường"
                                : "Site Safety Managers"
                            }
                          >
                            {safetyManagers.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.fullName || u.email} ({formatUserRoleLabel(u.role?.name, isVietnamese)})
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {safetyOfficers.length > 0 && (
                          <optgroup
                            label={
                              isVietnamese
                                ? "Cán bộ trực ban an toàn"
                                : "Field Safety Officers"
                            }
                          >
                            {safetyOfficers.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.fullName || u.email} ({formatUserRoleLabel(u.role?.name, isVietnamese)})
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {otherUsers.length > 0 && (
                          <optgroup
                            label={
                              isVietnamese
                                ? "Nhân sự khác trong hệ thống"
                                : "Other System Personnel"
                            }
                          >
                            {otherUsers.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.fullName || u.email} ({formatUserRoleLabel(u.role?.name, isVietnamese)})
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <option value="MANUAL">{t("sites.form.manualInput")}</option>
                      </select>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <input
                        id={nameFieldId}
                        name={`officerName-${oIdx}`}
                        type="text"
                        value={officer.name}
                        onChange={(e) =>
                          handleOfficerChange(officer.id, "name", e.target.value)
                        }
                        placeholder={t("sites.form.officerNamePlaceholder")}
                        disabled={disabled}
                        className="flex-1 rounded-xl border border-border/50 bg-surface px-3 py-2 text-xs shadow-nm-inset focus:border-primary focus:outline-none"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={disabled}
                        onClick={() =>
                          onChange(
                            officers.map((o) =>
                              o.id === officer.id
                                ? { ...o, isManualName: false, userId: "" }
                                : o,
                            ),
                          )
                        }
                        className="h-8 px-2 text-[11px] text-muted-foreground"
                        title={
                          isVietnamese
                            ? "Chọn lại từ danh sách nhân sự"
                            : "Select from personnel list"
                        }
                      >
                        {isVietnamese ? "Nhân sự" : "Personnel"}
                      </Button>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
                      <Phone className="h-3 w-3" />
                      <span>{t("sites.form.phones")}</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => handleAddPhone(officer.id)}
                      disabled={disabled}
                      className="flex items-center gap-0.5 text-[10px] font-semibold text-primary hover:underline"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{t("sites.form.addPhone")}</span>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {officer.phones.map((phone, pIdx) => (
                      <div key={pIdx} className="flex items-center gap-1.5">
                        <input
                          id={`officer-phone-${officer.id}-${pIdx}`}
                          name={`officerPhone-${oIdx}-${pIdx}`}
                          type="tel"
                          value={phone}
                          onChange={(e) =>
                            handlePhoneChange(officer.id, pIdx, e.target.value)
                          }
                          placeholder={t("sites.form.phonePlaceholder")}
                          aria-label={`${t("sites.form.phones")} #${pIdx + 1}`}
                          disabled={disabled}
                          className="flex-1 rounded-xl border border-border/50 bg-surface px-3 py-1.5 font-mono text-xs shadow-nm-inset focus:border-primary focus:outline-none"
                        />
                        {officer.phones.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemovePhone(officer.id, pIdx)}
                            disabled={disabled}
                            className="rounded-lg p-1 text-muted-foreground transition hover:text-danger"
                            title={
                              isVietnamese ? "Xóa số này" : "Remove phone number"
                            }
                            aria-label={
                              isVietnamese ? "Xóa số này" : "Remove phone number"
                            }
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
