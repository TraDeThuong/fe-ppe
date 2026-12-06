import { SYSTEM_ROLES, type SystemRole } from "@/types/rbac.types";

export { SYSTEM_ROLES, type SystemRole };

/**
 * Chuẩn hóa tên vai trò về dạng chữ hoa và loại bỏ khoảng trắng thừa.
 */
export function normalizeRoleName(role?: string | null): string {
  return (role || "").trim().toUpperCase();
}

/**
 * Kiểm tra vai trò có phải Quản trị viên toàn quyền hệ thống (`ADMIN`) hay không.
 * Nguồn đối chiếu tập trung cho UI, navigation guard và server API auth.
 */
export function isAdminRole(role?: string | null): boolean {
  return normalizeRoleName(role) === SYSTEM_ROLES.ADMIN;
}

/**
 * Kiểm tra tài khoản đã có phạm vi công trường hợp lệ để gọi các API thống kê/báo cáo
 * (`ADMIN` xem toàn hệ thống; non-admin phải được phân công ít nhất 1 `siteId`).
 */
export function hasAssignedSiteScope(
  user?: { role?: string | null; siteId?: string | null; siteIds?: readonly string[] | null } | null,
): boolean {
  if (!user) return false;
  if (isAdminRole(user.role)) return true;
  if (Array.isArray(user.siteIds) && user.siteIds.length > 0) return true;
  return typeof user.siteId === "string" && user.siteId.trim().length > 0;
}
