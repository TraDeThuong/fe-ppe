"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Archive, Building2, Loader2, MapPin, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { mapTableSort } from "@/lib/table-utils";
import { useTableState } from "@/hooks/use-table-state";
import { useDebounce } from "@/hooks/use-debounce";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/features/app-shell/page-header";
import {
  CreateSiteModal,
  DeleteSiteDialog,
  EditSiteModal,
  SiteCardGrid,
  SiteKpiSummary,
  SiteSafetyConfigModal,
  SiteTable,
  SiteToolbar,
  SiteZonesDrawer,
  type SiteStatKey,
  type SiteZonesTab,
} from "@/components/features/sites";
import {
  canSyncSiteOfficers,
  isAdminRole,
  parseSiteContactOfficers,
  syncSiteOfficersAccess,
} from "@/components/features/sites/site-helpers";
import {
  useCreateSite,
  useDeleteSite,
  useSites,
  useSitesCatalog,
  useUpdateSite,
  useArchiveSite,
} from "@/hooks/sites";
import { useSitesWithCameraCounts } from "@/hooks/sites/use-sites-with-camera-counts";
import { useCan } from "@/hooks/use-can";
import { useLocale } from "@/providers/locale-provider";
import type { CreateSitePayload, SiteItem, UpdateSitePayload } from "@/types";

const STAT_TO_URL: Record<SiteStatKey, string> = {
  totalZones: "zones",
  restrictedAreas: "restricted",
};

const URL_TO_STAT: Record<string, SiteStatKey> = {
  zones: "totalZones",
  restricted: "restrictedAreas",
  totalZones: "totalZones",
  restrictedAreas: "restrictedAreas",
};

const EMPTY_SITES: SiteItem[] = [];

