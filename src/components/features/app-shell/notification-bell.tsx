"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { notificationIncidentTarget } from "@/lib/incident-group";
import {
  formatRelativeNotificationTime,
  formatViolationTypeLabel,
  parseNotificationDisplay,
} from "@/lib/notification-display";
import {
  groupNotificationsByPerson,
  type NotificationPersonCluster,
} from "@/lib/notification-grouping-engine";
import { isNotificationRead } from "@/lib/notification-inbox";
import {
  AlertTriangle,
  Bell,
  Camera,
  CheckCheck,
  MapPin,
  Volume2,
  VolumeX,
  ExternalLink,
} from "lucide-react";
import { toast } from "@/lib/toast";
import { useLocale } from "@/providers/locale-provider";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtime } from "@/contexts/RealtimeContext";
import { useCan } from "@/hooks/use-can";
import { useEntityLookup } from "@/hooks/use-entity-lookup";
import { classifyIncidentAlert } from "@/lib/incident-workflow";
import {
  buildIncidentToastPayload,
  type IncidentAlertPayload,
} from "@/lib/incident-toast-payload";
import { stripEmojis } from "@/lib/strip-emojis";
import {
  useUnreadCount,
  useNotifications,
  useNotificationIncidentExistence,
  useMarkAllAsRead,
  useMarkAsRead,
  useMarkManyAsRead,
  useNotificationSound,
} from "@/hooks/notifications";
import type { NotificationSeverity } from "@/types";

function getSeverityDot(severity?: NotificationSeverity) {
  switch (severity) {
    case "CRITICAL":
      return "bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.6)]";
    case "HIGH":
      return "bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.5)]";
    case "NORMAL":
      return "bg-sky-500";
    case "LOW":
    default:
      return "bg-slate-400";
  }
}

