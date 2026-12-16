"use client";

import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertTriangle,
  Eye,
  Pencil,
  Play,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableContent,
  TableRowActions,
  type TableFeatureSet,
  type TableRowAction,
} from "@/components/ui/table";
import {
  calculateNextRun,
  detectCronConflicts,
  getCronJobDescription,
  getCronScheduleLabel,
} from "@/lib/cron";
import { useLocale } from "@/providers/locale-provider";
import type { CronJobItem } from "@/types/cron.types";
import {
  CronLastRunBadge,
  getCronJobCategoryMeta,
  type CronJobListProps,
} from "./cron-job-presentation";

export type CronJobTableProps = CronJobListProps;

export function CronJobTable({
  jobs,
  allJobs = jobs,
  recentExecutions = {},
  loading,
  fetching,
  error,
  filtered,
  canManage,
  blockedJobs,
  actionPending,
  onRetry,
  onTrigger,
  onToggle,
  onEdit,
  onViewDetail,
  onResetFilters,
}: CronJobTableProps) {
  const { t, locale } = useLocale();

  const columns = useMemo<ColumnDef<TableFeatureSet, CronJobItem, unknown>[]>(
    () => [
      {
        id: "name",
        accessorKey: "name",
        header: t("cron.table.job"),
        cell: ({ row }) => {
          const job = row.original;
          const { Icon } = getCronJobCategoryMeta(job.name);
          const blocked = blockedJobs.has(job.name);

          return (
            <div className="flex items-start gap-3 py-1 min-w-36 max-w-[230px]">
              <span
                aria-hidden="true"
                className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary shadow-[inset_1px_1px_2px_rgba(0,0,0,0.08)] dark:bg-primary/15 dark:shadow-[inset_1px_1px_2px_rgba(0,0,0,0.35)]"
              >
                <Icon className="size-4" />
              </span>

              <div className="min-w-0 space-y-1">
                <button
                  type="button"
                  onClick={() => onViewDetail?.(job)}
                  className="font-semibold text-foreground text-sm hover:text-primary transition-colors text-left leading-snug"
                >
                  {t(`cron.jobs.${job.name}`)}
                </button>
                <p className="font-mono text-[11px] text-primary font-medium truncate">
                  {job.name}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground line-clamp-2">
                  {getCronJobDescription(job, t)}
                </p>
                {blocked && (
                  <Badge variant="warning" size="sm" className="mt-1">
                    {t("cron.refreshRequired")}
                  </Badge>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: "cron",
        accessorKey: "cron",
        header: t("cron.table.expression"),
        meta: {
          headerClassName: "hidden 2xl:table-cell",
          cellClassName: "hidden 2xl:table-cell",
        },
        cell: ({ row }) => (
          <code className="inline-block font-mono text-xs font-semibold text-foreground whitespace-nowrap rounded-lg border border-border/40 bg-muted/50 px-2.5 py-1">
            {row.original.cron}
          </code>
        ),
      },
      {
        id: "schedule",
        header: t("cron.table.schedule"),
        cell: ({ row }) => {
          const job = row.original;
          const conflict = detectCronConflicts(job.name, allJobs, t);
          return (
            <div className="space-y-1 py-1 max-w-[190px]">
              <div className="text-xs sm:text-sm text-foreground font-medium leading-snug">
                {getCronScheduleLabel(job, t)}
              </div>
              <code className="inline-block 2xl:hidden font-mono text-[11px] font-semibold text-muted-foreground rounded border border-border/40 bg-muted/40 px-1.5 py-0.5">
                {job.cron}
              </code>
              {conflict.hasConflict && (
                <div
                  title={conflict.description}
                  className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
                >
                  <AlertTriangle className="size-3" aria-hidden="true" />
                  <span>{t("cron.conflictBadge")}</span>
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: "nextRun",
        header: t("cron.table.nextRun"),
        cell: ({ row }) => {
          const job = row.original;
          const calculation = calculateNextRun(job, new Date(), locale);

          if (calculation.isPaused) {
            return (
              <Badge variant="outline" size="sm" className="text-muted-foreground whitespace-nowrap">
                {calculation.formatted}
              </Badge>
            );
          }

          return (
            <div className="space-y-0.5 py-1 whitespace-nowrap text-xs">
              <div className="font-medium text-foreground">
                {calculation.formatted}
              </div>
              <div className="text-[11px] text-primary font-semibold">
                {calculation.relativeTime}
              </div>
            </div>
          );
        },
      },
      {
        id: "lastRun",
        header: t("cron.table.lastRun"),
        meta: {
          headerClassName: "hidden 2xl:table-cell",
          cellClassName: "hidden 2xl:table-cell",
        },
        cell: ({ row }) => (
          <CronLastRunBadge
            execution={recentExecutions[row.original.name]}
            t={t}
            locale={locale}
          />
        ),
      },
      {
        id: "isEnabled",
        accessorKey: "isEnabled",
        header: t("cron.table.status"),
        cell: ({ row }) => {
          const job = row.original;
          const isEnabled = job.isEnabled;
          const actionDisabled =
            fetching || actionPending || Boolean(error) || blockedJobs.has(job.name);

          if (!canManage) {
            return (
              <Badge
                variant={isEnabled ? "success" : "outline"}
                indicator="dot"
                className="whitespace-nowrap"
              >
                {t(isEnabled ? "cron.enabled" : "cron.disabled")}
              </Badge>
            );
          }

          const toggleLabel = `${t(isEnabled ? "cron.disable" : "cron.enable")}: ${job.name}`;

          return (
            <button
              type="button"
              role="switch"
              aria-checked={isEnabled}
              aria-label={toggleLabel}
              title={t(isEnabled ? "cron.disable" : "cron.enable")}
              disabled={actionDisabled}
              onClick={(event) => {
                event.stopPropagation();
                onToggle(job);
              }}
              className={`group/toggle inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
                isEnabled
                  ? "border-emerald-500/35 bg-emerald-500/[0.08] text-emerald-700 shadow-[3px_3px_7px_var(--shadow-dark),-3px_-3px_7px_var(--shadow-light)] hover:border-emerald-500/60 hover:bg-emerald-500/[0.14] dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400"
                  : "border-border/60 bg-background text-muted-foreground shadow-[3px_3px_7px_var(--shadow-dark),-3px_-3px_7px_var(--shadow-light)] hover:border-primary/40 hover:text-foreground dark:border-white/10"
              }`}
            >
              <span
                aria-hidden="true"
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                  isEnabled
                    ? "bg-emerald-500 shadow-[inset_1px_1px_3px_rgba(0,0,0,0.2)]"
                    : "bg-muted/80 shadow-[inset_2px_2px_4px_var(--shadow-dark),inset_-2px_-2px_4px_var(--shadow-light)]"
                }`}
              >
                <span
                  className={`inline-block size-3 rounded-full transition-transform duration-200 ${
                    isEnabled
                      ? "translate-x-3 bg-white shadow-sm"
                      : "translate-x-0 bg-muted-foreground/60"
                  }`}
                />
              </span>
              <span>{t(isEnabled ? "cron.enabled" : "cron.disabled")}</span>
            </button>
          );
        },
      },
      {
        id: "actions",
        header: t("cron.table.actions"),
        enableSorting: false,
        meta: { stickyRight: true },
        cell: ({ row }) => {
          const job = row.original;
          const isActionDisabled = (item: CronJobItem) =>
            fetching || Boolean(actionPending) || Boolean(error) || blockedJobs.has(item.name);

          const actions: TableRowAction<CronJobItem>[] = [
            {
              id: "view-detail",
              label: t("cron.table.viewDetail"),
              icon: <Eye className="size-3.5" aria-hidden="true" />,
              hidden: !onViewDetail,
              onClick: (item) => onViewDetail?.(item),
            },
            {
              id: "edit",
              label: t("cron.edit.action"),
              icon: <Pencil className="size-3.5" aria-hidden="true" />,
              hidden: !canManage,
              disabled: isActionDisabled,
              onClick: onEdit,
            },
            {
              id: "run-now",
              label: t("cron.runNow"),
              icon: <Play className="size-3.5" aria-hidden="true" />,
              variant: "primary",
              hidden: !canManage,
              disabled: isActionDisabled,
              onClick: (item) => onTrigger(item),
            },
          ];

          return (
            <div className="flex justify-end">
              <TableRowActions
                row={row}
                actions={actions}
                label={`${t("cron.table.actions")}: ${job.name}`}
              />
            </div>
          );
        },
      },
    ],
    [
      t,
      locale,
      allJobs,
      recentExecutions,
      canManage,
      fetching,
      error,
      blockedJobs,
      actionPending,
      onTrigger,
      onToggle,
      onEdit,
      onViewDetail,
    ]
  );

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/60 bg-surface/95 shadow-[6px_6px_14px_var(--shadow-dark),-6px_-6px_14px_var(--shadow-light)] dark:border-white/10 dark:bg-card/95">
      {/* Specular Rim Highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-[2px] bg-gradient-to-r from-transparent via-primary/30 to-transparent"
      />

      <Table<CronJobItem>
        data={jobs}
        columns={columns}
        getRowId={(job) => job.name}
        onRowClick={onViewDetail ? (row) => onViewDetail(row.original) : undefined}
        loading={loading}
        fetching={fetching}
        error={error}
        onRetry={onRetry}
        emptyMessage={t(filtered ? "cron.noResults" : "cron.empty")}
        features={{
          pagination: false,
          rowSelection: false,
          globalFilter: false,
          columnFilters: false,
          columnVisibility: false,
          sorting: false,
          editing: false,
        }}
      >
        <TableContent skeletonRows={5} />
      </Table>

      {!loading && jobs.length === 0 && filtered && onResetFilters && (
        <div className="flex justify-center pb-6 pt-2">
          <Button
            size="sm"
            variant="outline"
            onClick={onResetFilters}
            className="gap-1.5 rounded-xl text-xs font-semibold shadow-sm"
          >
            <RotateCcw className="size-3.5" />
            {t("cron.resetFilters")}
          </Button>
        </div>
      )}
    </div>
  );
}
