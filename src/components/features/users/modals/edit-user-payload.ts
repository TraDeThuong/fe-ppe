import type { UpdateUserPayload } from "@/types";

/**
 * BE (identity user.validation.ts updateUserSchema) đã hỗ trợ xóa số điện thoại qua chuỗi rỗng `""`
 * và cập nhật `siteIds` trực tiếp khi actor là ADMIN.
 */
export const USER_PHONE_CLEAR_SUPPORTED = true;

export interface EditUserFormState {
  fullName: string;
  phoneNumber: string;
  isActive: boolean;
}

export interface EditUserPayloadOptions {
  /** Người thao tác có được đổi trạng thái kích hoạt không (BE chỉ cho ADMIN — user.service.ts update) */
  canManageStatus: boolean;
  /** Đang sửa chính tài khoản của mình → không bao giờ tự vô hiệu hóa */
  isSelf: boolean;
  /** Số điện thoại hiện có của người dùng (để biết người thao tác có đang xóa trống hay không) */
  initialPhoneNumber?: string | null;
  /** Mặc định theo USER_PHONE_CLEAR_SUPPORTED; tham số để test */
  allowClearPhone?: boolean;
  /** Cho phép gửi danh sách siteIds trực tiếp trong PUT /users/:id (chỉ ADMIN cho non-admin) */
  canManageSites?: boolean;
  /** Danh sách công trường ban đầu để kiểm tra thay đổi */
  initialSiteIds?: string[];
  /** Danh sách công trường mới được chọn */
  nextSiteIds?: string[];
}

/** Người thao tác vừa xóa trắng ô số điện thoại vốn đang có giá trị */
export function isClearingPhone(initialPhoneNumber: string | null | undefined, phoneNumber: string): boolean {
  return Boolean(initialPhoneNumber?.trim()) && phoneNumber.trim() === "";
}

/**
 * Dựng payload PUT /users/:id từ form sửa người dùng.
 * - `isActive` chỉ được gửi khi người thao tác là ADMIN; non-admin gửi lên sẽ bị BE trả 403.
 * - Ô số điện thoại bị xóa trắng: gửi "" khi BE hỗ trợ, ngược lại bỏ qua (giữ số cũ).
 */
export function buildEditUserPayload(
  form: EditUserFormState,
  {
    canManageStatus,
    isSelf,
    initialPhoneNumber,
    allowClearPhone = USER_PHONE_CLEAR_SUPPORTED,
    canManageSites = false,
    initialSiteIds,
    nextSiteIds,
  }: EditUserPayloadOptions,
): UpdateUserPayload {
  const trimmedPhone = form.phoneNumber.trim();
  const phoneNumber =
    trimmedPhone ||
    (allowClearPhone && isClearingPhone(initialPhoneNumber, trimmedPhone) ? "" : undefined);
  const sitesChanged =
    canManageSites &&
    Array.isArray(nextSiteIds) &&
    hasSiteAssignmentChanged(initialSiteIds ?? [], nextSiteIds);
  return {
    fullName: form.fullName.trim() || undefined,
    phoneNumber,
    ...(canManageStatus ? { isActive: isSelf ? true : form.isActive } : {}),
    ...(sitesChanged ? { siteIds: nextSiteIds } : {}),
  };
}

/** Kiểm tra payload PUT /users/:id có trường nào được cập nhật hay không. */
export function hasEditUserPayloadChanges(payload: UpdateUserPayload): boolean {
  return Object.values(payload).some((value) => value !== undefined);
}

/** Danh sách công trường có thay đổi so với ban đầu hay không (không phân biệt thứ tự). */
export function hasSiteAssignmentChanged(initial: string[], next: string[]): boolean {
  return initial.length !== next.length || next.some((id) => !initial.includes(id));
}