export default function SitesContent() {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const { user: currentUser } = useAuth();
  const can = useCan();
  const canReadCameras = can("PPE_CAMERA_READ");
  const canSyncUsers = canSyncSiteOfficers(
    currentUser?.role,
    can("USER_READ") && can("USER_UPDATE"),
  );
  const isAdmin = isAdminRole(currentUser?.role);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // URL state synchronization for stats (matching /roles)
  const statParam = searchParams.get("stat");
  const selectedStat = statParam && URL_TO_STAT[statParam] ? URL_TO_STAT[statParam] : null;

  const handleSelectStat = (stat: SiteStatKey | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (stat) {
      params.set("stat", STAT_TO_URL[stat]);
    } else {
      params.delete("stat");
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  // Filters & View State
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  const tableState = useTableState([{ id: "createdAt", desc: true }], `${search}:${statusFilter}`);
  const apiSorting = mapTableSort(tableState.sorting, { name: "name", code: "code", createdAt: "createdAt", status: "status" }, { sortBy: "createdAt", order: "desc" });
  const debouncedSearch = useDebounce(search, 350);

  // Fetch Sites
  const { data, isLoading, isFetching, error, refetch } = useSites({
    page: tableState.pagination.pageIndex + 1,
    limit: tableState.pagination.pageSize,
    sortBy: apiSorting.sortBy,
    sortOrder: apiSorting.order,
    search: debouncedSearch.trim() || undefined,
    status: statusFilter || undefined,
  });
  const sitesRawCount = data?.items?.length ?? 0;
  const needsFullCatalog =
    Boolean(data) &&
    ((data?.meta?.total ?? 0) > sitesRawCount ||
      Boolean(selectedStat) ||
      Boolean(search.trim()) ||
      Boolean(statusFilter));
  const {
    data: fetchedCatalog,
    isLoading: catalogQueryLoading,
    isFetching: catalogFetching,
    refetch: refetchCatalog,
  } = useSitesCatalog({ enabled: needsFullCatalog });
  const rawSitesCatalog = needsFullCatalog
    ? (fetchedCatalog ?? EMPTY_SITES)
    : (data?.items ?? EMPTY_SITES);
  const catalogLoading = needsFullCatalog ? catalogQueryLoading : isLoading;

  const {
    sites,
    sitesCatalog,
    isFetching: cameraCountsFetching,
    refetch: refetchCameraCounts,
  } = useSitesWithCameraCounts(
    data?.items ?? EMPTY_SITES,
    rawSitesCatalog,
    canReadCameras,
  );

  const isRefreshingAll = isFetching || catalogFetching || cameraCountsFetching;
  const handleRefreshAll = () => {
    void Promise.all([
      refetch(),
      needsFullCatalog ? refetchCatalog() : Promise.resolve(),
      refetchCameraCounts?.(),
    ]);
  };

  // Mutations
  const createSite = useCreateSite();
  const updateSite = useUpdateSite();
  const deleteSite = useDeleteSite();
  const archiveSite = useArchiveSite();

  // Modals & Drawers State
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);
  const [zonesDrawerOpen, setZonesDrawerOpen] = useState(false);
  const [zonesDrawerTab, setZonesDrawerTab] = useState<SiteZonesTab>("zones");
  const [selectedSite, setSelectedSite] = useState<SiteItem | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<SiteItem | null>(null);

  const filteredSites = sites;

  // Handlers
  const handleOpenCreate = () => {
    setCreateModalOpen(true);
  };

  const handleOpenEdit = (site: SiteItem) => {
    setSelectedSite(site);
    setEditModalOpen(true);
  };

  const handleOpenDelete = (site: SiteItem) => {
    setSelectedSite(site);
    setDeleteDialogOpen(true);
  };

  const openZonesDrawer = (site: SiteItem, tab: SiteZonesTab = "zones") => {
    setSelectedSite(site);
    setZonesDrawerTab(tab);
    setZonesDrawerOpen(true);
  };

  // Grid/bảng luôn mở tab phân khu. Giữ hàm 1 tham số vì TableRowActions gọi onClick(row, rowId):
  // nếu truyền thẳng openZonesDrawer thì rowId sẽ bị hiểu nhầm thành tab.
  const handleManageZones = (site: SiteItem) => openZonesDrawer(site);

  const handleSafetyConfig = (site: SiteItem) => {
    setSelectedSite(site);
    setSafetyModalOpen(true);
  };

  const handleCreateSubmit = async (payload: CreateSitePayload) => {
    const createdSite = await createSite.mutateAsync(payload);
    if (createdSite?.id) {
      await syncSiteOfficersAccess(
        createdSite.id,
        payload.contactOfficers,
        canSyncUsers,
      );
    }
  };

  const handleEditSubmit = async (id: string, payload: UpdateSitePayload) => {
    const previousOfficers = parseSiteContactOfficers(selectedSite?.contactOfficers);
    await updateSite.mutateAsync({ id, payload });
    await syncSiteOfficersAccess(
      id,
      payload.contactOfficers,
      canSyncUsers,
      previousOfficers,
    );
  };

  const handleDeleteConfirm = async (id: string, name?: string, force?: boolean) => {
    await deleteSite.mutateAsync({ id, name, force });
  };

  const handleArchive = (site: SiteItem) => {
    setArchiveTarget(site);
  };

  const confirmArchive = async () => {
    if (!archiveTarget || archiveSite.isPending) return;
    try {
      await archiveSite.mutateAsync({
        id: archiveTarget.id,
        name: archiveTarget.name,
      });
      setArchiveTarget(null);
    } catch {
      // Toast from mutation handles API errors; keep dialog open so user can cancel or retry.
    }
  };

  const toolbar = (<SiteToolbar
    search={search}
    onSearchChange={setSearch}
    statusFilter={statusFilter}
    onStatusFilterChange={setStatusFilter}
    viewMode={viewMode}
    onViewModeChange={setViewMode}
    onCreateSite={handleOpenCreate}
    canCreate={isAdmin}
    onRefresh={viewMode !== "table" ? handleRefreshAll : undefined}
    isRefreshing={isRefreshingAll}
  />);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        icon={Building2}
        title={t("sites.title")}
        description={t("sites.description")}
        badge={isVietnamese ? "An toàn công trường" : "Site Safety"}
        badgeIcon={MapPin}
      />

      {/* KPI Bento Summary */}
      <SiteKpiSummary
        sites={sitesCatalog}
        loading={catalogLoading}
        selectedStat={selectedStat}
        onSelectStat={handleSelectStat}
        onManageZones={openZonesDrawer}
      />

      {/* Toolbar & Filters */}
      {viewMode !== "table" ? toolbar : null}

      {/* Tenancy Notice Banner for unassigned personnel (chỉ hiện khi không có lỗi và không bật bộ lọc) */}
      {!isAdmin &&
        !isLoading &&
        !error &&
        !search.trim() &&
        !statusFilter &&
        sites.length === 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 sm:p-5 flex items-start gap-3.5 shadow-sm">
          <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="text-xs sm:text-sm font-bold text-foreground">
              {isVietnamese
                ? "Tài khoản của bạn chưa được phân công phụ trách công trường nào"
                : "Your account has not been assigned to any sites yet"}
            </h4>
            <p className="text-[11px] sm:text-xs text-muted-foreground leading-relaxed">
              {isVietnamese
                ? "Theo chính sách phân quyền phạm vi công trường, bạn chỉ xem được các công trường mà Quản trị viên chỉ định. Vui lòng liên hệ Quản trị viên để được cấp quyền theo dõi."
                : "Under site tenancy scoping policy, you can only view sites assigned by an Administrator. Please contact your Administrator to request site access."}
            </p>
          </div>
        </div>
      )}

      {/* Main View (Grid or Table) */}
      {viewMode === "grid" ? (
        <SiteCardGrid
          sites={filteredSites}
          onManageZones={handleManageZones}
          onSafetyConfig={handleSafetyConfig}
          onEdit={handleOpenEdit}
          onDelete={handleOpenDelete}
          onArchive={handleArchive}
          canDelete={isAdmin}
          error={error}
          onRetry={handleRefreshAll}
          loading={isLoading}
        />
      ) : (
        <SiteTable
          sites={filteredSites}
          onManageZones={handleManageZones}
          onSafetyConfig={handleSafetyConfig}
          onEdit={handleOpenEdit}
          onDelete={handleOpenDelete}
          onArchive={handleArchive}
          canDelete={isAdmin}
          loading={isLoading}

          tableState={{
            ...tableState,
            features: {
              sorting: true,
              globalFilter: false,
              rowSelection: false
            },
            manualPagination: true,
            manualSorting: true,
            manualFiltering: true,
            rowCount: data?.meta?.total ?? sites.length,
            pageCount: data?.meta?.totalPages ?? 1,
            fetching: isRefreshingAll,
            error,
            onRetry: handleRefreshAll,
            toolbar
          }}

        />
      )}

      {viewMode !== "table" && (data?.meta?.totalPages ?? 1) > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-3 text-xs text-muted-foreground shadow-nm-sm">
          <span>
            {isVietnamese
              ? `Trang ${tableState.pagination.pageIndex + 1}/${data?.meta?.totalPages ?? 1} (${data?.meta?.total ?? sites.length} công trường)`
              : `Page ${tableState.pagination.pageIndex + 1}/${data?.meta?.totalPages ?? 1} (${data?.meta?.total ?? sites.length} sites)`}
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={tableState.pagination.pageIndex <= 0 || isFetching}
              onClick={() =>
                tableState.onPaginationChange((prev) => ({
                  ...prev,
                  pageIndex: Math.max(0, prev.pageIndex - 1),
                }))
              }
            >
              {isVietnamese ? "Trước" : "Prev"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={
                tableState.pagination.pageIndex + 1 >= (data?.meta?.totalPages ?? 1) ||
                isFetching
              }
              onClick={() =>
                tableState.onPaginationChange((prev) => ({
                  ...prev,
                  pageIndex: prev.pageIndex + 1,
                }))
              }
            >
              {isVietnamese ? "Sau" : "Next"}
            </Button>
          </div>
        </div>
      ) : null}

      {/* Create Site Modal */}
      <CreateSiteModal

        open={createModalOpen}

        onOpenChange={setCreateModalOpen}

        onSubmit={handleCreateSubmit}

        loading={createSite.isPending}

      />

      {/* Edit Site Modal */}
      <EditSiteModal

        open={editModalOpen}

        onOpenChange={setEditModalOpen}

        site={selectedSite}

        onSubmit={handleEditSubmit}

        loading={updateSite.isPending}

      />

      {/* Delete Site Dialog */}
      <DeleteSiteDialog

        open={deleteDialogOpen}

        onOpenChange={setDeleteDialogOpen}

        site={selectedSite}

        onConfirm={handleDeleteConfirm}

        loading={deleteSite.isPending}

      />

      {/* Safety Rules Config Modal */}
      <SiteSafetyConfigModal
        open={safetyModalOpen}
        onOpenChange={setSafetyModalOpen}
        site={selectedSite}
      />

      {/* Zones & Restricted Areas Drawer */}
      <SiteZonesDrawer
        open={zonesDrawerOpen}
        onOpenChange={setZonesDrawerOpen}
        site={selectedSite}
        initialTab={zonesDrawerTab}
      />

      {/* Archive Confirmation Modal */}
      <Modal
        open={Boolean(archiveTarget)}
        onOpenChange={(next) => {
          if (!next && !archiveSite.isPending) setArchiveTarget(null);
        }}
        title={isVietnamese ? "Lưu trữ công trường" : "Archive Site"}
        description={
          isVietnamese
            ? "Công trường được lưu trữ sẽ khóa chỉnh sửa và bảo toàn dữ liệu đối soát."
            : "Archiving locks edits on this site while preserving audit records."
        }
        icon={<Archive className="h-5 w-5 text-amber-600 dark:text-amber-400" />}
        preventClose={archiveSite.isPending}
        size="sm"
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setArchiveTarget(null)}
              disabled={archiveSite.isPending}
              className="w-full sm:w-auto"
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => void confirmArchive()}
              disabled={archiveSite.isPending}
              className="w-full sm:w-auto flex items-center justify-center gap-2 bg-amber-600 hover:bg-amber-700 text-white"
            >
              {archiveSite.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Archive className="h-4 w-4" />
              )}
              <span>{isVietnamese ? "Xác nhận lưu trữ" : "Archive site"}</span>
            </Button>
          </div>
        }
      >
        {archiveTarget && (
          <div className="rounded-xl border border-amber-300/60 bg-amber-50/70 p-3 text-center dark:border-amber-700/50 dark:bg-amber-950/30">
            <p className="font-mono text-sm font-bold text-amber-800 dark:text-amber-300 break-all">
              {archiveTarget.code}
            </p>
            <p className="mt-1 text-xs font-semibold text-foreground break-words">
              {archiveTarget.name}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
