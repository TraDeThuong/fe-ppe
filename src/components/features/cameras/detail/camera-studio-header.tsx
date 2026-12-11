"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Building2,
  Camera,
  Cpu,
  Edit2,
  Images,
  Layers,
  Radio,
  Server,
  Terminal,
  Trash2,
} from "lucide-react";
import { NM } from "@/components/features/ai-test/nm-styles";
import { ConsoleRefreshButton } from "@/components/ui/refresh-action";
import { useLocale } from "@/providers/locale-provider";
import { CameraStatusBadge } from "../camera-status-badge";
import type { ModelInfo } from "@/types/ai-test.types";
import type { CameraItem } from "@/types";

export type CameraStudioTab = "live" | "incidents" | "device";

export interface CameraStudioHeaderProps {
  camera: CameraItem;
  siteName?: string;
  activeTab: CameraStudioTab;
  onTabChange: (tab: CameraStudioTab) => void;
  engineOnline: boolean;
  engineError: string | null;
  liveStatus?: string;
  dispatchEnabled?: boolean | null;
  models: ModelInfo[];
  activeModelName: string;
  incidentsCount: number;
  isRefreshing: boolean;
  canManage: boolean;
  canDelete?: boolean;
  onRefreshAll: () => void;
  onOpenPing: () => void;
  onOpenEdit: () => void;
  onOpenDelete?: () => void;
}

