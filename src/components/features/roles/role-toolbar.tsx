"use client";

import { useMemo } from "react";
import { LayoutGrid, List, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RefreshIconButton } from "@/components/ui/refresh-action";
import { SegmentedControl, type SegmentedControlOption } from "@/components/ui/segmented-control";
import { useCan } from "@/hooks/use-can";
import { useLocale } from "@/providers/locale-provider";

export interface RoleToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  systemFilter: "all" | "system" | "custom";
  onSystemFilterChange: (value: "all" | "system" | "custom") => void;
  viewMode: "grid" | "table";
  onViewModeChange: (mode: "grid" | "table") => void;
  onCreateRole: () => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export function RoleToolbar({
  search,
  onSearchChange,
  systemFilter,
  onSystemFilterChange,
  viewMode,
  onViewModeChange,
  onCreateRole,
  onRefresh,
  isRefreshing = false,
}: RoleToolbarProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const canCreate = useCan()("ROLE_CREATE");

  const viewOptions = useMemo<SegmentedControlOption<"grid" | "table">[]>(
    () => [
      {
        value: "grid",
        label: isVietnamese ? "Thẻ" : "Grid",
        icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />,
      },
      {
        value: "table",
        label: isVietnamese ? "Bảng" : "Table",
        icon: <List className="h-3.5 w-3.5" aria-hidden="true" />,
      },
    ],
    [isVietnamese],
  );

  return (
    <div className="flex flex-col gap-2 sm:gap-3 sm:flex-row sm:items-center sm:justify-between">
      {/* Hàng 1 trên Mobile: Tìm kiếm + Lọc loại vai trò */}
      <div className="flex flex-1 items-center gap-2">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            id="roles-search-input"
            name="search"
            type="text"
            aria-label={t("roles.searchPlaceholderMobile")}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t("roles.searchPlaceholderMobile")}
            className="w-full rounded-xl border border-border/40 bg-surface pl-8.5 pr-3 py-1.5 sm:py-2 text-xs sm:text-sm text-foreground shadow-[inset_2px_2px_4px_rgba(0,0,0,0.06)] focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary dark:shadow-[inset_2px_2px_4px_rgba(0,0,0,0.3)]"
          />
        </div>

        {/* Filter select */}
        <select
          id="roles-type-filter"
          name="systemFilter"
          aria-label={t("roles.table.type")}
          value={systemFilter}
          onChange={(e) =>
            onSystemFilterChange(e.target.value as "all" | "system" | "custom")
          }
          className="rounded-xl border border-border/40 bg-surface px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs sm:text-sm text-foreground shadow-[inset_2px_2px_4px_rgba(0,0,0,0.06)] focus:border-primary focus:outline-none dark:shadow-[inset_2px_2px_4px_rgba(0,0,0,0.3)] shrink-0"
        >
          <option value="all">{t("roles.filter.all")}</option>
          <option value="system">{t("roles.filter.system")}</option>
          <option value="custom">{t("roles.filter.custom")}</option>
        </select>
      </div>

      {/* Hàng 2 trên Mobile: View Mode + Tạo mới */}
      <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2">
        {/* View mode toggle */}
        <SegmentedControl<"grid" | "table">
          options={viewOptions}
          value={viewMode}
          onValueChange={onViewModeChange}
          aria-label={isVietnamese ? "Chế độ hiển thị" : "View mode"}
          size="sm"
        />

        {onRefresh ? (
          <RefreshIconButton
            onRefresh={onRefresh}
            isRefreshing={isRefreshing}
            ariaLabel={t("common.refresh")}
            title={t("common.refresh")}
            className="inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border/50 bg-surface text-muted-foreground hover:text-primary disabled:opacity-40"
            iconClassName="h-3.5 w-3.5"
          />
        ) : null}

        <div className="flex items-center gap-1.5 sm:gap-2 flex-1 sm:flex-initial justify-end">
          {/* Create Role Button */}
          {canCreate ? <Button
            variant="primary"
            onClick={onCreateRole}
            className="flex items-center justify-center gap-1 sm:gap-1.5 rounded-xl h-7 sm:h-8 text-[11px] sm:text-xs px-2.5 sm:px-3 flex-1 sm:flex-initial"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("roles.create")}</span>
            <span className="sm:hidden">{t("roles.createShort")}</span>
          </Button> : null}
        </div>
      </div>
    </div>
  );
}
