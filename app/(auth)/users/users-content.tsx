"use client";

import { useMemo, useState } from "react";
import { Users, UserPlus } from "lucide-react";
import { Button } from "@ui/button";

import { PageHeader } from "@/components/features/app-shell/page-header";
import { UserKpiCards, UserTable } from "@/components/features/users";
import { useAuth } from "@/contexts/AuthContext";
import { useCan } from "@/hooks/use-can";
import { useUserSummary } from "@/hooks/users";
import { isAdminRole } from "@/lib/roles";
import { useLocale } from "@/providers/locale-provider";

export default function UsersContent() {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const { user } = useAuth();
  const can = useCan();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const canReadUsers = Boolean(user) && can("USER_READ");
  const canReadRoles = can("ROLE_READ");

  // Hook lấy số lượng thống kê người dùng tổng quan toàn hệ thống
  const { data: summaryData, isLoading: isLoadingSummary } = useUserSummary({
    enabled: canReadUsers,
  });

  const handleSelectKpiFilter = (type: "all" | "active" | "twoFactor" | "locked") => {
    if (type === "all") {
      setStatusFilter("all");
    } else if (type === "active") {
      setStatusFilter((prev) => (prev === "active" ? "all" : "active"));
    } else if (type === "twoFactor") {
      setStatusFilter((prev) => (prev === "twoFactor" ? "all" : "twoFactor"));
    } else if (type === "locked") {
      setStatusFilter((prev) => (prev === "inactive" ? "all" : "inactive"));
    }
  };

  const canCreateUser = can("USER_CREATE");
  const missingRoleReadHint = isVietnamese
    ? "Cần thêm quyền xem danh sách vai trò để sử dụng chức năng này."
    : "Requires role read permission to use this feature.";

  const breadcrumbs = useMemo(
    () => [
      { label: t("common.breadcrumb.home"), href: "/dashboard" },
      { label: t("nav.users") },
    ],
    [t],
  );

  const headerActions = canCreateUser ? (
    <span title={!canReadRoles ? missingRoleReadHint : undefined} className="inline-flex">
      <Button
        variant="primary"
        size="md"
        className="gap-2 shadow-nm-sm hover:shadow-nm"
        onClick={() => setIsCreateOpen(true)}
        disabled={!canReadRoles}
        aria-label={!canReadRoles ? `${t("users.create")} — ${missingRoleReadHint}` : undefined}
      >
        <UserPlus className="h-4 w-4" />
        <span>{t("users.create")}</span>
      </Button>
    </span>
  ) : null;

  return (
    <div className="space-y-8 pb-16">
      {/* 1. Page Header */}
      <PageHeader

        icon={Users}

        title={t("users.title")}

        description={t("users.description")}

        badge={t("users.badge")}

        badgeIcon={Users}

        breadcrumbs={breadcrumbs}

        actions={headerActions}

      />

      {/* 2. User KPI Stats (Dòng 4: Bố cục Bento Console Bất Đối Xứng - Kết nối bộ lọc) */}
      <UserKpiCards
        stats={summaryData}
        totalCount={summaryData?.total}
        loading={isLoadingSummary}
        onSelectFilter={handleSelectKpiFilter}
        activeFilter={statusFilter === "inactive" ? "locked" : statusFilter}
        isScoped={!isAdminRole(user?.role)}
      />

      {/* 3. Neumorphic Data Table / Card Grid với bộ lọc vai trò nhanh & liên kết KPI */}
      <UserTable
        variant="soft"
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        isCreateOpen={isCreateOpen}
        onOpenCreateChange={setIsCreateOpen}
        summaryTotal={summaryData?.total}
        roleCounts={summaryData?.byRole}
      />
    </div>
  );
}
