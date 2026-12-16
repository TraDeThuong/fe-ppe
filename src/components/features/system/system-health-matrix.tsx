"use client";

import { useMemo, useState } from "react";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  Search,
  Server,
  XCircle,
} from "lucide-react";
import {
  Table,
  TableContent,
  TableToolbar,
  type TableFeatureSet,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  explainProbeFailure,
  formatServiceLatencyLabel,
  getServiceImpactGuidance,
} from "@/lib/system-health-guidance";
import { useLocale } from "@/providers/locale-provider";
import type { ServiceHealthItem, SystemHealthReport } from "@/types";
import {
  ServiceDiagnosticDrawer,
  countHealthServices,
  filterHealthServices,
  getLocalizedServiceName,
  healthSearchPlaceholder,
  resolveHealthFilter,
  useControllableState,
  useSupportReportCopy,
  type SystemHealthFilter,
} from "./system-health-shared";

export interface SystemHealthMatrixProps {
  healthReport?: SystemHealthReport;
  /** Dùng cho nút "Thử lại" khi bảng lỗi; làm mới thường ngày dùng nút "Làm mới" ở PageHeader. */
  onRefresh: () => void;
  isRefreshing?: boolean;
  variant?: "soft" | "sculpted";
  /** Hiện mã/endpoint và hành động quản trị trong ngăn kéo chẩn đoán. */
  isAdmin?: boolean;
  /** Bộ lọc & tìm kiếm dùng chung với chế độ Thẻ (tùy chọn — không truyền thì tự quản lý). */
  filter?: SystemHealthFilter;
  onFilterChange?: (filter: SystemHealthFilter) => void;
  search?: string;
  onSearchChange?: (search: string) => void;
}

const DRAWER_STATUS_LABEL_KEY: Record<ServiceHealthItem["status"], string> = {
  HEALTHY: "dashboard.systemCard.statusOk",
  DEGRADED: "dashboard.systemCard.statusSlow",
  DOWN: "dashboard.systemCard.statusDown",
};

