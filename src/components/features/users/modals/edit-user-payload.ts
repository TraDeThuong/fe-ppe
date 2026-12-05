import type { UpdateUserPayload } from "@/types";

/**
 * BE (identity user.validation.ts updateUserSchema) hiện chỉ nhận phoneNumber khớp /^[0-9]{10,11}$/,
 * gửi "" hoặc null sẽ bị 400 → chưa xóa trống được số điện thoại qua PUT /users/:id.
 * Khi BE mở nhận "" (giống PATCH /auth/profile) thì đổi cờ này thành true.
 * Theo dõi: smart-ppe-identity-service#16 (mục Should Fix).
 */
export const USER_PHONE_CLEAR_SUPPORTED = false;

export interface EditUserFormState {
  fullName: string;
  phoneNumber: string;
  isActive: boolean;
}

export interface EditUserPayloadOptions {
  /** Người thao tác có được đổi trạng thái kích hoạt không (BE chỉ cho ADMIN — user.service.ts update) */
  canManageStatus: boolean;
  /** Đang sửa chính tài khoản của mình → không bao giờ tự vô hiệu hóa (anti-lockout) */
  isSelf: boolean;
  /** Số điện thoại hiện có của người dùng (để biết người thao tác có đang xóa trống hay không) */
  initialPhoneNumber?: string | null;
  /** Mặc định theo USER_PHONE_CLEAR_SUPPORTED; tham số để test */
  allowClearPhone?: boolean;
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
  }: EditUserPayloadOptions,
): UpdateUserPayload {
  const trimmedPhone = form.phoneNumber.trim();
  const phoneNumber =
    trimmedPhone ||
    (allowClearPhone && isClearingPhone(initialPhoneNumber, trimmedPhone) ? "" : undefined);
  return {
    fullName: form.fullName.trim() || undefined,
    phoneNumber,
    ...(canManageStatus ? { isActive: isSelf ? true : form.isActive } : {}),
  };
}

/** Danh sách công trường có thay đổi so với ban đầu hay không (không phân biệt thứ tự). */
export function hasSiteAssignmentChanged(initial: string[], next: string[]): boolean {
  return initial.length !== next.length || next.some((id) => !initial.includes(id));
}
