"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryOptions,
} from "@tanstack/react-query";
import { useContext } from "react";
import { AuthContext } from "@/contexts/AuthContext";
import { useCan } from "@/hooks/use-can";
import {
  handleMutationError,
  type MutationHookOptions,
} from "@/hooks/auth/auth-hook-utils";
import { pickLocaleText } from "@/lib/i18n-runtime";
import { toast } from "@/lib/toast";
import { notificationService } from "@/services/notification.service";
import { notificationKeys } from "./notification.query-keys";
import type { ApiError } from "@/lib/axios";
import type {
  NotificationPreferenceDto,
  UpdateNotificationPreferencePayload,
} from "@/types";

const CHANNEL_TOAST_LABELS: Record<string, { vi: string; en: string }> = {
  IN_APP: { vi: "Thông báo trong ứng dụng", en: "In-app notifications" },
  EMAIL: { vi: "Email", en: "Email" },
  ZALO_BOT: { vi: "Zalo Bot", en: "Zalo Bot" },
};

const SEVERITY_TOAST_LABELS: Record<string, { vi: string; en: string }> = {
  CRITICAL: { vi: "Nghiêm trọng", en: "Critical" },
  HIGH: { vi: "Cao", en: "High" },
  MEDIUM: { vi: "Trung bình", en: "Medium" },
  NORMAL: { vi: "Bình thường", en: "Normal" },
  LOW: { vi: "Thấp", en: "Low" },
};

export interface UsePreferencesOptions
  extends Omit<
    UseQueryOptions<
      NotificationPreferenceDto[],
      ApiError,
      NotificationPreferenceDto[],
      readonly unknown[]
    >,
    "queryKey" | "queryFn"
  > {}

/**
 * Hook lấy danh sách cấu hình kênh nhận thông báo của người dùng hiện tại.
 */
export function useNotificationPreferences(options?: UsePreferencesOptions) {
  const auth = useContext(AuthContext);
  const can = useCan();
  const isAuthenticated = auth?.status === "authenticated";
  const canRead = can("NOTIFICATION_READ");

  return useQuery({
    queryKey: notificationKeys.preferences(),
    queryFn: () => notificationService.getPreferences(),
    staleTime: 60 * 1000,
    ...options,
    enabled:
      isAuthenticated &&
      canRead &&
      (options?.enabled !== undefined ? options.enabled : true),
  });
}

/**
 * Hook cập nhật cấu hình kênh nhận thông báo (Bật/tắt kênh hoặc gạt ngưỡng độ nghiêm trọng chống Alert Fatigue).
 */
export function useUpdateNotificationPreference(
  options?: MutationHookOptions<
    NotificationPreferenceDto,
    UpdateNotificationPreferencePayload
  >,
) {
  const queryClient = useQueryClient();
  const { onSuccess, onError, ...restOptions } = options ?? {};

  return useMutation({
    ...restOptions,
    mutationFn: (payload: UpdateNotificationPreferencePayload) =>
      notificationService.updatePreference(payload),
    onSuccess: async (...args) => {
      const [updated] = args;
      await queryClient.invalidateQueries({
        queryKey: notificationKeys.preferences(),
      });
      const ch = CHANNEL_TOAST_LABELS[updated.channel];
      const sev = SEVERITY_TOAST_LABELS[updated.severityThreshold];
      toast.success(
        pickLocaleText(
          `Đã lưu cấu hình kênh ${ch?.vi ?? updated.channel} (Ngưỡng: ${sev?.vi ?? updated.severityThreshold}).`,
          `Saved ${ch?.en ?? updated.channel} settings (Threshold: ${sev?.en ?? updated.severityThreshold}).`,
        ),
      );
      await onSuccess?.(...args);
    },
    onError: async (...args) => {
      const [error] = args;
      handleMutationError(error, options?.suppressToast);
      await onError?.(...args);
    },
  });
}