export function CameraStudioHeader({
  camera,
  siteName,
  activeTab,
  onTabChange,
  engineOnline,
  engineError,
  liveStatus,
  dispatchEnabled,
  models,
  activeModelName,
  incidentsCount,
  isRefreshing,
  canManage,
  canDelete = false,
  onRefreshAll,
  onOpenPing,
  onOpenEdit,
  onOpenDelete,
}: CameraStudioHeaderProps) {
  const { locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const isDbOnline = camera.status === "ONLINE";
  const isLiveRunning = liveStatus === "running";

  const tabItems: {
    value: CameraStudioTab;
    index: string;
    label: string;
    caption: string;
    icon: React.ReactNode;
    badge?: string;
    useAccent?: boolean;
  }[] = [
    {
      value: "live",
      index: "01",
      label: "Live AI Monitor",
      caption: isVietnamese
        ? "Luồng MJPEG & Telemetry thời gian thực"
        : "Real-time MJPEG & Telemetry",
      icon: <Radio className="size-4" />,
      badge: isLiveRunning ? "LIVE" : "IDLE",
      useAccent: isLiveRunning,
    },
    {
      value: "incidents",
      index: "02",
      label: isVietnamese ? "Sự Cố & Bằng Chứng" : "Incidents & Evidence",
      caption: isVietnamese
        ? "Phân trang sự cố DB & Ảnh Before / After"
        : "Paginated Incidents & Before / After Snapshots",
      icon: <Images className="size-4" />,
      badge: incidentsCount > 0 ? String(incidentsCount) : undefined,
      useAccent: true,
    },
    {
      value: "device",
      index: "03",
      label: isVietnamese ? "Thiết Bị & Chẩn Đoán" : "Device & Diagnostics",
      caption: isVietnamese
        ? "Hồ sơ phần cứng, Ping & Cấu hình DB"
        : "Hardware Profile, Ping & DB Config",
      icon: <Cpu className="size-4" />,
      badge: camera.status,
      useAccent: !isDbOnline,
    },
  ];

  return (
    <section
      aria-label="Camera Live Studio Header"
      className={`relative overflow-hidden rounded-[24px] p-4 sm:rounded-[30px] sm:p-6 lg:p-7 transition-all duration-300 ${NM.chassis}`}
    >
      <div className="pointer-events-none absolute inset-x-10 top-0 h-[1px] bg-gradient-to-r from-transparent via-primary/40 to-transparent" />

      <div className="relative space-y-6">
        {/* Layer 1: Breadcrumb + Identity (Left) & Model Pod + Actions (Right) */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <Link
              href="/cameras"
              title={isVietnamese ? "Quay lại danh sách Camera" : "Back to Camera Fleet"}
              aria-label={isVietnamese ? "Quay lại danh sách Camera" : "Back to Camera Fleet"}
              className={`mt-1 flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-2xl text-foreground hover:text-primary ${NM.tactileBtn}`}
            >
              <ArrowLeft className="size-5" />
            </Link>

            <div
              className={`relative hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl sm:flex ${NM.extruded}`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent text-primary-foreground shadow-md">
                <Camera className="size-5" />
              </div>
              <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-background shadow-sm">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isLiveRunning
                      ? "animate-pulse bg-accent shadow-[0_0_8px_hsl(var(--accent))]"
                      : engineOnline
                        ? "bg-primary shadow-[0_0_8px_hsl(var(--primary))]"
                        : "bg-muted-foreground/50"
                  }`}
                />
              </span>
            </div>

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-primary/15 px-2.5 py-0.5 font-mono text-xs font-extrabold text-primary">
                  {camera.code}
                </span>
                <h1 className="line-clamp-2 sm:truncate text-lg sm:text-2xl font-extrabold tracking-tight text-foreground">
                  {camera.name}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <Building2 className="size-3.5 text-primary" />
                  {siteName ||
                    camera.siteName ||
                    (isVietnamese ? "Chưa gán công trường" : "Unassigned site")}
                </span>
                {camera.zoneName && (
                  <span className="inline-flex items-center gap-1">
                    <Layers className="size-3.5 text-accent" />
                    {camera.zoneName}
                  </span>
                )}

                <CameraStatusBadge status={camera.status} />

                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                    engineOnline ? "text-primary" : "text-accent"
                  } ${NM.recessed}`}
                >
                  <Terminal className="size-3 text-accent" />
                  {engineOnline ? "AI Engine Online" : "AI Engine Offline"}
                </span>

                {typeof dispatchEnabled === "boolean" && (
                  <span
                    data-testid="studio-dispatch-mode-badge"
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-0.5 text-[11px] font-extrabold ${
                      dispatchEnabled
                        ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "border border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {dispatchEnabled
                      ? "Production 24/7 (Auto-Incident)"
                      : isVietnamese
                        ? "Sandbox (Test · Không lưu sự cố)"
                        : "Sandbox (Test · No DB Incidents)"}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right cluster: Active Model Pod + Ping + Edit + Refresh */}
          <div className="flex flex-wrap items-center gap-3 self-start lg:self-center">
            <div className={`flex items-center gap-3 rounded-2xl px-4 py-2.5 ${NM.extruded}`}>
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${NM.recessed}`}
              >
                <Server className="size-4 text-accent" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Model AI
                  </span>
                  <span className="rounded-full bg-accent/15 px-1.5 text-[10px] font-extrabold text-accent">
                    {models.length}
                  </span>
                </div>
                <div className="max-w-[140px] truncate text-sm font-extrabold text-foreground">
                  {activeModelName}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenPing}
              title={
                canManage
                  ? isVietnamese
                    ? "Kiểm tra kết nối mạng Camera (Ping)"
                    : "Check Camera Network (Ping)"
                  : isVietnamese
                    ? "Xem nhật ký kết nối Camera"
                    : "View Camera Health Logs"
              }
              aria-label={
                canManage
                  ? isVietnamese
                    ? "Kiểm tra kết nối mạng Camera (Ping)"
                    : "Check Camera Network (Ping)"
                  : isVietnamese
                    ? "Xem nhật ký kết nối Camera"
                    : "View Camera Health Logs"
              }
              className={`inline-flex h-11 sm:h-12 items-center gap-2 rounded-2xl px-3.5 text-xs font-bold text-primary ${NM.tactileBtn}`}
            >
              <Activity className="size-4" />
              <span className="hidden sm:inline">
                {canManage ? "Ping" : isVietnamese ? "Nhật ký mạng" : "Health"}
              </span>
            </button>

            {canManage && (
              <button
                type="button"
                onClick={onOpenEdit}
                title={isVietnamese ? "Chỉnh sửa thông tin Camera" : "Edit Camera Details"}
                aria-label={isVietnamese ? "Chỉnh sửa thông tin Camera" : "Edit Camera Details"}
                className={`inline-flex h-11 sm:h-12 items-center gap-2 rounded-2xl px-3.5 text-xs font-bold text-foreground hover:text-primary ${NM.tactileBtn}`}
              >
                <Edit2 className="size-4" />
                <span className="hidden sm:inline">{isVietnamese ? "Sửa" : "Edit"}</span>
              </button>
            )}

            {canDelete && onOpenDelete && (
              <button
                type="button"
                onClick={onOpenDelete}
                title={isVietnamese ? "Xóa Camera" : "Delete Camera"}
                aria-label={isVietnamese ? "Xóa Camera" : "Delete Camera"}
                className={`inline-flex h-11 sm:h-12 items-center gap-2 rounded-2xl px-3.5 text-xs font-bold text-danger hover:text-danger ${NM.tactileBtn}`}
              >
                <Trash2 className="size-4" />
                <span className="hidden sm:inline">{isVietnamese ? "Xóa" : "Delete"}</span>
              </button>
            )}

            <ConsoleRefreshButton
              compact
              onRefresh={onRefreshAll}
              isRefreshing={isRefreshing}
              syncingLabel={isVietnamese ? "Đang tải" : "Loading"}
              className="h-11 sm:h-12"
            />
          </div>
        </div>

        {/* Recessed Warning when AI Engine Offline */}
        {!engineOnline && engineError && (
          <div className={`relative overflow-hidden rounded-2xl p-4 text-xs ${NM.recessed}`}>
            <div className="absolute inset-y-2.5 left-2 w-1 rounded-full bg-accent" />
            <div className="flex items-start gap-3 pl-3">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
                <AlertCircle className="size-4" />
              </div>
              <div className="space-y-1">
                <p className="font-bold text-foreground">
                  {isVietnamese ? "Chưa kết nối được tới" : "Unable to reach"}{" "}
                  <span className="text-accent">AI Live Engine</span>
                </p>
                <p className="text-muted-foreground">
                  {isVietnamese ? "Chi tiết:" : "Details:"}{" "}
                  <span className="font-medium text-foreground">{engineError}</span>.{" "}
                  {isVietnamese ? (
                    <>
                      Đảm bảo AI Service (
                      <code className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
                        AI_ENGINE_URL
                      </code>
                      ) đang chạy để phát luồng MJPEG.
                    </>
                  ) : (
                    <>
                      Ensure AI Service (
                      <code className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
                        AI_ENGINE_URL
                      </code>
                      ) is running to stream MJPEG.
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Layer 2: Recessed Mechanical Switch Track (3 Balanced Studio Tabs) */}
        <div
          role="tablist"
          aria-label={isVietnamese ? "Chuyển tab Camera Studio" : "Switch Camera Studio tab"}
          className={`grid grid-cols-1 gap-3 rounded-[24px] p-2.5 md:grid-cols-3 ${NM.recessed}`}
        >
          {tabItems.map((tab) => {
            const isActive = activeTab === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange(tab.value)}
                className={`group relative flex cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left transition-all duration-300 ${
                  isActive
                    ? `${NM.extruded} scale-[1.005]`
                    : "text-muted-foreground hover:bg-primary/[0.03]"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div
                    className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all duration-300 ${
                      isActive
                        ? tab.useAccent
                          ? "bg-accent text-accent-foreground shadow-sm"
                          : "bg-primary text-primary-foreground shadow-sm"
                        : `${NM.recessed} text-muted-foreground group-hover:text-primary`
                    }`}
                  >
                    {tab.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono text-[10px] font-bold ${
                          isActive ? "text-primary" : "text-muted-foreground/60"
                        }`}
                      >
                        {tab.index}
                      </span>
                      <span
                        className={`truncate text-sm font-bold ${
                          isActive
                            ? "text-foreground"
                            : "text-muted-foreground group-hover:text-foreground"
                        }`}
                      >
                        {tab.label}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-muted-foreground">
                      {tab.caption}
                    </p>
                  </div>
                </div>

                {tab.badge && (
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${
                      tab.useAccent
                        ? "bg-accent/15 text-accent"
                        : "bg-primary/15 text-primary"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}

                {isActive && (
                  <span
                    className={`absolute bottom-0 left-1/2 h-[3px] w-14 -translate-x-1/2 rounded-t-full ${
                      tab.useAccent ? "bg-accent" : "bg-primary"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

