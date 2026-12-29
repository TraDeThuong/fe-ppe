"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LayoutGrid, ScrollText, Settings2, ShieldAlert, Table2, Trash2, Wrench } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { RefreshButton } from "@/components/ui/refresh-action";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { PageHeader } from "@/components/features/app-shell/page-header";
import { PageSkeleton } from "@/components/features/app-shell/page-skeleton";
import { SystemHealthCards } from "@/components/features/system/system-health-cards";
import type { SystemHealthFilter } from "@/components/features/system/system-health-shared";
import {
  CreateConfigModal,
  DeleteConfigDialog,
  EditConfigModal,
  FeatureFlagsTab,
  SystemConfigTable,
  SystemConfigToolbar,
  SystemHealthMatrix,
  SystemInfoPanel,
  SystemKpiSummary,
  SystemTabs,
  ToggleFlagDialog,
  type SystemStatKey,
  type SystemTabKey,
} from "@/components/features/system";
import { AdminOrphanMediaCleanupDialog, normalizeCleanupCounts } from "@/components/features/system/system-info-panel";
import { RuleCatalogManager } from "@/components/features/safety-rules/rule-catalog-manager";
import { isAdminRole } from "@/lib/roles";
import {
  useDebounce,
  useFeatureFlags,
  useSystemConfigs,
  useSystemHealth,
  useSystemMutations,
} from "@/hooks";
import { useCan } from "@/hooks/use-can";
import { useAuth } from "@/contexts/AuthContext";
import { useLocale } from "@/providers/locale-provider";
import { toast } from "@/lib/toast";
import type { SystemConfigItem } from "@/types";

const VALID_TABS: SystemTabKey[] = ["flags", "configs", "health", "platform", "catalog"];
type HealthView = "table" | "cards";

const STAT_TO_URL: Record<SystemStatKey, string> = {
  flags: "flags",
  configs: "configs",
  health: "health",
  latency: "latency",
};

const URL_TO_STAT: Record<string, SystemStatKey> = {
  flags: "flags",
  configs: "configs",
  health: "health",
  latency: "latency",
};

