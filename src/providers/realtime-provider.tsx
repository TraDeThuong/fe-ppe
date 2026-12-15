"use client";

import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { RealtimeContext, type PpeAlertEvent } from "@/contexts/RealtimeContext";
import { env } from "@/config/env";
import { ApiError, apiClient } from "@/lib/axios";
import { pickLocaleText } from "@/lib/i18n-runtime";
import { connectSseStream, SseStreamError, type SseEventFrame } from "@/lib/sse-stream";
import { stripEmojis } from "@/lib/strip-emojis";
import { toast } from "@/lib/toast";
import { authKeys } from "@/hooks/auth/auth.query-keys";
import { maintenanceQueryKeys } from "@/hooks/maintenance/maintenance.query-keys";
import { notificationKeys } from "@/hooks/notifications/notification.query-keys";
import { systemQueryKeys } from "@/hooks/system/system.query-keys";
import type { ZaloBotStatusDto, ZaloLinkedEventPayload } from "@/types";

// Event type từ notification-service (notification.service.ts)
const ALERT_EVENTS = [
  "notification:ppe_violation",
  "notification:incident_comment",
  "notification:new",
  "notification:broadcast",
] as const;

const READ_SYNC_EVENTS = [
  "notification:read",
  "notification:read_all",
] as const;

