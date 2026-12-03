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
