"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Search,
  ExternalLink,
  ShieldCheck,
  Phone,
  MapPin,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { PhoneReveal } from "@/components/ui/phone-reveal";
import { SiteStatusBadge } from "@/components/features/sites/site-status-badge";
import { useLocale } from "@/providers/locale-provider";
import { useAssignUserSites } from "@/hooks/users";
import { getSiteRoleDetails } from "../user-detail-utils";
import type { UserResponseDto, SiteItem } from "@/types";

export interface UserSitesTabProps {
  user: UserResponseDto;
  userSites: SiteItem[];
  allSites: SiteItem[];
  explicitSiteIdSet?: Set<string>;
  contactOfficerSiteIdSet?: Set<string>;
  onOpenAssignSites?: () => void;
}

export function UserSitesTab({
  user,
  userSites,
  explicitSiteIdSet,
  contactOfficerSiteIdSet,
  onOpenAssignSites,
}: UserSitesTabProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const [search, setSearch] = useState("");
  const [pendingUnassignSite, setPendingUnassignSite] = useState<{ id: string; name: string } | null>(
    null,
  );
  const assignSitesMutation = useAssignUserSites();

  const filteredSites = useMemo(() => {
    if (!search.trim()) return userSites;
    const term = search.toLowerCase();
    return userSites.filter(
      (s) =>
        s.name.toLowerCase().includes(term) ||
        s.code.toLowerCase().includes(term) ||
        (s.address && s.address.toLowerCase().includes(term)),
    );
  }, [userSites, search]);

  const handleConfirmRemoveSite = async () => {
    if (!pendingUnassignSite) return;
    const newSiteIds = (user.siteIds || []).filter((id) => id !== pendingUnassignSite.id);
    try {
      await assignSitesMutation.mutateAsync({
        id: user.id,
        siteIds: newSiteIds,
      });
      setPendingUnassignSite(null);
    } catch {
      // Handled by toast
    }
  };

  return (
    <div className="space-y-5">
      {/* Header with Search and Assign Button */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-2xl border border-white/80 dark:border-white/5 bg-background dark:bg-card shadow-[4px_4px_10px_var(--shadow-dark),-4px_-4px_10px_rgba(255,255,255,0.9)] dark:shadow-[4px_4px_10px_rgba(0,0,0,0.35),-2px_-2px_6px_rgba(255,255,255,0.02)]">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <input
            id="user-sites-search"
            name="siteSearch"
            type="text"
            aria-label={isVietnamese ? "Tìm công trường phụ trách" : "Search assigned sites"}
            placeholder={
              isVietnamese
                ? "Tìm công trường phụ trách theo tên, mã hoặc địa chỉ..."
                : "Search assigned sites by name, code, address..."
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-9 rounded-xl pl-9 pr-3 text-xs bg-background border border-border/50 text-foreground placeholder:text-muted-foreground shadow-[inset_1.5px_1.5px_3px_var(--shadow-dark),inset_-1.5px_-1.5px_3px_var(--shadow-light)] focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>

        {onOpenAssignSites && (
          <Button
            variant="primary"
            size="sm"
            onClick={onOpenAssignSites}
            className="gap-2 shadow-[2px_2px_5px_var(--shadow-dark)]"
          >
            <Plus size={15} />
            <span>{isVietnamese ? "Phân công công trường mới" : "Assign New Sites"}</span>
          </Button>
        )}
      </div>

      {/* Sites Grid */}
      {filteredSites.length === 0 ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border/60 p-8 text-center bg-background/50">
          <Building2 className="size-10 text-muted-foreground/60" />
          <div className="max-w-sm">
            <h4 className="text-sm font-bold text-foreground">
              {search.trim()
                ? isVietnamese
                  ? "Không tìm thấy công trường phù hợp"
                  : "No matching sites"
                : isVietnamese
                  ? "Chưa được phân công công trường nào"
                  : "No sites assigned yet"}
            </h4>
            <p className="text-xs text-muted-foreground mt-1">
              {search.trim()
                ? isVietnamese
                  ? "Hãy thử tìm kiếm với từ khóa khác."
                  : "Try searching with a different keyword."
                : isVietnamese
                  ? `Nhấn nút phân công để chỉ định các công trường mà ${user.fullName || user.email} có trách nhiệm giám sát an toàn.`
                  : "Click assign to designate sites supervised by this user."}
            </p>
          </div>
          {!search.trim() && onOpenAssignSites && (
            <Button variant="outline" size="sm" onClick={onOpenAssignSites} className="gap-1.5 mt-2">
              <Plus size={14} />
              <span>{isVietnamese ? "Phân công ngay" : "Assign Now"}</span>
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredSites.map((site) => {
            const { roleTitle, isSpecific, contactPhones } = getSiteRoleDetails(
              site,
              user,
              isVietnamese,
            );
            const isSiteActive = site.status === "ACTIVE";
            const isExplicitlyAssigned = explicitSiteIdSet
              ? explicitSiteIdSet.has(site.id)
              : (user.siteIds || []).includes(site.id);
            const isFromContactOfficers = contactOfficerSiteIdSet?.has(site.id) ?? false;

            return (
              <div
                key={site.id}
                className="relative rounded-2xl border border-white/80 dark:border-white/5 bg-background dark:bg-card p-5 shadow-[6px_6px_14px_var(--shadow-dark),-5px_-5px_14px_rgba(255,255,255,0.9)] dark:shadow-[6px_6px_14px_rgba(0,0,0,0.4),-2px_-2px_6px_rgba(255,255,255,0.02)] flex flex-col justify-between space-y-4 hover:border-primary/30 transition-colors"
              >
                <div>
                  {/* Top: Site Code & Status */}
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-lg border border-border/60 bg-muted/40 font-mono text-[11px] font-bold text-muted-foreground uppercase">
                        {site.code}
                      </span>
                      {!isExplicitlyAssigned && isFromContactOfficers && (
                        <span className="px-2 py-0.5 rounded-lg border border-accent/30 bg-accent/10 text-accent text-[10px] font-bold">
                          {isVietnamese ? "Gán qua Ban chỉ huy" : "Via Site Command"}
                        </span>
                      )}
                    </div>
                    <SiteStatusBadge status={site.status} />
                  </div>

                  {/* Site Name */}
                  <h4 className="text-base font-bold text-foreground leading-snug">
                    {site.name}
                  </h4>

                  {/* Site Address */}
                  {site.address && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-1">
                      <MapPin size={13} className="shrink-0 text-muted-foreground/80" />
                      <span className="truncate">{site.address}</span>
                    </p>
                  )}

                  {/* Role at this Site */}
                  <div className="mt-4 p-3 rounded-xl border border-primary/20 bg-primary/[0.04] shadow-[inset_1px_1px_2px_var(--shadow-dark)] space-y-1">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                      {isVietnamese ? "Chức vụ tại công trường này" : "Position at this site"}
                    </span>
                    <div className="flex items-center gap-2 flex-wrap">
                      <ShieldCheck size={16} className="text-primary shrink-0" />
                      <span className="text-xs font-bold text-foreground">
                        {roleTitle}
                      </span>
                      {isSpecific && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-primary/20 text-primary font-mono font-semibold">
                          {isVietnamese ? "Đầu mối thực địa" : "On-site Lead"}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Contact phone if available */}
                  {(contactPhones.length > 0 || site.contactPhone) && (
                    <div className="mt-2 text-xs text-muted-foreground flex items-center gap-2">
                      <Phone size={12} className="text-primary shrink-0" />
                      <span className="font-mono text-[11px]">Hotline:</span>
                      <PhoneReveal
                        key={site.id}
                        phoneNumber={contactPhones[0] || site.contactPhone}
                        isVietnamese={isVietnamese}
                        iconSize={12}
                        buttonClassName="size-6"
                        textClassName="font-mono text-[11px] font-semibold text-foreground"
                      />
                    </div>
                  )}
                </div>

                {/* Bottom Card Actions */}
                <div className="pt-3 border-t border-border/40 flex items-center justify-between gap-2">
                  <Link
                    href={`/sites/${site.id}`}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                  >
                    <span>{isVietnamese ? "Xem chi tiết công trường" : "View Site Profile"}</span>
                    <ExternalLink size={12} />
                  </Link>

                  {isExplicitlyAssigned && onOpenAssignSites ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setPendingUnassignSite({ id: site.id, name: site.name })}
                      disabled={assignSitesMutation.isPending}
                      className="text-xs h-7 px-2 text-danger hover:text-danger hover:bg-danger/10 gap-1"
                      title={isVietnamese ? "Rút quyền khỏi công trường này" : "Remove assignment"}
                    >
                      <Trash2 size={12} />
                      <span>{isVietnamese ? "Rút quyền" : "Unassign"}</span>
                    </Button>
                  ) : !isExplicitlyAssigned ? (
                    <span className="text-[10px] text-muted-foreground">
                      {isVietnamese ? "Chỉnh sửa tại trang công trường" : "Manage in site profile"}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingUnassignSite)}
        onClose={() => {
          if (!assignSitesMutation.isPending) setPendingUnassignSite(null);
        }}
        onConfirm={handleConfirmRemoveSite}
        loading={assignSitesMutation.isPending}
        variant="danger"
        title={isVietnamese ? "Xác nhận rút phân công công trường" : "Confirm Site Unassignment"}
        description={
          pendingUnassignSite
            ? isVietnamese
              ? `Bạn có chắc chắn muốn rút quyền phụ trách công trường "${pendingUnassignSite.name}" của tài khoản này?`
              : `Remove "${pendingUnassignSite.name}" from this user's assigned sites?`
            : undefined
        }
        confirmText={t("common.confirm")}
        cancelText={t("common.cancel")}
      />
    </div>
  );
}
