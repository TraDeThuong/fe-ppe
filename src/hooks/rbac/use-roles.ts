"use client";

import { collectCatalog } from "@/lib/table-utils";
import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { rbacService } from "@/services/rbac.service";
import { rbacKeys } from "./rbac.query-keys";
import type { ApiError } from "@/lib/axios";
import type { RoleDto, RoleQueryParams } from "@/types";

export interface UseRolesOptions
  extends Omit<
    UseQueryOptions<RoleDto[], ApiError, RoleDto[], readonly unknown[]>,
    "queryKey" | "queryFn"
  > {}

/**
 * Hook lấy danh sách vai trò (kèm danh sách quyền và số lượng người dùng).
 *
 * ĐẶC ĐIỂM:
 * - Tự động cập nhật theo params (search, sort, pagination).
 * - staleTime: 60s để tránh gọi lại API liên tục khi đóng mở modal.
 */
export function useRoles(params?: RoleQueryParams, options?: UseRolesOptions) {
  return useQuery({
    queryKey: rbacKeys.rolesList(params),
    queryFn: () => rbacService.getRoles(params),
    staleTime: 60 * 1000,
    ...options,
  });
}

export interface UseRoleDetailOptions
  extends Omit<
    UseQueryOptions<RoleDto, ApiError, RoleDto, readonly unknown[]>,
    "queryKey" | "queryFn"
  > {}

/**
 * Hook lấy chi tiết một vai trò theo ID.
 */
export function useRoleDetail(id: string, options?: UseRoleDetailOptions) {
  const { enabled = true, ...restOptions } = options ?? {};

  return useQuery({
    queryKey: rbacKeys.roleDetail(id),
    queryFn: () => rbacService.getRoleById(id),
    staleTime: 60 * 1000,
    ...restOptions,
    enabled: Boolean(id) && enabled,
  });
}

/** Complete catalog for local type filtering and role pickers. */
export function useRolesCatalog(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: rbacKeys.rolesList({ limit: 100, page: 0 }),
    queryFn: () => collectCatalog((page, limit) => rbacService.getRolesPage(page, limit)),
    staleTime: 60_000,
    enabled: options?.enabled ?? true,
  });
}