/** SSE dùng vé từ REST và gửi qua header Authorization (không đưa ?ticket= lên URL) */
async function fetchStreamTicket(signal: AbortSignal): Promise<string> {
  const requestOptions = { signal, suppressToast: true };
  const data = await apiClient.post<unknown, { ticket: string }>(
    "/notifications/stream-ticket",
    undefined,
    requestOptions,
  );
  return data.ticket;
}

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { status, user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();
  const [isConnected, setIsConnected] = useState(false);
  const [lastAlert, setLastAlert] = useState<PpeAlertEvent | null>(null);

  useEffect(() => {
    if (status !== "authenticated") {
      setIsConnected(false);
      setLastAlert(null);
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    let reconnectTimer: NodeJS.Timeout | null = null;
    let inboxInvalidateTimer: NodeJS.Timeout | null = null;
    let retryAttempt = 0;

    // Gom các đợt SSE bắn dồn dập trong 1.5s thành 1 lần tải lại hộp thư, tránh spam hàng chục request phân trang
    const scheduleInboxInvalidate = () => {
      if (signal.aborted || inboxInvalidateTimer) return;
      inboxInvalidateTimer = setTimeout(() => {
        inboxInvalidateTimer = null;
        if (!signal.aborted) {
          void queryClient.invalidateQueries(
            { queryKey: notificationKeys.lists() },
            { cancelRefetch: false },
          );
          void queryClient.invalidateQueries(
            { queryKey: notificationKeys.unreadCount() },
            { cancelRefetch: false },
          );
        }
      }, 1500);
    };

    const scheduleReconnect = (baseDelayMs: number, retryAfterMs = 0) => {
      if (signal.aborted || reconnectTimer) return;
      const exponentialMs = Math.min(60_000, baseDelayMs * 2 ** Math.min(retryAttempt, 4));
      retryAttempt += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        void connect();
      }, Math.max(exponentialMs, retryAfterMs));
    };

    const refreshZaloQueries = () => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.zaloStatus() });
      void queryClient.invalidateQueries({ queryKey: notificationKeys.preferences() });
    };

    const alertEventSet = new Set<string>(ALERT_EVENTS);
    const readSyncEventSet = new Set<string>(READ_SYNC_EVENTS);

    const handleSseEvent = ({ event: eventName, data: raw, lastEventId }: SseEventFrame) => {
      if (signal.aborted) return;

      if (alertEventSet.has(eventName)) {
        const eventId =
          lastEventId || `alert-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            const record = parsed as Record<string, unknown>;
            for (const key of ["title", "content", "description", "subject"]) {
              if (typeof record[key] === "string") {
                record[key] = stripEmojis(record[key] as string);
              }
            }
          }
          setLastAlert({ type: eventName, data: parsed, id: eventId });
          scheduleInboxInvalidate();
        } catch {
          setLastAlert({
            type: eventName,
            data: typeof raw === "string" ? stripEmojis(raw) : raw,
            id: eventId,
          });
          scheduleInboxInvalidate();
        }
        return;
      }

      if (readSyncEventSet.has(eventName)) {
        void queryClient.invalidateQueries({ queryKey: notificationKeys.lists() });
        void queryClient.invalidateQueries({ queryKey: notificationKeys.unreadCount() });
        return;
      }

      if (eventName === "notification:zalo_linked") {
        try {
          const parsed = raw ? (JSON.parse(raw) as Partial<ZaloLinkedEventPayload>) : null;
          if (parsed?.binding && typeof parsed.binding === "object") {
            const binding = parsed.binding;
            // Cập nhật lạc quan để card chuyển ngay sang "Đã liên kết", sau đó vẫn tải lại từ BE
            queryClient.setQueryData<ZaloBotStatusDto>(
              notificationKeys.zaloStatus(),
              (prev) => (prev ? { ...prev, linked: true, binding } : prev),
            );
          }
        } catch {
          // Payload lỗi vẫn làm mới query bên dưới
        }
        refreshZaloQueries();
        toast.success(
          pickLocaleText(
            "Đã liên kết Zalo Bot thành công. Cảnh báo sẽ được gửi tới hội thoại Zalo này.",
            "Zalo Bot linked successfully. Alerts will be delivered to this Zalo conversation.",
          ),
          { id: "zalo-bot-linked" },
        );
        return;
      }

      if (eventName === "notification:zalo_unlinked") {
        queryClient.setQueryData<ZaloBotStatusDto>(
          notificationKeys.zaloStatus(),
          (prev) => (prev ? { ...prev, linked: false, binding: null } : prev),
        );
        refreshZaloQueries();
        // Cùng id với toast của useUnlinkZalo để không hiện 2 lần khi hủy từ Web
        toast.success(
          pickLocaleText("Đã hủy liên kết Zalo Bot.", "Zalo Bot has been unlinked."),
          { id: "zalo-bot-unlinked" },
        );
        return;
      }

      if (eventName === "system:maintenance") {
        void queryClient.invalidateQueries({ queryKey: maintenanceQueryKeys.all });
        return;
      }

      if (eventName === "system:feature_toggle") {
        try {
          if (raw) {
            const parsed = JSON.parse(raw) as {
              key?: unknown;
              enabled?: unknown;
            };
            if (
              parsed &&
              typeof parsed.key === "string" &&
              typeof parsed.enabled === "boolean"
            ) {
              queryClient.setQueryData<Record<string, unknown>>(
                authKeys.config(),
                (prev) =>
                  prev
                    ? { ...prev, [parsed.key as string]: parsed.enabled }
                    : prev,
              );
            }
          }
        } catch {
          // Bỏ qua lỗi parse payload SSE và luôn invalidate query bên dưới
        }
        void queryClient.invalidateQueries({ queryKey: authKeys.config() });
        void queryClient.invalidateQueries({ queryKey: systemQueryKeys.all });
      }
    };

    const connect = async () => {
      if (signal.aborted) return;
      try {
        const ticket = await fetchStreamTicket(signal);
        if (signal.aborted) return;

        await connectSseStream({
          url: `${env.streamBaseUrl}/notifications/stream`,
          ticket,
          signal,
          onOpen: () => {
            retryAttempt = 0;
            setIsConnected(true);
          },
          onEvent: handleSseEvent,
        });

        if (!signal.aborted) {
          setIsConnected(false);
          scheduleReconnect(5000);
        }
      } catch (err: unknown) {
        if (signal.aborted) return;
        setIsConnected(false);
        // User không có quyền SSE (403) -> dừng retry vô hạn
        if ((err instanceof ApiError || err instanceof SseStreamError) && err.status === 403) {
          return;
        }

        const retryAfterMs =
          (err instanceof ApiError || err instanceof SseStreamError) && err.status === 429
            ? (err.retryAfter ?? 60) * 1000
            : 0;
        scheduleReconnect(err instanceof SseStreamError ? 5000 : 10_000, retryAfterMs);
      }
    };

    // Đợi React hoàn tất setup/cleanup của Strict Mode trước khi xin vé.
    queueMicrotask(() => void connect());

    return () => {
      controller.abort();
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      if (inboxInvalidateTimer) {
        clearTimeout(inboxInvalidateTimer);
      }
      setIsConnected(false);
      setLastAlert(null);
    };
  }, [status, userId, queryClient]);

  const contextValue = useMemo(
    () => ({ isConnected, lastAlert }),
    [isConnected, lastAlert],
  );

  return (
    <RealtimeContext.Provider value={contextValue}>
      {children}
    </RealtimeContext.Provider>
  );
}
