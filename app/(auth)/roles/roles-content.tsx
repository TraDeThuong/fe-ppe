"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/features/app-shell/page-header";
import {
  RoleKpiSummary,
  RoleToolbar,
  RoleCardGrid,
  RoleTable,
  PermissionMatrixDrawer,
  CreateRoleModal,
  EditRoleModal,
  DeleteRoleDialog,
  type RoleStatKey,
} from "@/components/features/roles";
import {
  useRolesCatalog,
  usePermissions,
  useCreateRole,
  useUpdateRole,
  useDeleteRole,
  useSyncRolePermissions,
} from "@/hooks/rbac";
import { useAuth } from "@/contexts/AuthContext";
import { useCan } from "@/hooks/use-can";
import { getRoleDescription, getRoleLabel } from "@/lib/roles";
import { useLocale } from "@/providers/locale-provider";
import type { CreateRolePayload, PermissionDto, RoleDto, UpdateRolePayload } from "@/types";

const STAT_TO_URL: Record<RoleStatKey, string> = {
  totalRoles: "total-roles",
  systemRoles: "system-roles",
  totalPermissions: "permissions",
  assignedUsers: "assigned-users",
};

const URL_TO_STAT: Record<string, RoleStatKey> = {
  "total-roles": "totalRoles",
  "system-roles": "systemRoles",
  permissions: "totalPermissions",
  "assigned-users": "assignedUsers",
  totalRoles: "totalRoles",
  systemRoles: "systemRoles",
  totalPermissions: "totalPermissions",
  assignedUsers: "assignedUsers",
};

