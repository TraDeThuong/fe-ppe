"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Download,
  Eye,
  History,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { incidentKeys } from "@/hooks/incidents/incident.query-keys";
import { useEvidenceIntegrity } from "@/hooks/incidents/use-evidence-integrity";
import { useEvidenceAccessLogs } from "@/hooks/incidents/use-evidences";
import { useLocale } from "@/providers/locale-provider";
import {
  EVIDENCE_ACCESS_ACTION,
  type EvidenceAccessAction,
  type EvidenceAccessLogItem,
} from "@/types";

export type EvidenceAccessActionFilter = "ALL" | EvidenceAccessAction;

const ACTION_FILTERS: readonly EvidenceAccessActionFilter[] = [
  "ALL",
  EVIDENCE_ACCESS_ACTION.VIEW,
  EVIDENCE_ACCESS_ACTION.DOWNLOAD,
  EVIDENCE_ACCESS_ACTION.VERIFY,
  EVIDENCE_ACCESS_ACTION.DELETE,
];

export function formatUserAgentSummary(userAgent?: string | null): string {
  const ua = (userAgent || "").trim();
  if (!ua) return "";
  if (/Edg\//i.test(ua)) return "Edge";
  if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) return "Chrome";
  if (/Firefox\//i.test(ua)) return "Firefox";
  if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) return "Safari";
  if (/python|httpx|aiohttp|axios/i.test(ua)) return "Service / API";
  return ua.length > 36 ? `${ua.slice(0, 33)}…` : ua;
}

export function getEvidenceAccessActionMeta(
  action: string,
  isVietnamese: boolean,
) {
  switch (action) {
    case EVIDENCE_ACCESS_ACTION.VIEW:
      return {
        label: isVietnamese ? "Xem" : "View",
        badgeClass:
          "border-sky-500/35 bg-sky-500/10 text-sky-600 dark:text-sky-400",
        Icon: Eye,
      };
    case EVIDENCE_ACCESS_ACTION.DOWNLOAD:
      return {
        label: isVietnamese ? "Tải xuống" : "Download",
        badgeClass:
          "border-primary/35 bg-primary/10 text-primary",
        Icon: Download,
      };
    case EVIDENCE_ACCESS_ACTION.VERIFY:
      return {
        label: isVietnamese ? "Giám định" : "Verify",
        badgeClass:
          "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
        Icon: ShieldCheck,
      };
    case EVIDENCE_ACCESS_ACTION.DELETE:
      return {
        label: isVietnamese ? "Xóa" : "Delete",
        badgeClass:
          "border-danger/35 bg-danger/10 text-danger",
        Icon: Trash2,
      };
    default:
      return {
        label: action,
        badgeClass: "border-border/50 bg-muted/40 text-muted-foreground",
        Icon: History,
      };
  }
}

export interface EvidenceAccessLogsPanelProps {
  evidenceId?: string | null;
  enabled?: boolean;
  compact?: boolean;
  className?: string;
}

