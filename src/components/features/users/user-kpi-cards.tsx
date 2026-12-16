"use client";

import { useMemo } from "react";
import { Users, UserCheck, ShieldCheck, UserX } from "lucide-react";
import {
  StatsCard,
  BentoConsoleStats,
  type StatsCardVariant,
} from "@ui/stats-cards";
import { useLocale } from "@/providers/locale-provider";
import type { UserResponseDto } from "@/types";

export interface UserKpiStatsData {
  total: number;
  active: number;
  twoFactor: number;
  locked: number;
}

export type UserKpiStats = UserKpiStatsData;

export interface UserKpiCardsProps {
  /** Danh sách người dùng để tự động tính toán số liệu (nếu không truyền stats cụ thể) */
  users?: UserResponseDto[];
  /** Tổng số lượng người dùng từ backend pagination meta */
  totalCount?: number;
  /** Hoặc truyền trực tiếp đối tượng stats đã tính toán */
  stats?: UserKpiStatsData;
  /** Biến thể thiết kế: classic | soft-extruded | deep-elevation | bento-console (mặc định: bento-console) */
  variant?: StatsCardVariant;
  /** Trạng thái đang tải dữ liệu */
  loading?: boolean;
  className?: string;
  /** Callback lọc người dùng khi click thẻ KPI */
  onSelectFilter?: (type: "all" | "active" | "twoFactor" | "locked") => void;
  activeFilter?: string;
  /** Hiển thị phụ đề theo phạm vi công trường được gán (non-admin) */
  isScoped?: boolean;
}