export default function SystemContent() {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const { status: authStatus, user } = useAuth();
  const can = useCan();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Kiểm tra quyền RBAC quản trị hệ thống & điều hướng liên quan
  const canReadSystem = authStatus === "authenticated" && can("SYSTEM_CONFIG_READ");
  const canManage = can("SYSTEM_CONFIG_MANAGE");
  const canCleanupMedia = isAdminRole(user?.role) && can("FILE_MANAGE");
  const isAdmin = isAdminRole(user?.role);
  const canAccessMaintenance =
    can("MAINTENANCE_READ") || can("MAINTENANCE_MANAGE");
  const canReadAuditLogs = can("AUDIT_LOG_READ");
  const showReadOnlyWarning = authStatus !== "loading" && !canManage;

  // URL state synchronization for active tab
  const tabFromUrl = searchParams.get("tab") as SystemTabKey | null;
  const activeTab =
    tabFromUrl &&
    VALID_TABS.includes(tabFromUrl) &&
    (tabFromUrl !== "catalog" || isAdmin)
      ? tabFromUrl
      : "flags";
  const healthView: HealthView = searchParams.get("view") === "cards" ? "cards" : "table";

  const handleTabChange = (nextTab: SystemTabKey) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", nextTab);
    if (
      params.get("stat") === "health" ||
      (nextTab === "flags" && params.get("stat") === "flags") ||
      (nextTab === "configs" && params.get("stat") === "configs") ||
      (nextTab === "platform" && params.get("stat") === "latency")
    ) {
      params.delete("stat");
    }
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const handleHealthViewChange = (view: HealthView) => {
    const params = new URLSearchParams(searchParams.toString());
    if (view === "cards") {
      params.set("view", view);
    } else {
      params.delete("view");
    }
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  // URL state synchronization for selected stat (tương tự như trang /roles)
  // Riêng thẻ KPI "Cụm Dịch vụ" (health) chuyển thẳng xuống tab "health", không mở panel rút gọn trùng lặp
  const statParam = searchParams.get("stat");
  const rawSelectedStat = statParam && URL_TO_STAT[statParam] ? URL_TO_STAT[statParam] : null;
  const selectedStat = rawSelectedStat === "health" ? null : rawSelectedStat;

  const handleSelectStat = (stat: SystemStatKey | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (stat === "health") {
      params.set("tab", "health");
      params.delete("stat");
    } else if (stat) {
      params.set("stat", STAT_TO_URL[stat]);
    } else {
      params.delete("stat");
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  // Bộ lọc tab Sức khỏe dùng chung cho Bảng & Thẻ (giữ nguyên khi đổi chế độ xem)
  const [healthFilter, setHealthFilter] = useState<SystemHealthFilter>("ALL");
  const [healthSearch, setHealthSearch] = useState("");

  // State tìm kiếm và lọc danh mục
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [isPublicFilter, setIsPublicFilter] = useState("all");
  const debouncedSearch = useDebounce(search, 350);

  // State phân trang cho bảng cấu hình
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    setPage(1);
  };

  const handleCategoryChange = (val: string) => {
    setCategory(val);
    setPage(1);
  };

  const handleIsPublicChange = (val: string) => {
    setIsPublicFilter(val);
    setPage(1);
  };

  // Modals state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [toggleDialogOpen, setToggleDialogOpen] = useState(false);
  const [cleanupMediaOpen, setCleanupMediaOpen] = useState(false);
  const [lastCleanupResult, setLastCleanupResult] = useState<ReturnType<
    typeof normalizeCleanupCounts
  > | null>(null);

  const [selectedConfig, setSelectedConfig] = useState<SystemConfigItem | null>(null);
  const [pendingFlag, setPendingFlag] = useState<SystemConfigItem | null>(null);
  const [pendingTargetEnabled, setPendingTargetEnabled] = useState(false);

  // Data queries
  // Bảng phân trang chỉ cần khi đang ở tab "configs"; KPI dùng truy vấn tổng (limit 100) bên dưới
  const isConfigsTab = activeTab === "configs";
  const { data: configsData, isLoading: isLoadingConfigs, isFetching: configsFetching, error: configsError, refetch: refetchConfigs } = useSystemConfigs(
    {
      search: debouncedSearch || undefined,
      category: category || undefined,
      isPublic: isPublicFilter === "all" ? undefined : isPublicFilter === "true",
      page,
      limit,
    },
    { enabled: canReadSystem && isConfigsTab },
  );

  // Truy vấn danh sách cấu hình tổng thể (tối đa 100 bản ghi) để thống kê đúng phân bổ Category, Feature Flags và Public/Private
  const {
    data: allConfigsData,
    isLoading: isLoadingAllConfigs,
    isFetching: allConfigsFetching,
    refetch: refetchAllConfigs,
  } = useSystemConfigs(
    {
      page: 1,
      limit: 100,
    },
    { enabled: canReadSystem },
  );

  const needsExtraFeatureFlagsFetch =
    (allConfigsData?.meta?.total ?? 0) > 100;

  const {
    data: fetchedFeatureFlags = [],
    isLoading: isLoadingFetchedFlags,
    isFetching: isFetchingFlags,
    error: flagsError,
    refetch: refetchFlags,
    toggleFlag,
    isToggling,
  } = useFeatureFlags({
    enabled: canReadSystem && needsExtraFeatureFlagsFetch,
  });

  const featureFlags = useMemo(
    () =>
      needsExtraFeatureFlagsFetch
        ? fetchedFeatureFlags
        : (allConfigsData?.items ?? []).filter(
            (item) => item.category === "FEATURE_FLAG",
          ),
    [needsExtraFeatureFlagsFetch, fetchedFeatureFlags, allConfigsData?.items],
  );
  const isLoadingFlags = needsExtraFeatureFlagsFetch
    ? isLoadingFetchedFlags
    : isLoadingAllConfigs;

  const shouldPollHealth =
    activeTab === "health" ||
    activeTab === "platform" ||
    rawSelectedStat === "health" ||
    selectedStat === "latency";

  const {
    data: healthReport,
    isLoading: isLoadingHealth,
    isError: isHealthError,
    refetch: refetchHealth,
    isFetching: isRefreshingHealth,
  } = useSystemHealth(shouldPollHealth ? 30000 : false, {
    enabled: canReadSystem,
  });

  const {
    createConfig,
    isCreating,
    updateConfig,
    isUpdating,
    deleteConfig,
    isDeleting,
  } = useSystemMutations();

  const allConfigs = allConfigsData?.items ?? configsData?.items ?? [];
  const totalConfigsCount =
    allConfigsData?.meta?.total ??
    allConfigsData?.items?.length ??
    configsData?.meta?.total ??
    configsData?.items?.length ??
    0;
  const filteredConfigsCount =
    configsData?.meta?.total ?? configsData?.items?.length ?? 0;

  // Handlers
  const handleOpenToggleDialog = (flag: SystemConfigItem, enabled: boolean) => {
    if (!canManage) {
      toast.error(
        isVietnamese
          ? "Bạn không có quyền thay đổi công tắc tính năng hệ thống."
          : "You do not have permission to toggle system feature flags."
      );
      return;
    }
    setPendingFlag(flag);
    setPendingTargetEnabled(enabled);
    setToggleDialogOpen(true);
  };

  const handleConfirmToggleFlag = async (flag: SystemConfigItem, enabled: boolean) => {
    try {
      await toggleFlag({ key: flag.key, payload: { enabled } });
      toast.success(
        isVietnamese
          ? `Tính năng ${flag.key} hiện đang ở trạng thái: ${enabled ? "BẬT" : "TẮT"}`
          : `Feature flag ${flag.key} is now: ${enabled ? "ENABLED" : "DISABLED"}`
      );
    } catch {
      toast.error(
        isVietnamese
          ? "Không thể thay đổi trạng thái lúc này. Vui lòng thử lại."
          : "Unable to change status at this moment. Please try again."
      );
    }
  };

  const handleOpenEdit = (config: SystemConfigItem) => {
    if (!canManage) return;
    setSelectedConfig(config);
    setEditModalOpen(true);
  };

  const handleOpenDelete = (config: SystemConfigItem) => {
    if (!canManage) return;
    setSelectedConfig(config);
    setDeleteModalOpen(true);
  };

  const handleSaveCreate = async (payload: Parameters<typeof createConfig>[0]) => {
    await createConfig(payload);
    toast.success(
      isVietnamese
        ? `Đã tạo biến cấu hình ${payload.key}`
        : `Created config variable ${payload.key}`
    );
  };

  const handleSaveEdit = async (
    key: string,
    payload: Parameters<typeof updateConfig>[0]["payload"],
  ) => {
    await updateConfig({ key, payload });
    toast.success(
      isVietnamese
        ? `Đã cập nhật biến cấu hình ${key}`
        : `Updated config variable ${key}`
    );
  };

  const handleConfirmDelete = async (key: string) => {
    await deleteConfig(key);
    toast.success(
      isVietnamese
        ? `Biến cấu hình ${key} đã được xóa thành công.`
        : `Config variable ${key} deleted successfully.`
    );
  };

  const breadcrumbs = useMemo(
    () => [
      { label: t("common.breadcrumb.home") || (isVietnamese ? "Trang chủ" : "Home"), href: "/dashboard" },
      { label: t("nav.system") || (isVietnamese ? "Cấu hình Hệ thống" : "System Administration") },
    ],
    [t, isVietnamese],
  );

  const isRefreshingAll =
    isRefreshingHealth || isFetchingFlags || configsFetching || allConfigsFetching;

  const handleRefreshAll = () => {
    void Promise.all([
      refetchHealth(),
      needsExtraFeatureFlagsFetch ? refetchFlags() : undefined,
      // refetch() bỏ qua `enabled` → chỉ tải lại bảng phân trang khi đang mở tab "configs"
      isConfigsTab ? refetchConfigs() : undefined,
      refetchAllConfigs(),
    ]);
  };

  const actionLinkClass =
    "relative isolate inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium bg-background text-foreground border border-border/70 shadow-[10px_10px_20px_var(--shadow-dark),-10px_-10px_20px_var(--shadow-light)] hover:shadow-[14px_14px_26px_var(--shadow-dark),-14px_-14px_26px_var(--shadow-light)] active:shadow-[inset_6px_6px_12px_var(--shadow-dark),inset_-6px_-6px_12px_var(--shadow-light)] transition-[box-shadow,transform,background-color,color] duration-300 ease-out hover:text-primary";

  const headerActions = (
    <div className="flex items-center gap-2 flex-wrap">
      {canAccessMaintenance && (
        <Link href="/maintenance" className={actionLinkClass}>
          <Wrench className="h-3.5 w-3.5 text-primary" />
          <span>{t("nav.maintenance")}</span>
        </Link>
      )}

      {canReadAuditLogs && (
        <Link href="/audit-logs?tab=configChanges" className={actionLinkClass}>
          <ScrollText className="h-3.5 w-3.5 text-muted-foreground" />
          <span>{t("system.auditLogsBtn")}</span>
        </Link>
      )}

      {canCleanupMedia && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setCleanupMediaOpen(true)}
          className="flex items-center gap-1.5 rounded-xl border-warning/40 text-xs h-8 text-warning hover:bg-warning/10"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>
            {isVietnamese ? "Dọn dẹp tệp mồ côi" : "Cleanup Orphan Media"}
          </span>
        </Button>
      )}

      <RefreshButton
        variant="outline"
        size="sm"
        onRefresh={handleRefreshAll}
        isRefreshing={isRefreshingAll}
        label={t("system.refresh")}
        className="rounded-xl text-xs h-8"
      />
    </div>
  );

  if (authStatus === "loading") {
    return <PageSkeleton variant="table" />;
  }

  return (
    <div className="space-y-6">
      {/* 1. Page Header */}
      <PageHeader

        icon={Settings2}

        title={t("system.title")}

        description={t("system.description")}

        badge={canManage ? t("system.badge") : t("system.readOnlyBadge")}

        badgeIcon={Settings2}

        breadcrumbs={breadcrumbs}

        actions={headerActions}

      />

      {/* Thông báo chế độ Read-only cho Safety Manager / người dùng không có quyền Manage */}
      {showReadOnlyWarning && (
        <div className="flex items-center gap-3 rounded-2xl border border-border/50 bg-surface p-3.5 sm:p-4 text-foreground shadow-[inset_2px_2px_5px_var(--shadow-dark),inset_-2px_-2px_5px_var(--shadow-light)] dark:bg-card">
          <ShieldAlert className="h-5 w-5 shrink-0 text-primary" />
          <div className="text-xs">
            <p className="font-semibold">{t("system.readOnlyTitle")}</p>
            <p className="text-muted-foreground mt-0.5">
              {t("system.readOnlyDesc")}
            </p>
          </div>
        </div>
      )}

      {/* 2. Bento Console KPI Summary (Thiết kế chuẩn tương tự như trang /roles) */}
      <SystemKpiSummary
        totalConfigs={totalConfigsCount}
        healthReport={healthReport}
        featureFlags={featureFlags}
        configs={allConfigs}
        loading={isLoadingAllConfigs || isLoadingFlags}
        healthLoading={isLoadingHealth}
        selectedStat={selectedStat}
        onSelectStat={handleSelectStat}
        activeTab={activeTab}
        onSelectTab={handleTabChange}
        onCreateConfig={() => setCreateModalOpen(true)}
        onToggleFlag={handleOpenToggleDialog}
        isTogglingFlag={isToggling}
        canManage={canManage}
      />

      {/* 3. Neumorphic Tabs (Thiết kế cuộn ngang thông minh cho mobile) */}
      <SystemTabs
        activeTab={activeTab}
        onTabChange={handleTabChange}
        flagsCount={featureFlags.length}
        configsCount={totalConfigsCount}
        showRuleCatalogTab={isAdmin}
      />

      {/* Tab 1: Feature Flags */}
      {activeTab === "flags" && (
        <FeatureFlagsTab
          flags={featureFlags}
          onToggle={handleOpenToggleDialog}
          loading={isLoadingFlags}
          canManage={canManage}
          isToggling={isToggling}
          error={flagsError}
          onRetry={() => {
            void refetchFlags();
          }}
        />
      )}

      {/* Tab 2: System Configs */}
      {activeTab === "configs" && (
        <div className="space-y-4">

          <SystemConfigTable

            items={configsData?.items ?? []}

            onEdit={handleOpenEdit}

            onDelete={handleOpenDelete}

            loading={isLoadingConfigs}

            page={page}

            pageSize={limit}

            totalItems={filteredConfigsCount}

            onPageChange={setPage}

            onPageSizeChange={(newLimit) => {
              setLimit(newLimit);
              setPage(1);
            }}

            canManage={canManage}

            tableState={{
              fetching: configsFetching,
              error: configsError,
              onRetry: () => {
                void refetchConfigs();
              },
              toolbar: <SystemConfigToolbar

                search={search}

                onSearchChange={handleSearchChange}

                category={category}

                onCategoryChange={handleCategoryChange}

                isPublicFilter={isPublicFilter}

                onIsPublicFilterChange={handleIsPublicChange}

                onAddConfig={() => setCreateModalOpen(true)}

                canManage={canManage}

              />
            }}

          />
        </div>
      )}

      {/* Tab 3: Service Health */}
      {activeTab === "health" && (
        <div className="space-y-4">
          <div className="flex sm:justify-end">
            <SegmentedControl<HealthView>
              aria-label={t("system.health.viewMode")}
              size="sm"
              options={[
                { value: "table", label: t("system.health.viewTable"), icon: <Table2 /> },
                { value: "cards", label: t("system.health.viewCards"), icon: <LayoutGrid /> },
              ]}
              value={healthView}
              onValueChange={handleHealthViewChange}
            />
          </div>
          {healthView === "cards" ? (
            <SystemHealthCards
              healthReport={healthReport}
              isLoading={isLoadingHealth}
              isError={isHealthError}
              isRefreshing={isRefreshingHealth}
              onRefresh={() => refetchHealth()}
              isAdmin={canManage}
              filter={healthFilter}
              onFilterChange={setHealthFilter}
              search={healthSearch}
              onSearchChange={setHealthSearch}
            />
          ) : (
            <SystemHealthMatrix
              healthReport={healthReport}
              onRefresh={() => refetchHealth()}
              isRefreshing={isRefreshingHealth}
              isAdmin={canManage}
              filter={healthFilter}
              onFilterChange={setHealthFilter}
              search={healthSearch}
              onSearchChange={setHealthSearch}
            />
          )}
        </div>
      )}

      {/* Tab 4: Platform & Build Info */}
      {activeTab === "platform" && (
        <SystemInfoPanel
          healthReport={healthReport}
          configs={allConfigs}
          onOpenCleanupMedia={() => setCleanupMediaOpen(true)}
          lastCleanupResult={lastCleanupResult}
        />
      )}

      {/* Tab 5: Dynamic Safety Rule Catalog (ADMIN only) */}
      {activeTab === "catalog" && isAdmin && <RuleCatalogManager />}

      {/* Modals & Dialogs */}
      <CreateConfigModal

        open={createModalOpen}

        onOpenChange={setCreateModalOpen}

        onSubmit={handleSaveCreate}

        loading={isCreating}

      />

      <EditConfigModal

        open={editModalOpen}

        onOpenChange={setEditModalOpen}

        config={selectedConfig}

        onSubmit={handleSaveEdit}

        loading={isUpdating}

      />

      <DeleteConfigDialog

        open={deleteModalOpen}

        onOpenChange={setDeleteModalOpen}

        config={selectedConfig}

        onConfirm={handleConfirmDelete}

        loading={isDeleting}

      />

      <ToggleFlagDialog

        open={toggleDialogOpen}

        onOpenChange={setToggleDialogOpen}

        flag={pendingFlag}

        targetEnabled={pendingTargetEnabled}

        onConfirm={handleConfirmToggleFlag}

        loading={isToggling}

      />

      {canCleanupMedia && (
        <AdminOrphanMediaCleanupDialog
          open={cleanupMediaOpen}
          onClose={() => setCleanupMediaOpen(false)}
          onCompleted={setLastCleanupResult}
        />
      )}
    </div>
  );
}
