"use client";

import { useContext } from "react";
import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { AuthContext } from "@/contexts/AuthContext";
import type { ApiError } from "@/lib/axios";
import { notificationService } from "@/services/notification.service";
import { notificationKeys } from "./notification.query-keys";

export type UseUnreadCountOptions = Omit<
  UseQueryOptions<number, ApiError, number, readonly unknown[]>,
  "queryKey" | "queryFn" | "enabled"
> & {
  enabled?: boolean;
};

export function useUnreadCount(options?: UseUnreadCountOptions) {
  const auth = useContext(AuthContext);
  const userId = auth?.status === "authenticated" ? auth.user?.id : undefined;

  return useQuery<number, ApiError, number, readonly unknown[]>({
    ...options,
    queryKey: [...notificationKeys.unreadCount(), userId ?? "anonymous"],
    queryFn: () => notificationService.getUnreadCount(),
    staleTime: options?.staleTime ?? 30_000,
    retry: options?.retry ?? 1,
    enabled: Boolean(userId) && options?.enabled !== false,
  });
}