export function EvidenceAccessLogsPanel({
  evidenceId,
  enabled = true,
  compact = false,
  className = "",
}: EvidenceAccessLogsPanelProps) {
  const { locale } = useLocale();
  const isVi = locale === "vi-VN";
  const queryClient = useQueryClient();
  const [actionFilter, setActionFilter] =
    useState<EvidenceAccessActionFilter>("ALL");

  const activeId = evidenceId?.trim() || "";
  const queryParams =
    actionFilter === "ALL"
      ? { limit: 20 }
      : { limit: 20, action: actionFilter };

  const { data, isLoading, isFetching, isError, refetch } =
    useEvidenceAccessLogs(activeId, queryParams, enabled && Boolean(activeId));

  // Auto-refresh Chain-of-Custody logs whenever SHA-256 verification runs anywhere in-app
  const integrityQuery = useEvidenceIntegrity(activeId, false);
  const lastIntegrityUpdatedAtRef = useRef(integrityQuery.dataUpdatedAt);
  useEffect(() => {
    if (!activeId) {
      lastIntegrityUpdatedAtRef.current = 0;
      return;
    }
    if (
      integrityQuery.dataUpdatedAt > 0 &&
      integrityQuery.dataUpdatedAt !== lastIntegrityUpdatedAtRef.current
    ) {
      lastIntegrityUpdatedAtRef.current = integrityQuery.dataUpdatedAt;
      void queryClient.invalidateQueries({
        queryKey: incidentKeys.evidenceAccessLogs(activeId),
      });
    }
  }, [activeId, integrityQuery.dataUpdatedAt, queryClient]);

  if (!activeId) {
    return (
      <div
        className={`rounded-xl border border-dashed border-border/50 p-3 text-xs text-muted-foreground ${className}`}
      >
        {isVi
          ? "Tệp này chưa có bản ghi bằng chứng trong cơ sở dữ liệu."
          : "No database evidence record is attached to this preview."}
      </div>
    );
  }

  const logs: EvidenceAccessLogItem[] = data?.items ?? [];

  return (
    <div
      data-testid="evidence-access-logs-panel"
      className={`space-y-2.5 ${className}`}
    >
      {/* Header & Refresh */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <History className="h-3.5 w-3.5 text-primary" />
          <span className="text-xs font-bold text-foreground">
            {isVi
              ? "Nhật ký Truy cập (Chain of Custody)"
              : "Evidence Access Logs (Chain of Custody)"}
          </span>
        </div>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="h-6 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
          title={isVi ? "Làm mới nhật ký" : "Refresh access logs"}
        >
          <RefreshCw
            className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`}
          />
          <span>{isVi ? "Làm mới" : "Refresh"}</span>
        </Button>
      </div>

      {/* Action Filter Pills */}
      <div
        role="group"
        aria-label={isVi ? "Lọc thao tác bằng chứng" : "Filter evidence actions"}
        className="flex flex-wrap items-center gap-1"
      >
        {ACTION_FILTERS.map((action) => {
          const active = actionFilter === action;
          const label =
            action === "ALL"
              ? isVi
                ? "Tất cả"
                : "All"
              : getEvidenceAccessActionMeta(action, isVi).label;
          return (
            <button
              key={action}
              type="button"
              aria-pressed={active}
              onClick={() => setActionFilter(action)}
              className={`cursor-pointer rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                active
                  ? "border-primary/50 bg-primary/15 text-primary"
                  : "border-border/40 bg-background/70 text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Logs Content */}
      {isLoading ? (
        <div className="flex items-center gap-2 rounded-xl border border-border/30 bg-background/50 p-3 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
          <span>
            {isVi ? "Đang tải nhật ký truy cập..." : "Loading access logs..."}
          </span>
        </div>
      ) : isError ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-danger/30 bg-danger/10 p-2.5 text-xs text-danger">
          <span>
            {isVi
              ? "Không thể tải nhật ký truy cập bằng chứng."
              : "Failed to load evidence access logs."}
          </span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="font-semibold underline"
          >
            {isVi ? "Thử lại" : "Retry"}
          </button>
        </div>
      ) : logs.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/40 p-3 text-center text-[11px] text-muted-foreground">
          {isVi
            ? "Chưa có nhật ký truy cập nào phù hợp."
            : "No matching evidence access logs."}
        </p>
      ) : (
        <ul
          className={`space-y-1.5 overflow-y-auto pr-0.5 ${
            compact ? "max-h-52" : "max-h-64"
          }`}
        >
          {logs.map((log) => {
            const meta = getEvidenceAccessActionMeta(log.action, isVi);
            const ActionIcon = meta.Icon;
            const actorName =
              log.userName ||
              (log.userId
                ? `#${log.userId.slice(0, 8)}`
                : isVi
                  ? "Hệ thống"
                  : "System");
            const uaSummary = formatUserAgentSummary(log.userAgent);
            const networkSummary = [log.ipAddress, uaSummary]
              .filter(Boolean)
              .join(" · ");

            return (
              <li
                key={log.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-border/35 bg-background/80 px-2.5 py-2 text-[11px]"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${meta.badgeClass}`}
                    >
                      <ActionIcon className="h-2.5 w-2.5" />
                      <span>{meta.label}</span>
                    </span>
                    <span className="truncate font-semibold text-foreground">
                      {actorName}
                    </span>
                    {log.userRole && (
                      <span className="rounded bg-muted/60 px-1.5 py-px font-mono text-[9.5px] font-medium text-muted-foreground">
                        {log.userRole}
                      </span>
                    )}
                  </div>

                  {networkSummary && (
                    <p
                      title={log.userAgent || undefined}
                      className="truncate font-mono text-[10px] text-muted-foreground"
                    >
                      {networkSummary}
                    </p>
                  )}
                </div>

                <time
                  dateTime={log.accessedAt}
                  className="shrink-0 font-mono text-[10px] text-muted-foreground"
                >
                  {new Date(log.accessedAt).toLocaleString(locale)}
                </time>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