export function SystemHealthMatrix({
  healthReport,
  onRefresh,
  isRefreshing = false,
  variant = "soft",
  isAdmin = false,
  filter: filterProp,
  onFilterChange,
  search: searchProp,
  onSearchChange,
}: SystemHealthMatrixProps) {
  const { t, locale } = useLocale();

  const rawServices = useMemo(() => healthReport?.services ?? [], [healthReport?.services]);

  // Bộ lọc dùng chung với chế độ Thẻ
  const [search, setSearch] = useControllableState<string>(searchProp, onSearchChange, "");
  const [rawFilter, setTypeFilter] = useControllableState<SystemHealthFilter>(
    filterProp,
    onFilterChange,
    "ALL",
  );
  const counts = useMemo(() => countHealthServices(rawServices), [rawServices]);
  const typeFilter = resolveHealthFilter(rawFilter, counts);
  const [sorting, setSorting] = useState<SortingState>([
    { id: "status", desc: false },
  ]);

  const filteredServices = useMemo(
    () => filterHealthServices(rawServices, typeFilter, search),
    [rawServices, typeFilter, search],
  );

  // Bấm một dòng để mở ngăn kéo chẩn đoán (giống chế độ Thẻ)
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const selectedService = useMemo(
    () =>
      selectedCode
        ? rawServices.find((svc) => svc.serviceCode === selectedCode) ?? null
        : null,
    [rawServices, selectedCode],
  );
  const selectedGuidance = useMemo(
    () =>
      selectedService
        ? getServiceImpactGuidance(selectedService, { isAdmin, locale })
        : null,
    [selectedService, isAdmin, locale],
  );
  const { copied: copiedReport, copy: copySupportReport } = useSupportReportCopy(healthReport);
  const isDrawerOpen = Boolean(selectedService && selectedGuidance);

  const getStatusBadge = (status: "HEALTHY" | "DEGRADED" | "DOWN") => {
    switch (status) {
      case "HEALTHY":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 text-xs font-semibold text-success shadow-[0_0_8px_rgba(34,197,94,0.15)]">
            <CheckCircle2 className="h-3 w-3" />
            {t("system.health.statusHealthy")}
          </span>
        );
      case "DEGRADED":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-0.5 text-xs font-semibold text-warning">
            <Clock className="h-3 w-3" />
            {t("system.health.statusDegraded")}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-danger/30 bg-danger/10 px-2.5 py-0.5 text-xs font-semibold text-danger">
            <XCircle className="h-3 w-3" />
            {t("system.health.statusDown")}
          </span>
        );
    }
  };

  const columns = useMemo<ColumnDef<TableFeatureSet, ServiceHealthItem, any>[]>(() => {
    return [
      {
        id: "name",
        accessorKey: "name",
        header: t("system.health.tableService"),
        cell: ({ row }) => {
          const svc = row.original;
          return (
            <div className="flex items-center gap-2.5 py-1">
              <span
                className={`h-2.5 w-2.5 rounded-full shrink-0 ${svc.status === "HEALTHY"
                    ? "bg-success animate-pulse"
                    : svc.status === "DEGRADED"
                      ? "bg-warning"
                      : "bg-danger"
                  }`}
              />
              <span className="font-semibold text-foreground text-xs sm:text-sm">
                {getLocalizedServiceName(svc, locale)}
              </span>
            </div>
          );
        },

      },
      {
        id: "type",
        accessorKey: "type",
        header: t("system.health.category"),
        cell: ({ row }) => {
          const isInfra = row.original.type === "INFRASTRUCTURE";
          return (
            <span
              className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${isInfra
                  ? "border-primary/25 bg-primary/10 text-primary"
                  : "border-border/50 bg-background/70 text-foreground dark:bg-black/30"
                }`}
            >
              {isInfra ? t("system.health.typeInfra") : t("system.health.typeService")}
            </span>
          );
        },

      },
      {
        id: "serviceCode",
        accessorKey: "serviceCode",
        header: t("system.health.tableCode"),
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-primary">
            {row.original.serviceCode}
          </span>
        ),

      },
      {
        id: "port",
        accessorKey: "port",
        header: t("system.health.tablePort"),
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">
            :{row.original.port}
          </span>
        ),

      },
      {
        id: "status",
        accessorKey: "status",
        sortFn: (left, right) => {
          const rank = { DOWN: 1, DEGRADED: 2, HEALTHY: 3 };
          return rank[left.original.status] - rank[right.original.status];
        },
        header: t("system.health.tableStatus"),
        cell: ({ row }) => {
          const svc = row.original;
          return (
            <div className="space-y-1">
              {getStatusBadge(svc.status)}
              {svc.status !== "HEALTHY" && (
                <>
                  <p className="max-w-[240px] text-[11px] leading-snug text-muted-foreground">
                    {explainProbeFailure(svc, locale)}
                  </p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                    {t("dashboard.systemCard.showFixGuide")}
                    <ArrowRight className="h-3 w-3" />
                  </span>
                </>
              )}
            </div>
          );
        },

      },
      {
        id: "latencyMs",
        accessorKey: "latencyMs",
        header: t("system.health.tableLatency"),
        cell: ({ row }) => {
          const svc = row.original;
          const lat = svc.latencyMs;
          const isDown = svc.status === "DOWN";
          return (
            <div className="flex items-center gap-1.5 font-mono text-xs">
              <Activity
                className={`h-3.5 w-3.5 ${
                  isDown
                    ? "text-danger"
                    : lat < 300
                      ? "text-success"
                      : lat < 800
                        ? "text-warning"
                        : "text-danger"
                }`}
              />
              <span
                className={
                  isDown
                    ? "font-semibold text-danger"
                    : lat < 300
                      ? "text-foreground font-semibold"
                      : lat < 800
                        ? "text-warning font-semibold"
                        : "text-danger font-semibold"
                }
              >
                {isDown ? formatServiceLatencyLabel(svc) : `${lat} ms`}
              </span>
            </div>
          );
        },

      },
      {
        id: "uptime",
        accessorKey: "uptime",
        header: t("system.health.tableUptime"),
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">
            {row.original.uptime || "—"}
          </span>
        ),

      },
    ];
  }, [t, locale]);

  return (
    <div className="space-y-4">
      {/* Header & Diagnostics Control */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10 text-primary dark:bg-primary/15">
            <Server className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-foreground">
              {t("system.health.title")}
            </h3>
            <p className="text-xs text-muted-foreground hidden sm:block">
              {t("system.health.description")}
            </p>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input

            type="text"

            value={search}

            onChange={(e) => setSearch(e.target.value)}

            placeholder={healthSearchPlaceholder(locale)}

            className="w-full rounded-xl border border-border/40 bg-surface pl-9 pr-3 py-1.5 text-xs text-foreground shadow-[inset_1px_1px_2px_rgba(0,0,0,0.06)] focus:border-primary focus:outline-none dark:border-black/50 dark:bg-card/70"

          />
        </div>

        {/* Type Filter Pills */}
        <div className="flex items-center gap-1.5 shrink-0 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
          <Button

            type="button"

            variant={typeFilter === "ALL" ? "primary" : "outline"}

            size="sm"

            onClick={() => setTypeFilter("ALL")}

            className="h-8 text-xs rounded-xl px-2.5"

          >
            {t("system.health.filterAll", { count: counts.all })}
          </Button>
          <Button

            type="button"

            variant={typeFilter === "SERVICE" ? "primary" : "outline"}

            size="sm"

            onClick={() => setTypeFilter("SERVICE")}

            className="h-8 text-xs rounded-xl px-2.5"

          >
            {t("system.health.filterServices", {
              count: counts.service,
            })}
          </Button>
          <Button

            type="button"

            variant={typeFilter === "INFRASTRUCTURE" ? "primary" : "outline"}

            size="sm"

            onClick={() => setTypeFilter("INFRASTRUCTURE")}

            className="h-8 text-xs rounded-xl px-2.5"

          >
            {t("system.health.filterInfra", {
              count: counts.infra,
            })}
          </Button>
          {counts.issues > 0 && (
            <Button
              type="button"
              variant={typeFilter === "ISSUES" ? "primary" : "outline"}
              size="sm"
              onClick={() => setTypeFilter("ISSUES")}
              className={`h-8 text-xs rounded-xl px-2.5 ${typeFilter === "ISSUES" ? "" : "text-danger"}`}
            >
              {t("dashboard.systemCard.filterIssues")} ({counts.issues})
            </Button>
          )}
        </div>
      </div>

      {/* Bảng + ngăn kéo chẩn đoán (mở khi bấm vào một dòng) */}
      <div
        className={
          isDrawerOpen ? "grid grid-cols-1 gap-3.5 xl:grid-cols-12 xl:items-start" : "block"
        }
      >
        <div className={isDrawerOpen ? "min-w-0 xl:col-span-7" : ""}>
          <Table
            surface="embedded"
            fetching={isRefreshing}
            onRetry={onRefresh}
            data={filteredServices}
            features={{
              pagination: false,
              globalFilter: false,
              rowSelection: false
            }}
            columns={columns}
            variant={variant}
            sorting={sorting}
            onSortingChange={setSorting}
            emptyMessage={t("system.health.noServices")}
            getRowId={(row) => row.serviceCode}
            onRowClick={(row: { original: ServiceHealthItem }) =>
              setSelectedCode((prev) =>
                prev === row.original.serviceCode ? null : row.original.serviceCode,
              )
            }
            getRowClassName={(row: ServiceHealthItem) =>
              row.serviceCode === selectedCode
                ? "bg-primary/[0.08] dark:bg-primary/[0.14] shadow-[inset_4px_0_0_var(--primary)]"
                : ""
            }
          >
            <TableToolbar showSearch={false} />
            <TableContent />
          </Table>
        </div>

        {selectedService && selectedGuidance && (
          <ServiceDiagnosticDrawer
            service={selectedService}
            guidance={selectedGuidance}
            statusLabel={t(DRAWER_STATUS_LABEL_KEY[selectedService.status])}
            isAdmin={isAdmin}
            canCopyReport={Boolean(healthReport)}
            copiedReport={copiedReport}
            onCopyReport={() => void copySupportReport()}
            onClose={() => setSelectedCode(null)}
            className="xl:col-span-5"
          />
        )}
      </div>
    </div>
  );
}