export function NotificationBell() {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const router = useRouter();
  const { user } = useAuth();
  const can = useCan();
  const canReadNotifications = can("NOTIFICATION_READ");

  const [open, setOpen] = useState(false);
  const [isRinging, setIsRinging] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const { lastAlert } = useRealtime();
  const { enabled: soundEnabled, toggleSound, playAlert } = useNotificationSound();
  const { getCameraCode, getSiteName } = useEntityLookup({
    enabled: canReadNotifications && (open || Boolean(lastAlert)),
  });

  // Lưu tham chiếu mới nhất cho lookup & locale để effect SSE không đổ chuông lặp khi catalog refresh
  const lookupRef = useRef({ getCameraCode, getSiteName, isVietnamese });
  lookupRef.current = { getCameraCode, getSiteName, isVietnamese };

  const { data: unreadCount = 0 } = useUnreadCount({
    enabled: canReadNotifications,
  });
  const { data: notificationData, isLoading } = useNotifications(
    { limit: 20 },
    { enabled: open && canReadNotifications },
  );

  const bellNotifications = notificationData?.data || [];
  const { statusMap: incidentStatusMap, locationMap: incidentLocationMap } =
    useNotificationIncidentExistence(
    bellNotifications,
    { enabled: open && canReadNotifications && bellNotifications.length > 0 },
  );

  const markAllMutation = useMarkAllAsRead();
  const markAsReadMutation = useMarkAsRead();
  const markManyAsReadMutation = useMarkManyAsRead();

  const allBellClusters = useMemo(
    () =>
      groupNotificationsByPerson(
        notificationData?.data || [],
        undefined,
        { isVietnamese },
      ),
    [notificationData?.data, isVietnamese],
  );
  const bellClusters = useMemo(
    () => allBellClusters.slice(0, 5),
    [allBellClusters],
  );
  const bellUnreadClusters = useMemo(
    () => allBellClusters.filter((cl) => cl.unreadCount > 0).length,
    [allBellClusters],
  );

  // Lắng nghe sự kiện Realtime SSE: lọc theo vai trò (Manager nhận cảnh báo AI & báo cáo xong; Officer nhận tín hiệu [ĐIỀU PHỐI]; tất cả liên quan nhận bình luận mới)
  useEffect(() => {
    if (!lastAlert) return;

    const classified = classifyIncidentAlert(
      lastAlert.data,
      lastAlert.type,
      user?.role,
      user?.id,
    );
    if (!classified.shouldTriggerBellAndToast) {
      return;
    }

    // Phát âm thanh tương ứng
    playAlert(classified.toastSeverity);

    // Kích hoạt hiệu ứng rung lắc biểu tượng chuông
    setIsRinging(true);
    const timer = setTimeout(() => setIsRinging(false), 1600);

    // Hiển thị toast thông báo chung của toàn hệ thống (WoodenToast biến thể sự cố phân màu vi phạm)
    const alertData =
      typeof lastAlert.data === "object" && lastAlert.data !== null
        ? (lastAlert.data as IncidentAlertPayload)
        : null;

    if (
      alertData &&
      (lastAlert.type === "notification:ppe_violation" ||
        lastAlert.type === "notification:incident_comment" ||
        alertData.incidentId)
    ) {
      const {
        getCameraCode: resolveCam,
        getSiteName: resolveSite,
        isVietnamese: vi,
      } = lookupRef.current;

      const built = buildIncidentToastPayload({
        alertData,
        kind: classified.kind,
        severity: classified.toastSeverity,
        isVietnamese: vi,
        resolveCameraCode: resolveCam,
        resolveSiteName: resolveSite,
        onOpenHref: (href) => router.push(href),
        onCompareHref: (href) => router.push(href),
      });

      toast.incident(built.input, {
        id: built.toastKey,
        burstKey: built.burstKey,
      });
    } else if (classified.kind === "BROADCAST_OR_DIRECT") {
      const title =
        alertData && typeof alertData.title === "string" && alertData.title.trim()
          ? stripEmojis(alertData.title)
          : lookupRef.current.isVietnamese
            ? "Thông báo hệ thống"
            : "System notification";
      const body =
        alertData && typeof alertData.content === "string" && alertData.content.trim()
          ? stripEmojis(alertData.content)
          : typeof lastAlert.data === "string"
            ? stripEmojis(lastAlert.data)
            : "";
      const summary = body ? `${title}: ${body}` : title;
      if (classified.toastSeverity === "CRITICAL" || classified.toastSeverity === "HIGH") {
        toast.error(summary, { id: `notif-${lastAlert.id}` });
      } else {
        toast.info(summary, { id: `notif-${lastAlert.id}` });
      }
    }

    return () => clearTimeout(timer);
  }, [lastAlert, playAlert, router, user?.role, user?.id]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!canReadNotifications) {
    return null;
  }

  const handleClusterClick = (cluster: NotificationPersonCluster) => {
    const item = cluster.primary;
    const unreadIds = cluster.items
      .filter((member) => !isNotificationRead(member))
      .map((member) => member.id);
    if (unreadIds.length > 1) {
      markManyAsReadMutation.mutate(unreadIds);
    } else if (unreadIds.length === 1) {
      markAsReadMutation.mutate(unreadIds[0]);
    }
    setOpen(false);
    const incStatus = item.incidentId
      ? incidentStatusMap.get(item.incidentId)
      : undefined;
    if (incStatus === "deleted") {
      toast.info(
        isVietnamese
          ? "Sự cố liên kết đã bị xóa khỏi hệ thống."
          : "Linked incident has been deleted.",
      );
      return;
    }
    const parseOptions = {
      resolveCameraCode: (cameraId: string) => getCameraCode(cameraId, ""),
      resolveSiteName: (siteId: string) => getSiteName(siteId, ""),
    };
    const parsed = parseNotificationDisplay(item, isVietnamese, parseOptions);
    if (parsed.incidentHref) {
      router.push(parsed.incidentHref);
    } else if (item.actionUrl) {
      router.push(item.actionUrl);
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        id="notification-bell-btn"
        onClick={() => setOpen((v) => !v)}
        aria-label={t("header.notifications.title")}
        aria-expanded={open}
        className={`relative flex size-9 items-center justify-center rounded-xl border border-[color-mix(in_srgb,var(--shadow-light)_30%,transparent)] bg-background text-foreground shadow-[2px_2px_5px_color-mix(in_srgb,var(--shadow-dark)_20%,transparent),-2px_-2px_5px_color-mix(in_srgb,var(--shadow-light)_70%,transparent)] transition-all hover:text-primary active:shadow-[inset_2px_2px_4px_var(--shadow-dark)] ${
          isRinging ? "animate-bounce text-primary ring-2 ring-primary/40" : ""
        }`}
      >
        <Bell className={`size-4 sm:size-4.5 ${isRinging ? "animate-[wiggle_0.4s_ease-in-out_infinite]" : ""}`} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow-[0_0_8px_rgba(244,63,94,0.7)] animate-pulse">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed left-3 right-3 top-[64px] z-50 flex max-h-[min(30rem,calc(100dvh-5.5rem))] flex-col rounded-2xl border border-border/50 bg-background p-3 shadow-[8px_8px_20px_var(--shadow-dark),-8px_-8px_20px_var(--shadow-light)] animate-in fade-in slide-in-from-top-2 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2.5 sm:max-h-none sm:w-96">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border/30 pb-2.5 px-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-foreground">
                {t("header.notifications.title")}
              </span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-500">
                  {bellUnreadClusters > 0 && bellUnreadClusters < unreadCount
                    ? isVietnamese
                      ? `${bellUnreadClusters} cụm (${unreadCount} tin)`
                      : `${bellUnreadClusters} clusters (${unreadCount})`
                    : `${unreadCount} ${isVietnamese ? "mới" : "new"}`}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {/* Nút bật/tắt nhanh âm thanh */}
              <button
                type="button"
                onClick={toggleSound}
                aria-label={
                  soundEnabled
                    ? isVietnamese
                      ? "Tắt âm thanh cảnh báo"
                      : "Mute alert sound"
                    : isVietnamese
                      ? "Bật âm thanh cảnh báo"
                      : "Enable alert sound"
                }
                title={
                  soundEnabled
                    ? isVietnamese
                      ? "Âm thanh cảnh báo: Đang bật (Bấm để tắt)"
                      : "Alert Sound: ON (Click to mute)"
                    : isVietnamese
                      ? "Âm thanh cảnh báo: Đang tắt (Bấm để bật)"
                      : "Alert Sound: MUTED (Click to enable)"
                }
                className={`flex size-7 items-center justify-center rounded-lg border transition-all ${
                  soundEnabled
                    ? "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 shadow-[inset_1px_1px_2px_rgba(0,0,0,0.1)]"
                    : "border-border/40 bg-muted/40 text-muted-foreground hover:text-foreground"
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="size-3.5" />
                ) : (
                  <VolumeX className="size-3.5" />
                )}
              </button>

              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllMutation.mutate()}
                  disabled={markAllMutation.isPending}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-primary hover:bg-primary/10 transition-colors disabled:opacity-50"
                >
                  <CheckCheck className="size-3.5" />
                  <span>{isVietnamese ? "Đọc tất cả" : "Mark all read"}</span>
                </button>
              )}
            </div>
          </div>

          {/* List Content */}
          <div className="my-2 max-h-[min(20rem,calc(100dvh-13rem))] flex-1 overflow-y-auto divide-y divide-border/20">
            {isLoading ? (
              <div className="space-y-2.5 p-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="animate-pulse flex items-start gap-2.5">
                    <div className="size-2 rounded-full bg-muted mt-1.5 shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-3/4 rounded bg-muted" />
                      <div className="h-2.5 w-1/2 rounded bg-muted/70" />
                    </div>
                  </div>
                ))}
              </div>
            ) : bellClusters.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs text-muted-foreground">
                {t("header.notifications.empty")}
              </p>
            ) : (
              bellClusters.map((cluster) => {
                const item = cluster.primary;
                const isRead = cluster.unreadCount === 0;
                const parsedItem = parseNotificationDisplay(item, isVietnamese, {
                  resolveCameraCode: (cameraId) => getCameraCode(cameraId, ""),
                  resolveSiteName: (siteId) => getSiteName(siteId, ""),
                });
                const incStatus = item.incidentId
                  ? incidentStatusMap.get(item.incidentId)
                  : undefined;
                const isIncidentDeleted =
                  Boolean(item.incidentId) && incStatus === "deleted";
                // Phân biệt tin theo camera/công trường: ưu tiên dữ liệu trong tin, sau đó tra từ sự cố liên kết
                const location = item.incidentId
                  ? incidentLocationMap.get(item.incidentId)
                  : undefined;
                const cameraLabel =
                  cluster.cameraCode ||
                  parsedItem.cameraCode ||
                  (location?.cameraId ? getCameraCode(location.cameraId, "") : "");
                const siteLabel =
                  parsedItem.siteName ||
                  (location?.siteId ? getSiteName(location.siteId, "") : "");
                const multiLabels = cluster.isMultiViolation
                  ? cluster.violationCodes
                      .map((code) => formatViolationTypeLabel(code, isVietnamese))
                      .join(" + ")
                  : null;
                return (
                <button
                  key={cluster.key}
                  type="button"
                  onClick={() => handleClusterClick(cluster)}
                  className={[
                    "group flex w-full cursor-pointer items-start gap-2.5 rounded-xl p-2.5 text-left transition-all",
                    isRead
                      ? "hover:bg-muted/15 opacity-80"
                      : "bg-primary/5 hover:bg-primary/10 font-medium",
                  ].join(" ")}
                >
                  <span
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${getSeverityDot(cluster.highestSeverity)}`}
                  />
                  <span className="block min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="block truncate text-xs font-bold text-foreground group-hover:text-primary">
                          {cluster.isMultiViolation
                            ? isVietnamese
                              ? `Đa vi phạm PPE${cluster.trackId !== null ? ` (Người #${cluster.trackId})` : ""}`
                              : `Multi-PPE Violation${cluster.trackId !== null ? ` (#${cluster.trackId})` : ""}`
                            : parsedItem.cleanTitle || stripEmojis(item.title)}
                        </span>
                        {cluster.isMultiViolation && (
                          <span className="shrink-0 rounded-full bg-rose-500/15 px-1.5 py-[1px] text-[9.5px] font-bold text-rose-600 dark:text-rose-300">
                            {cluster.violationCodes.length} {isVietnamese ? "lỗi" : "types"}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-[10px] text-muted-foreground font-mono">
                        {formatRelativeNotificationTime(item.createdAt, isVietnamese)}
                      </span>
                    </span>
                    {(cameraLabel || siteLabel) && (
                      <span
                        data-testid="bell-item-location"
                        className="mt-0.5 flex min-w-0 items-center gap-x-2 text-[10.5px] text-muted-foreground"
                      >
                        {cameraLabel && (
                          <span className="inline-flex min-w-0 items-center gap-0.5 font-mono text-[10px] font-semibold text-foreground/80">
                            <Camera className="size-2.5 shrink-0 text-primary/80" aria-hidden="true" />
                            <span className="truncate">{cameraLabel}</span>
                          </span>
                        )}
                        {siteLabel && (
                          <span className="inline-flex min-w-0 max-w-[45%] items-center gap-0.5">
                            <MapPin className="size-2.5 shrink-0 text-primary/80" aria-hidden="true" />
                            <span className="truncate">{siteLabel}</span>
                          </span>
                        )}
                      </span>
                    )}
                    <span className="mt-0.5 block line-clamp-2 text-[11px] text-muted-foreground leading-snug">
                      {multiLabels ||
                        (parsedItem.kind === "COMMENT" && parsedItem.commentAuthor
                          ? `${parsedItem.commentAuthor}: ${parsedItem.cleanBody}`
                          : parsedItem.cleanBody || stripEmojis(notificationIncidentTarget(item).content))}
                    </span>
                    {item.incidentId && (
                      isIncidentDeleted ? (
                        <span className="mt-1 inline-flex items-center gap-1 rounded bg-warning/10 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                          <AlertTriangle className="size-2.5" />
                          <span>
                            {isVietnamese ? "Sự cố đã bị xóa" : "Incident deleted"}
                          </span>
                        </span>
                      ) : (
                        <span className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-primary">
                          <span>
                            {parsedItem.isGroupLink
                              ? isVietnamese
                                ? "Mở nhóm xử lý"
                                : "Open incident group"
                              : parsedItem.kind === "COMMENT"
                                ? isVietnamese
                                  ? "Mở trao đổi"
                                  : "Open discussion"
                                : isVietnamese
                                  ? "Mở hồ sơ sự cố"
                                  : "Open incident"}
                          </span>
                          <ExternalLink className="size-2.5" />
                        </span>
                      )
                    )}
                  </span>
                </button>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-border/30 pt-2 px-1 flex items-center gap-2">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="block flex-1 rounded-xl border border-border/40 bg-background py-2 text-center text-xs font-bold text-primary shadow-[2px_2px_4px_var(--shadow-dark),-2px_-2px_4px_var(--shadow-light)] transition-all hover:shadow-[inset_1px_1px_2px_var(--shadow-dark)]"
            >
              {t("header.notifications.viewAll")}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
