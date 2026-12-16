"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  keepPreviousData,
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
import type { EmailLogsListResponse, EmailLogsQueryParams } from "@/types";

export interface UseEmailLogsOptions
  extends Omit<
    UseQueryOptions<
      EmailLogsListResponse,
      ApiError,
      EmailLogsListResponse,
      readonly unknown[]
    >,
    "queryKey" | "queryFn"
  > {}

/**
 * Hook lấy danh sách nhật ký hàng đợi gửi email.
 */
export function useEmailLogs(
  params?: EmailLogsQueryParams,
  options?: UseEmailLogsOptions,
) {
  const auth = useContext(AuthContext);
  const can = useCan();
  const isAuthenticated = auth?.status === "authenticated";
  const canViewEmailLogs =
    can("NOTIFICATION_TEMPLATE_MANAGE") || can("NOTIFICATION_UPDATE");

  return useQuery({
    queryKey: notificationKeys.emailLogs(params),
    queryFn: () => notificationService.getEmailLogs(params),
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
    ...options,
    enabled:
      isAuthenticated &&
      canViewEmailLogs &&
      (options?.enabled !== undefined ? options.enabled : true),
  });
}

/**
 * Hook yêu cầu gửi lại (Retry) email trong hàng đợi.
 */
export function useRetryEmail(
  options?: MutationHookOptions<{ message: string }, string>,
) {
  const queryClient = useQueryClient();
  const { onSuccess, onError, ...restOptions } = options ?? {};

  return useMutation({
    ...restOptions,
    mutationFn: (id: string) => notificationService.retryEmail(id),
    onSuccess: async (...args) => {
      await queryClient.invalidateQueries({
        queryKey: notificationKeys.emailLogs(),
      });
      toast.success(
        pickLocaleText(
          "Đã lên lịch gửi lại email.",
          "Email retry scheduled.",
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
