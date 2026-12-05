"use client";

import type { UseMutationOptions } from "@tanstack/react-query";
import { ApiError } from "@/lib/axios";
import { pickLocaleText } from "@/lib/i18n-runtime";
import { toast } from "@/lib/toast";
import { ErrorCode } from "@/types";

export interface MutationHookOptions<TData, TVariables>
  extends Omit<UseMutationOptions<TData, ApiError, TVariables>, "mutationFn"> {
  /** Khi true, bỏ qua thông báo toast lỗi tự động của hook để component tự xử lý (ví dụ inline form error) */
  suppressToast?: boolean;
}

/**
 * Kiểm tra xem lỗi đã được Axios interceptor hoặc cơ chế form inline xử lý chưa:
 * 1. Status 0 (mất mạng), Status >= 500 (lỗi máy chủ), 429 RATE_LIMIT_EXCEEDED -> interceptor đã toast toàn cục.
 * 2. 422 có `errors[]` -> hiển thị trực tiếp dưới các trường form (inline error), không toast đè.
 *    Lỗi nghiệp vụ BE trả 400/403 VALIDATION_ERROR không kèm `errors[]` (vd redirectUri sai
 *    ở GET /auth/google/url) vẫn phải toast — không thì người dùng chỉ thấy spinner rồi im.
 */
export function shouldToastError(error: unknown, suppressToast?: boolean): boolean {
  if (suppressToast) return false;

  if (error instanceof ApiError) {
    if (error.status === 0 || error.status >= 500) return false;
    if (error.status === 429 && error.code === ErrorCode.RATE_LIMIT_EXCEEDED) return false;
    if (error.status === 422 && Boolean(error.errors?.length)) return false;
  }

  return true;
}

/**
 * Hiển thị toast thông báo lỗi nghiệp vụ đúng ngữ cảnh nếu chưa được interceptor xử lý.
 */
export function handleMutationError(error: unknown, suppressToast?: boolean): void {
  if (!shouldToastError(error, suppressToast)) return;

  if (error instanceof ApiError) {
    if (error.code === ErrorCode.FEATURE_DISABLED) {
      toast.error(
        pickLocaleText(
          error.message && error.message !== "Request failed."
            ? error.message
            : "Hệ thống gửi thông báo và email tự động đang bị Quản trị viên tạm dừng.",
          "Automated notifications and email dispatch are currently paused by the Administrator.",
        ),
      );
      return;
    }

    toast.error(
      error.message ||
        pickLocaleText(
          "Đã xảy ra lỗi trong quá trình xử lý.",
          "An error occurred while processing the request.",
        ),
    );
    return;
  }

  if (error instanceof Error) {
    toast.error(
      error.message ||
        pickLocaleText(
          "Đã xảy ra lỗi không xác định.",
          "An unknown error occurred.",
        ),
    );
    return;
  }

  toast.error(
    pickLocaleText(
      "Đã xảy ra lỗi. Vui lòng thử lại.",
      "An error occurred. Please try again.",
    ),
  );
}
