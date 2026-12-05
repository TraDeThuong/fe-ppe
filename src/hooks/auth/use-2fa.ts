"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useContext } from "react";
import { AuthContext } from "@/contexts/AuthContext";
import { pickLocaleText } from "@/lib/i18n-runtime";
import { TEMP_TOKEN_STORAGE_KEY } from "@/lib/oauth";
import { setLoginPersistence } from "@/lib/session-manager";
import { toast } from "@/lib/toast";
import { tokenStore } from "@/lib/token";
import { authService } from "@/services/auth.service";
import type {
  Disable2FAPayload,
  Enable2FAPayload,
  Enable2FAResponse,
  LoginSuccessResponse,
  MeDto,
  RegenerateBackupCodesPayload,
  TwoFactorSetupResponse,
  Verify2FAPayload,
} from "@/types";
import { authKeys } from "./auth.query-keys";
import { handleMutationError, type MutationHookOptions } from "./auth-hook-utils";

/**
 * Hook khởi tạo cấu hình 2FA (POST /auth/2fa/setup).
 *
 * ĐẶC ĐIỂM:
 * - Trả về `secret` và `otpauthUrl` để giao diện render mã QR cho ứng dụng Authenticator (Google Authenticator, Authy).
 */
export function useSetup2FA(
  options?: MutationHookOptions<TwoFactorSetupResponse, void>,
) {
  const { onSuccess, onError, ...restOptions } = options ?? {};

  return useMutation({
    ...restOptions,
    mutationFn: () => authService.setup2FA(),
    onSuccess: async (...args) => {
      await onSuccess?.(...args);
    },
    onError: async (...args) => {
      const [error] = args;
      handleMutationError(error, options?.suppressToast);
      await onError?.(...args);
    },
  });
}

/**
 * Hook kích hoạt 2FA sau khi quét mã QR (POST /auth/2fa/enable).
 *
 * ĐẶC ĐIỂM:
 * - Trả về 8 mã dự phòng (backupCodes) hiển thị 1 lần duy nhất trong modal.
 * - Invalidate cache "me" và cập nhật cờ `twoFactorEnabled: true` trong AuthContext.
 */
export function useEnable2FA(
  options?: MutationHookOptions<Enable2FAResponse, Enable2FAPayload>,
) {
  const queryClient = useQueryClient();
  const auth = useContext(AuthContext);
  const { onSuccess, onError, ...restOptions } = options ?? {};

  return useMutation({
    ...restOptions,
    mutationFn: (payload: Enable2FAPayload) => authService.enable2FA(payload),
    onSuccess: async (...args) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: authKeys.me() }),
        queryClient.invalidateQueries({ queryKey: authKeys.sessions() }),
      ]);

      if (auth?.user) {
        auth.setUser({
          ...auth.user,
          twoFactorEnabled: true,
        });
      }

      toast.success(
        pickLocaleText(
          "Bật xác thực hai yếu tố (2FA) thành công!",
          "Two-factor authentication (2FA) enabled!",
        ),
      );
      await onSuccess?.(...args);
    },
    onError: async (...args) => {
      const [error] = args;
      handleMutationError(error, options?.suppressToast);
      await onError?.(...args);
    },
  });
}

/**
 * Hook xác thực mã OTP bước 2 sau khi đăng nhập (POST /auth/2fa/verify).
 *
 * ĐẶC ĐIỂM:
 * - Dùng tempToken từ luồng login thường hoặc Google login để xác nhận mã TOTP hoặc backup code.
 * - Khi thành công: lưu cặp token vào `tokenStore`, cập nhật `AuthContext` và chuyển sang trạng thái đã đăng nhập.
 */
