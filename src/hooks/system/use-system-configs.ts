"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { systemService } from "@/services";
import type { SystemConfigQueryParams } from "@/types";
import { systemQueryKeys } from "./system.query-keys";

export interface UseSystemConfigsOptions {
  /** Tắt để không gọi API (VD: chỉ tải bảng phân trang khi đang ở tab "configs") */
  enabled?: boolean;
}

export function useSystemConfigs(
  params?: SystemConfigQueryParams,
  { enabled = true }: UseSystemConfigsOptions = {},
) {
  return useQuery({
    queryKey: systemQueryKeys.configs(params),
    queryFn: () => systemService.getConfigs(params),
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
    enabled,
  });
}