export function UserKpiCards({
  users = [],
  totalCount,
  stats: externalStats,
  variant = "bento-console",
  loading = false,
  className = "",
  onSelectFilter,
  activeFilter,
  isScoped = false,
}: UserKpiCardsProps) {
  const { t } = useLocale();

  const computedStats = useMemo<UserKpiStatsData>(() => {
    if (externalStats) return externalStats;

    const now = new Date();
    let active = 0;
    let twoFactor = 0;
    let locked = 0;

    for (const u of users) {
      if (u.twoFactorEnabled) {
        twoFactor++;
      }

      const isLockedOut = u.lockedUntil ? new Date(u.lockedUntil) > now : false;
      const isDeactivated = !u.isActive || !!u.deletedAt;

      if (isLockedOut || isDeactivated) {
        locked++;
      } else {
        active++;
      }
    }

    return {
      total: totalCount ?? users.length,
      active,
      twoFactor,
      locked,
    };
  }, [users, totalCount, externalStats]);

  const twoFactorRate = useMemo(() => {
    if (!computedStats.total || computedStats.total <= 0) return 0;
    return Math.min(100, Math.round((computedStats.twoFactor / computedStats.total) * 100));
  }, [computedStats.total, computedStats.twoFactor]);

  const activeRate = useMemo(() => {
    if (!computedStats.total || computedStats.total <= 0) return 0;
    return Math.min(100, Math.round((computedStats.active / computedStats.total) * 100));
  }, [computedStats.total, computedStats.active]);

  // Nếu chọn Dòng 4: Bố cục Bento Console Bất Đối Xứng (Kiến trúc đặc biệt — Không đại trà)
  if (variant === "bento-console") {
    return (
      <section
        aria-label={t("users.stats.bentoAria")}
        className={className}
      >
        <BentoConsoleStats
          activeFilter={activeFilter}
          scale={{
            title: t("users.stats.scaleTitle"),
            badgeText: t("users.stats.pulseBadge"),
            totalValue: computedStats.total,
            totalLabel: t("users.stats.total"),
            totalSub: isScoped ? t("users.stats.totalSubScoped") : t("users.stats.totalSub"),
            onTotalClick: onSelectFilter ? () => onSelectFilter("all") : undefined,
            activeValue: computedStats.active,
            activeLabel: t("users.stats.active"),
            activeSub: t("users.stats.activeSub"),
            activeRate,
            onActiveClick: onSelectFilter ? () => onSelectFilter("active") : undefined,
            availabilityLabel: t("users.stats.availabilityLabel"),
            availabilityText: t("users.stats.availabilityReady", { rate: activeRate }),
          }}
          security={{
            title: t("users.stats.twoFactorTitle"),
            badgeText: t("users.stats.twoFactorBadge"),
            percent: twoFactorRate,
            currentValue: computedStats.twoFactor,
            totalValue: computedStats.total,
            totalStaffLabel: t("users.stats.twoFactorTotalStaff", { total: computedStats.total }),
            description: t("users.stats.twoFactorDesc"),
            statusLabel: t("users.stats.twoFactorCoverageLabel"),
            statusText:
              twoFactorRate >= 60
                ? t("users.stats.twoFactorCoverageGood")
                : t("users.stats.twoFactorCoverageLow"),
            onClick: onSelectFilter ? () => onSelectFilter("twoFactor") : undefined,
          }}
          sentinel={{
            title: t("users.stats.sentinelTitle"),
            count: computedStats.locked,
            label:
              computedStats.locked > 0
                ? t("users.stats.sentinelLockedLabel")
                : t("users.stats.sentinelIdleLabel"),
            description:
              computedStats.locked > 0
                ? t("users.stats.sentinelLockedDesc")
                : t("users.stats.sentinelIdleDesc"),
            statusText:
              computedStats.locked > 0
                ? t("users.stats.sentinelStatusAction")
                : t("users.stats.sentinelStatusClear"),
            isWarning: computedStats.locked > 0,
            onClick: onSelectFilter ? () => onSelectFilter("locked") : undefined,
          }}
          loading={loading}
        />
      </section>
    );
  }

  // Dòng 1 (classic), Dòng 2 (soft-extruded), Dòng 3 (deep-elevation)
  return (
    <section
      aria-label={t("users.stats.gridAria")}
      className={`grid grid-cols-2 gap-2.5 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4 ${className}`}
    >
      {/* 1. Tổng người dùng */}
      <StatsCard
        variant={variant}
        title={t("users.stats.total")}
        value={computedStats.total}
        icon={Users}
        tone="primary"
        description={isScoped ? t("users.stats.totalSubScoped") : t("users.stats.cardTotalDesc")}
        loading={loading}
        hover
        depth="medium"
        border="subtle"
        className={activeFilter === "all" ? "ring-2 ring-primary/50" : undefined}
        onClick={onSelectFilter ? () => onSelectFilter("all") : undefined}
      />

      {/* 2. Đang hoạt động */}
      <StatsCard
        variant={variant}
        title={t("users.stats.active")}
        value={computedStats.active}
        icon={UserCheck}
        tone="primary"
        description={t("users.stats.cardActiveDesc")}
        loading={loading}
        hover
        depth="medium"
        border="subtle"
        className={activeFilter === "active" ? "ring-2 ring-primary/50" : undefined}
        onClick={onSelectFilter ? () => onSelectFilter("active") : undefined}
      />

      {/* 3. Đã kích hoạt bảo mật 2FA */}
      <StatsCard
        variant={variant}
        title={t("users.stats.twoFactor")}
        value={computedStats.twoFactor}
        icon={ShieldCheck}
        accentColor="var(--accent)"
        progress={twoFactorRate}
        progressLabel={`${twoFactorRate}%`}
        description={t("users.stats.cardTwoFactorDesc", { rate: twoFactorRate })}
        loading={loading}
        hover
        depth="medium"
        border="subtle"
        className={activeFilter === "twoFactor" ? "ring-2 ring-primary/50" : undefined}
        onClick={onSelectFilter ? () => onSelectFilter("twoFactor") : undefined}
      />

      {/* 4. Tài khoản bị khóa / vô hiệu hóa */}
      <StatsCard
        variant={variant}
        title={t("users.stats.locked")}
        value={computedStats.locked}
        icon={UserX}
        accentColor={computedStats.locked > 0 ? "var(--accent)" : undefined}
        description={
          computedStats.locked > 0
            ? t("users.stats.cardLockedDescWarn")
            : t("users.stats.cardLockedDescClear")
        }
        loading={loading}
        hover
        depth="medium"
        border="subtle"
        className={activeFilter === "locked" ? "ring-2 ring-primary/50" : undefined}
        onClick={onSelectFilter ? () => onSelectFilter("locked") : undefined}
      />
    </section>
  );
}

/** Alias cho phép gọi <UserKpiStats /> */
export const UserKpiStats = UserKpiCards;