export default function RolesContent() {
  const { t } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // URL state synchronization for stats
  const statParam = searchParams.get("stat");
  const selectedStat = statParam && URL_TO_STAT[statParam] ? URL_TO_STAT[statParam] : null;

  const handleSelectStat = (stat: RoleStatKey | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (stat) {
      params.set("stat", STAT_TO_URL[stat]);
    } else {
      params.delete("stat");
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  // Data fetching
  const { user } = useAuth();
  const can = useCan();
  const canReadRoles = Boolean(user) && can("ROLE_READ");
  const canReadPermissions = can("PERMISSION_READ");

  const {
    data: roles = [],
    isLoading: rolesLoading,
    isFetching: rolesFetching,
    error: rolesError,
    refetch: refetchRoles,
  } = useRolesCatalog({ enabled: canReadRoles });
  const {
    data: fetchedPermissions = [],
    isLoading: permsLoading,
    isFetching: permsFetching,
    refetch: refetchPermissions,
  } = usePermissions(undefined, { enabled: canReadRoles && canReadPermissions });

  const permissions = useMemo<PermissionDto[]>(() => {
    if (fetchedPermissions.length > 0) return fetchedPermissions;
    const map = new Map<string, PermissionDto>();
    for (const r of roles) {
      for (const p of r.permissions ?? []) {
        if (!map.has(p.id)) map.set(p.id, p);
      }
    }
    return Array.from(map.values());
  }, [fetchedPermissions, roles]);

  const isRefreshingAll = rolesFetching || (canReadPermissions && permsFetching);
  const handleRefreshAll = () => {
    void Promise.all([
      refetchRoles(),
      ...(canReadPermissions ? [refetchPermissions()] : []),
    ]);
  };

  // Mutations
  const createRole = useCreateRole();
  const updateRole = useUpdateRole();
  const deleteRole = useDeleteRole();
  const syncPermissions = useSyncRolePermissions();

  // Filtering & View state
  const [search, setSearch] = useState("");
  const [systemFilter, setSystemFilter] = useState<"all" | "system" | "custom">("all");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  // Dialog & Drawer state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [matrixDrawerOpen, setMatrixDrawerOpen] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? null,
    [roles, selectedRoleId],
  );

  // Filtered Roles
  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roles.filter((role) => {
      // Search filter
      const label = getRoleLabel(role.name, t).toLowerCase();
      const desc = getRoleDescription(role, t).toLowerCase();
      const matchesSearch =
        !q ||
        role.name.toLowerCase().includes(q) ||
        label.includes(q) ||
        desc.includes(q);

      // System filter
      const matchesSystem =
        systemFilter === "all" ||
        (systemFilter === "system" && role.isSystem) ||
        (systemFilter === "custom" && !role.isSystem);

      return matchesSearch && matchesSystem;
    });
  }, [roles, search, systemFilter, t]);

  // Handlers
  const handleOpenCreate = () => {
    setCreateModalOpen(true);
  };

  const handleOpenEdit = (role: RoleDto) => {
    setSelectedRoleId(role.id);
    setEditModalOpen(true);
  };

  const handleOpenDelete = (role: RoleDto) => {
    setSelectedRoleId(role.id);
    setDeleteDialogOpen(true);
  };

  const handleOpenMatrix = (role: RoleDto) => {
    setSelectedRoleId(role.id);
    setMatrixDrawerOpen(true);
  };

  const handleCreateSubmit = async (payload: CreateRolePayload) => {
    await createRole.mutateAsync(payload);
  };

  const handleEditSubmit = async (id: string, payload: UpdateRolePayload) => {
    await updateRole.mutateAsync({ id, payload });
  };

  const handleDeleteConfirm = async (id: string, name?: string) => {
    await deleteRole.mutateAsync({ id, name });
  };

  const handleSavePermissions = async (roleId: string, permissionIds: string[]) => {
    await syncPermissions.mutateAsync({ roleId, permissionIds });
  };

  const toolbar = (
    <RoleToolbar
      search={search}
      onSearchChange={setSearch}
      systemFilter={systemFilter}
      onSystemFilterChange={setSystemFilter}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      onCreateRole={handleOpenCreate}
      onRefresh={viewMode !== "table" ? handleRefreshAll : undefined}
      isRefreshing={isRefreshingAll}
    />
  );

  const breadcrumbs = useMemo(
    () => [
      { label: t("common.breadcrumb.home"), href: "/dashboard" },
      { label: t("nav.roles") },
    ],
    [t],
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        icon={ShieldCheck}
        title={t("roles.title")}
        description={t("roles.description")}
        badge={t("roles.badge.security")}
        badgeIcon={ShieldCheck}
        breadcrumbs={breadcrumbs}
      />

      {/* KPI Bento Summary */}
      <RoleKpiSummary
        roles={roles}
        permissions={permissions}
        totalPermissionsCount={permissions.length}
        loading={rolesLoading || permsLoading}
        selectedStat={selectedStat}
        onSelectStat={handleSelectStat}
        onConfigurePermissions={handleOpenMatrix}
        onCreateRole={handleOpenCreate}
      />

      {/* Filter & Action Toolbar */}
      {viewMode !== "table" ? toolbar : null}

      {/* Roles Display (Grid or Table) */}
      {viewMode === "grid" ? (
        <RoleCardGrid
          roles={filteredRoles}
          onConfigurePermissions={handleOpenMatrix}
          onEdit={handleOpenEdit}
          onDelete={handleOpenDelete}
          loading={rolesLoading}
        />
      ) : (
        <RoleTable
          roles={filteredRoles}
          onConfigurePermissions={handleOpenMatrix}
          onEdit={handleOpenEdit}
          onDelete={handleOpenDelete}
          loading={rolesLoading}
          tableState={{
            manualFiltering: true,
            globalFilter: search,
            filterKey: systemFilter,
            fetching: isRefreshingAll,
            error: rolesError,
            onRetry: handleRefreshAll,
            toolbar,
          }}
        />
      )}

      {/* Create Role Modal */}
      <CreateRoleModal

        open={createModalOpen}

        onOpenChange={setCreateModalOpen}

        onSubmit={handleCreateSubmit}

        loading={createRole.isPending}

      />

      {/* Edit Role Modal */}
      <EditRoleModal

        open={editModalOpen}

        onOpenChange={setEditModalOpen}

        role={selectedRole}

        onSubmit={handleEditSubmit}

        loading={updateRole.isPending}

      />

      {/* Delete Role Dialog */}
      <DeleteRoleDialog

        open={deleteDialogOpen}

        onOpenChange={setDeleteDialogOpen}

        role={selectedRole}

        onConfirm={handleDeleteConfirm}

        loading={deleteRole.isPending}

      />

      {/* Permission Matrix Drawer */}
      <PermissionMatrixDrawer

        open={matrixDrawerOpen}

        onOpenChange={setMatrixDrawerOpen}

        role={selectedRole}

        allPermissions={permissions}

        onSave={handleSavePermissions}

        loading={syncPermissions.isPending}

      />
    </div>
  );
}
