import type { UpdateUserPayload } from "@/types";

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
}

/**
 * Dựng payload PUT /users/:id từ form sửa người dùng.
 * - `isActive` chỉ được gửi khi người thao tác là ADMIN; non-admin gửi lên sẽ bị BE trả 403.
 */
export function buildEditUserPayload(
  form: EditUserFormState,
  { canManageStatus, isSelf }: EditUserPayloadOptions,
): UpdateUserPayload {
  return {
    fullName: form.fullName.trim() || undefined,
    phoneNumber: form.phoneNumber.trim() || undefined,
    ...(canManageStatus ? { isActive: isSelf ? true : form.isActive } : {}),
  };
}

/** Danh sách công trường có thay đổi so với ban đầu hay không (không phân biệt thứ tự). */
export function hasSiteAssignmentChanged(initial: string[], next: string[]): boolean {
  return initial.length !== next.length || next.some((id) => !initial.includes(id));
}