export function useVerify2FA(
  options?: MutationHookOptions<LoginSuccessResponse, Verify2FAPayload>,
) {
  const queryClient = useQueryClient();
  const auth = useContext(AuthContext);
  const { onSuccess, onError, ...restOptions } = options ?? {};

  return useMutation({
    ...restOptions,
    mutationFn: (payload: Verify2FAPayload) => authService.verify2FA(payload),
    onSuccess: async (...args) => {
      const [data] = args;
      const pendingRememberMe =
        typeof window !== "undefined" &&
        sessionStorage.getItem("ppe_pending_remember_me") === "true";
      const pendingEmail =
        typeof window !== "undefined"
          ? sessionStorage.getItem("ppe_pending_email")
          : null;
      setLoginPersistence(pendingRememberMe, pendingEmail ?? undefined);
      if (typeof window !== "undefined") {
        sessionStorage.removeItem("ppe_pending_remember_me");
        sessionStorage.removeItem("ppe_pending_email");
        // Dọn tempToken ngay tại hook (trước setUser): PublicGuard có thể rời /2fa
        // trước khi onSuccess của form chạy
        sessionStorage.removeItem(TEMP_TOKEN_STORAGE_KEY);
      }

      tokenStore.setTokens(data.accessToken, data.refreshToken);

      try {
        const me = await queryClient.fetchQuery({
          queryKey: authKeys.me(),
          queryFn: () => authService.getMe(),
        });
        auth?.setUser(me);
      } catch {
        auth?.setUser({
          ...data.user,
          avatarUrl: null,
          phoneNumber: null,
          isActive: true,
          twoFactorEnabled: true,
          createdAt: new Date().toISOString(),
        } as MeDto);
      }

      // Không await: setUser() đã bật authenticated, chờ refetch config chỉ làm
      // trễ onSuccess (redirect theo next) so với PublicGuard
      void queryClient.invalidateQueries({ queryKey: authKeys.config() });
      toast.success(
        pickLocaleText(
          "Xác thực hai yếu tố thành công!",
          "Two-factor verification succeeded!",
        ),
      );
      await onSuccess?.(...args);
    },
    onError: async (...args) => {
      const [error] = args;
      handleMutationError(error, options?.suppressToast);
      await onError?.(...args);
    },
  });
}

/**
 * Hook tắt tính năng xác thực hai yếu tố (POST /auth/2fa/disable).
 *
 * ĐẶC ĐIỂM:
 * - Yêu cầu mã TOTP và mật khẩu hiện tại (đối với user có đặt mật khẩu).
 * - Cập nhật cờ `twoFactorEnabled: false` trong cache và AuthContext.
 */
export function useDisable2FA(
  options?: MutationHookOptions<{ message: string }, Disable2FAPayload>,
) {
  const queryClient = useQueryClient();
  const auth = useContext(AuthContext);
  const { onSuccess, onError, ...restOptions } = options ?? {};

  return useMutation({
    ...restOptions,
    mutationFn: (payload: Disable2FAPayload) => authService.disable2FA(payload),
    onSuccess: async (...args) => {
      const [data] = args;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: authKeys.me() }),
        queryClient.invalidateQueries({ queryKey: authKeys.sessions() }),
      ]);

      if (auth?.user) {
        auth.setUser({
          ...auth.user,
          twoFactorEnabled: false,
        });
      }

      toast.success(
        data.message ||
          pickLocaleText(
            "Đã tắt xác thực hai yếu tố thành công!",
            "Two-factor authentication disabled!",
          ),
      );
      await onSuccess?.(...args);
    },
    onError: async (...args) => {
      const [error] = args;
      handleMutationError(error, options?.suppressToast);
      await onError?.(...args);
    },
  });
}

/**
 * Hook tái tạo 8 mã dự phòng mới (POST /auth/2fa/backup-codes/regenerate).
 *
 * ĐẶC ĐIỂM:
 * - Trả về bộ 8 mã dự phòng mới cho modal hiển thị, đồng thời vô hiệu hóa tất cả các mã cũ.
 */
export function useRegenerateBackupCodes(
  options?: MutationHookOptions<Enable2FAResponse, RegenerateBackupCodesPayload>,
) {
  const { onSuccess, onError, ...restOptions } = options ?? {};

  return useMutation({
    ...restOptions,
    mutationFn: (payload: RegenerateBackupCodesPayload) =>
      authService.regenerateBackupCodes(payload),
    onSuccess: async (...args) => {
      toast.success(
        pickLocaleText(
          "Tạo lại mã dự phòng mới thành công!",
          "New backup codes generated!",
        ),
      );
      await onSuccess?.(...args);
    },
    onError: async (...args) => {
      const [error] = args;
      handleMutationError(error, options?.suppressToast);
      await onError?.(...args);
    },
  });
}
