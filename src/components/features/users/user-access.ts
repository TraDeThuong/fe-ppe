"use client";

import { useAuth } from "@/contexts/AuthContext";
import { isAdminRole } from "@/lib/roles";

/**
 * BE identity (user.service.ts update/assignSites) chỉ cho ADMIN đổi `isActive` và `siteIds`;
 * non-admin có USER_UPDATE gọi sẽ nhận 403. Dùng chung cho bảng, thẻ, trang chi tiết và modal sửa.
 */
export function useIsUserAccessAdmin(): boolean {
  const { user } = useAuth();
  return isAdminRole(user?.role);
}

export function adminOnlyStatusHint(isVietnamese: boolean): string {
  return isVietnamese
    ? "Chỉ Quản trị viên (Admin) mới được kích hoạt hoặc vô hiệu hóa tài khoản."
    : "Only administrators can activate or deactivate accounts.";
}

export function adminOnlySitesHint(isVietnamese: boolean): string {
  return isVietnamese
    ? "Chỉ Quản trị viên (Admin) mới được phân công công trường."
    : "Only administrators can assign sites.";
}
