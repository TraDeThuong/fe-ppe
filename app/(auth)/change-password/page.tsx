"use client";

import { KeyRound, Loader2, LogOut } from "lucide-react";

import { Button } from "@ui/button";

import { ChangePasswordForm } from "@/components/features/auth/forms/change-password-form";
import { PageSkeleton } from "@/components/features/app-shell/page-skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useLogout } from "@/hooks/auth";
import { useLocale } from "@/providers/locale-provider";

/**
 * Trang đổi mật khẩu (nhóm auth — lớp 2 ép redirect về đây khi
 * user.mustChangePassword). Thành công → BE revoke toàn bộ session →
 * hook dọn cache + AuthContext → form chuyển về /login.
 */
export default function ChangePasswordPage() {
  const { t } = useLocale();
  const { user, status } = useAuth();

  // Bị ép đổi mật khẩu thì AppShell (có menu Đăng xuất) bị ẩn — cho lối thoát
  // ngay tại trang. Hard navigation: router.replace sẽ đua với effect của (auth)
  // layout đẩy sang /login?next=%2Fchange-password khi status → unauthenticated.
  const logout = useLogout({
    onSettled: () => window.location.assign("/login"),
  });

  if (status === "loading" || !user) {
    return (
      <div className="mx-auto w-full max-w-2xl py-4">
        <PageSkeleton variant="simple" />
      </div>
    );
  }

  const forced = Boolean(user.mustChangePassword);

  const card = (
    <div className="w-full max-w-md rounded-2xl sm:rounded-[1.75rem] border border-border/40 bg-background p-5 sm:p-6 shadow-[8px_8px_20px_var(--shadow-dark),-8px_-8px_20px_var(--shadow-light)]">
      <div className="mb-4 flex flex-col items-center gap-2 text-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
          <KeyRound className="size-5" aria-hidden="true" />
        </span>
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          {forced ? t("changePassword.forcedTitle") : t("changePassword.title")}
        </h1>
        <p className="text-sm leading-5 text-muted-foreground">
          {forced ? t("changePassword.forcedMessage") : t("changePassword.subtitle")}
        </p>
      </div>

      <ChangePasswordForm />

      {forced && (
        <Button
          type="button"
          variant="outline"
          className="mt-3 w-full"
          data-testid="change-password-logout"
          disabled={logout.isPending}
          onClick={() => logout.mutate(undefined)}
        >
          {logout.isPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <LogOut className="size-4" aria-hidden="true" />
          )}
          {t("common.logout")}
        </Button>
      )}
    </div>
  );

  if (forced) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-background p-4 sm:p-6">
        {card}
      </main>
    );
  }

  return (
    <div className="flex min-h-full items-center justify-center py-2 sm:py-4">
      {card}
    </div>
  );
}
