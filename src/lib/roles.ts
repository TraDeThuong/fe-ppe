import {
  RESOURCE_CATEGORY_MAP,
  SYSTEM_ROLES,
  getPermissionCategory,
  type ResourceCategory,
  type SystemRole,
} from "@/types/rbac.types";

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

/**
 * Các quyền quản trị cốt lõi bị khóa cho vai trò ADMIN nhằm chống tự khóa quyền hệ thống.
 */
export const ADMIN_LOCKED_PERMISSIONS: ReadonlySet<string> = new Set([
  "ROLE_READ",
  "ROLE_UPDATE",
  "ROLE_PERMISSION_ASSIGN",
  "USER_ROLE_ASSIGN",
  "SYSTEM_CONFIG_MANAGE",
  "MAINTENANCE_MANAGE",
]);

/**
 * Lấy tên hiển thị bản địa hóa cho vai trò (hỗ trợ cả vai trò hệ thống và vai trò tùy chỉnh).
 */
export function getRoleLabel(
  roleName: string | null | undefined,
  t: (key: string) => string,
): string {
  const raw = (roleName || "").trim();
  if (!raw) return "";
  const key = `roles.${raw.toUpperCase()}`;
  const translated = t(key);
  return translated && translated !== key ? translated : raw;
}

/**
 * Lấy mô tả vai trò đã bản địa hóa theo mã vai trò hệ thống, fallback về mô tả DB cho vai trò tùy chỉnh.
 */
export function getRoleDescription(
  role: { name?: string | null; description?: string | null } | null | undefined,
  t: (key: string) => string,
): string {
  if (!role) return "";
  const code = normalizeRoleName(role.name);
  if (code) {
    const key = `roles.desc.${code}`;
    const translated = t(key);
    if (translated && translated !== key) {
      return translated;
    }
  }
  return role.description?.trim() || "";
}

/** Thứ tự resource ưu tiên dài trước để khớp đúng tiền tố mã quyền (vd: ROLE_PERMISSION trước ROLE) */
const RESOURCE_PREFIXES_BY_LENGTH = Object.keys(RESOURCE_CATEGORY_MAP).sort(
  (a, b) => b.length - a.length,
);

/**
 * Xác định nhóm danh mục RBAC từ chuỗi mã quyền đơn thuần (vd: từ `user.permissions`).
 */
export function getPermissionCategoryByName(
  permissionName: string,
): ResourceCategory {
  const normalized = (permissionName || "").trim().toUpperCase();
  const matchedResource =
    RESOURCE_PREFIXES_BY_LENGTH.find(
      (resource) =>
        normalized === resource || normalized.startsWith(`${resource}_`),
    ) ?? "";

  return getPermissionCategory({
    resource: matchedResource,
    name: normalized,
  });
}

/**
 * Lấy mô tả quyền đã bản địa hóa theo mã quyền, fallback về mô tả DB.
 */
export function getPermissionDescription(
  perm: { name?: string | null; description?: string | null } | null | undefined,
  t: (key: string) => string,
): string {
  if (!perm) return "";
  const code = (perm.name || "").trim();
  if (code) {
    const key = `rbac.permissionDesc.${code}`;
    const translated = t(key);
    if (translated && translated !== key) {
      return translated;
    }
  }
  return perm.description?.trim() || "";
}
