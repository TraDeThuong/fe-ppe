
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  Clock3,
  Fingerprint,
  KeyRound,
  Loader2,
  MailCheck,
  ShieldAlert,
  ShieldCheck,
  UserRoundX,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@ui/button";
import { FormField, PasswordInput, Textarea } from "@ui/form";

import {
  shouldToastError,
  useRequestDeactivate,
} from "@/hooks/auth";
import { useRetranslateFormErrors } from "@/hooks/auth/use-retranslate-form-errors";
import { ApiError } from "@/lib/axios";
import { PASSWORD_MAX_LENGTH } from "@/lib/password-policy";
import { useAuth } from "@/contexts/AuthContext";
import { useLocale } from "@/providers/locale-provider";
import { ErrorCode } from "@/types";

interface DeactivateFormValues {
  password: string;
  reason: string;
}

const REASON_MAX_LENGTH = 500;

export function DeactivatePanel() {
  const { t, locale } = useLocale();
  const { user } = useAuth();
  const [requested, setRequested] = useState(false);
  const [failure, setFailure] = useState<{
    kind: "none" | "invalid" | "generic";
    message: string;
  }>({
    kind: "none",
    message: "",
  });

  const schema = useMemo(
    () =>
      z.object({
        password: z
          .string()
          .min(1, t("security.deactivate.passwordRequired"))
          .max(PASSWORD_MAX_LENGTH, t("security.passwordTooLong")),
        reason: z
          .string()
          .trim()
          .max(
            REASON_MAX_LENGTH,
            t("security.deactivate.reasonTooLong"),
          ),
      }),
    [t],
  );

  const form = useForm<DeactivateFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { password: "", reason: "" },
  });
  useRetranslateFormErrors(form, locale);

  const reasonValue = form.watch("reason") ?? "";

  const requestDeactivate = useRequestDeactivate({
    suppressToast: true,

    onSuccess: () => {
      setRequested(true);
      setFailure({ kind: "none", message: "" });
      form.reset();
    },

    onError: (error) => {
      if (
        error instanceof ApiError &&
        error.status === 422 &&
        error.errors?.length
      ) {
        for (const fieldError of error.errors) {
          if (
            fieldError.field === "password" ||
            fieldError.field === "reason"
          ) {
            form.setError(fieldError.field, {
              message: fieldError.message,
            });
          }
        }
        return;
      }

      if (!shouldToastError(error)) {
        if (
          error instanceof ApiError &&
          error.code === ErrorCode.VALIDATION_ERROR
        ) {
          setFailure({
            kind: "generic",
            message: error.message || t("security.deactivate.genericError"),
          });
        }
        return;
      }

      if (
        error instanceof ApiError &&
        error.code === ErrorCode.INVALID_CREDENTIALS
      ) {
        setFailure({
          kind: "invalid",
          message: error.message,
        });
        form.setValue("password", "");
        form.setFocus("password");
        return;
      }

      if (error instanceof ApiError && error.message) {
        setFailure({
          kind: "generic",
          message: error.message,
        });
        return;
      }

      setFailure({
        kind: "generic",
        message: t("security.deactivate.genericError"),
      });
    },
  });

  function onSubmit(values: DeactivateFormValues) {
    setFailure({ kind: "none", message: "" });

    requestDeactivate.mutate({
      password: values.password,
      reason: values.reason.trim()
        ? values.reason.trim()
        : undefined,
    });
  }

  const isPending = requestDeactivate.isPending;

  if (requested) {
    return (
      <section
        data-testid="deactivate-requested"
        className="relative isolate overflow-hidden rounded-[28px] border border-emerald-500/20 bg-transparent p-6 shadow-[4px_4px_12px_var(--shadow-dark),-4px_-4px_12px_var(--shadow-light)] sm:p-8"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-emerald-400/10 blur-3xl"
        />

        <div className="relative flex flex-col items-center gap-5 py-3 text-center">
          <div className="relative flex size-24 items-center justify-center rounded-full border border-emerald-500/20 bg-transparent shadow-[inset_2px_2px_6px_var(--shadow-dark),inset_-2px_-2px_6px_var(--shadow-light)]">
            <div className="flex size-16 items-center justify-center rounded-full border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 shadow-sm dark:text-emerald-400">
              <MailCheck
                className="size-8"
                strokeWidth={1.7}
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="size-3.5" />
              {t("security.deactivate.requestSubmittedBadge")}
            </div>

            <h3 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {t("security.deactivate.successTitle")}
            </h3>

            <p className="mx-auto max-w-md text-sm leading-6 text-muted-foreground">
              {t("security.deactivate.successMessage")}
            </p>
          </div>

          <div className="flex w-full max-w-md items-start gap-3 rounded-2xl border border-border/30 bg-transparent p-4 text-left shadow-[inset_2px_2px_5px_var(--shadow-dark),inset_-2px_-2px_5px_var(--shadow-light)]">
            <Clock3 className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <p className="text-xs leading-5 text-muted-foreground">
              {t("security.deactivate.inboxHint")}
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      data-testid="deactivate-panel"
      className="relative isolate overflow-hidden rounded-[28px] border border-border/30 bg-transparent shadow-[4px_4px_12px_var(--shadow-dark),-4px_-4px_12px_var(--shadow-light)]"
    >
      {/* Ambient lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-28 size-72 rounded-full bg-rose-500/[0.07] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -left-24 size-64 rounded-full bg-orange-400/[0.05] blur-3xl"
      />

      {/* Header */}
      <div className="relative border-b border-border/30 px-5 pb-5 pt-6 sm:px-7 sm:pb-6 sm:pt-7">
        <div className="flex items-start gap-4">
          <div className="relative flex size-14 shrink-0 items-center justify-center rounded-[18px] border border-danger/20 bg-transparent text-danger shadow-[inset_2px_2px_5px_var(--shadow-dark),inset_-2px_-2px_5px_var(--shadow-light)]">
            <div className="absolute inset-1 rounded-[13px] border border-danger/10" />
            <UserRoundX
              className="relative size-6"
              strokeWidth={1.8}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0 flex-1 pt-0.5">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-danger">
                {t("security.deactivate.eyebrowPrimary")}
              </span>
              <span className="size-1 rounded-full bg-border" />
              <span className="text-[10px] font-medium text-muted-foreground">
                {t("security.deactivate.eyebrowSecondary")}
              </span>
            </div>

            <h3 className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
              {t("security.deactivate.warningTitle")}
            </h3>

            <p className="mt-1.5 max-w-xl text-xs leading-5 text-muted-foreground sm:text-sm sm:leading-6">
              {t("security.deactivate.warningMessage")}
            </p>
          </div>
        </div>
      </div>

      {/* Warning card */}
      <div className="relative px-5 pt-5 sm:px-7 sm:pt-6">
        <div className="group relative overflow-hidden rounded-2xl border border-danger/20 bg-transparent p-4 shadow-[inset_2px_2px_5px_var(--shadow-dark),inset_-2px_-2px_5px_var(--shadow-light)] transition-colors duration-300 hover:bg-danger/[0.04] sm:p-5">
          <div
            aria-hidden="true"
            className="absolute bottom-0 left-0 top-0 w-1 bg-gradient-to-b from-danger/80 via-danger/40 to-transparent"
          />

          <div className="flex gap-3.5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-danger/15 bg-transparent text-danger shadow-[inset_1px_1px_3px_var(--shadow-dark),inset_-1px_-1px_3px_var(--shadow-light)]">
              <ShieldAlert className="size-5" aria-hidden="true" />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-danger sm:text-sm">
                {t("security.deactivate.reviewTitle")}
              </p>
              <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                {t("security.deactivate.reviewMessage")}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Form / Social-only no-password notice */}
      {user?.hasPassword === false ? (
        <div
          data-testid="deactivate-no-password-notice"
          className="relative px-5 pb-6 pt-5 sm:px-7 sm:pb-7"
        >
          <div className="flex flex-col gap-4 rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <KeyRound className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  {t("security.deactivate.noPasswordTitle")}
                </p>
                <p className="text-xs leading-5 text-muted-foreground">
                  {t("security.deactivate.noPasswordNotice")}
                </p>
              </div>
            </div>
            <div>
              <Link
                href="/settings/security?tab=password"
                className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/15"
              >
                <KeyRound className="size-3.5" aria-hidden="true" />
                {t("security.deactivate.goSetPassword")}
              </Link>
            </div>
          </div>
        </div>
      ) : (
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        noValidate
        className="relative flex w-full flex-col gap-5 px-5 pb-6 pt-6 sm:px-7 sm:pb-7"
      >
        {/* Form section title */}
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-xl border border-border/30 bg-transparent text-muted-foreground shadow-[inset_2px_2px_5px_var(--shadow-dark),inset_-2px_-2px_5px_var(--shadow-light)]">
            <Fingerprint className="size-[18px]" aria-hidden="true" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-foreground">
              {t("security.deactivate.verifyTitle")}
            </h4>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {t("security.deactivate.verifySubtitle")}
            </p>
          </div>
        </div>

        {/* Password */}
        <div className="rounded-2xl border border-border/30 bg-transparent p-3.5 shadow-[inset_2px_2px_5px_var(--shadow-dark),inset_-2px_-2px_5px_var(--shadow-light)] sm:p-4">
          <FormField
            id="deactivatePassword"
            label={t("security.deactivate.password")}
            required
            error={form.formState.errors.password?.message}
          >
            <PasswordInput
              id="deactivatePassword"
              autoComplete="current-password"
              disabled={isPending}
              className="mt-2"
              {...form.register("password")}
            />
          </FormField>
          <p className="mt-2 flex items-center gap-1.5 text-[10px] leading-4 text-muted-foreground">
            {t("security.deactivate.passwordHint")}
          </p>
        </div>

        {/* Reason */}
        <div className="rounded-2xl border border-border/30 bg-transparent p-3.5 shadow-[inset_2px_2px_5px_var(--shadow-dark),inset_-2px_-2px_5px_var(--shadow-light)] sm:p-4">
          <FormField
            id="deactivateReason"
            label={t("security.deactivate.reason")}
            error={form.formState.errors.reason?.message}
          >
            <Textarea
              id="deactivateReason"
              rows={3}
              maxLength={REASON_MAX_LENGTH}
              placeholder={t("security.deactivate.reasonPlaceholder")}
              disabled={isPending}
              className="mt-2"
              {...form.register("reason")}
            />
          </FormField>

          <div className="mt-2.5 flex items-center justify-between gap-3">
            <p className="text-[10px] leading-4 text-muted-foreground">
              {t("security.deactivate.reasonHint")}
            </p>
            <span
              className={`shrink-0 rounded-lg border border-border/30 px-2 py-1 font-mono text-[10px] tabular-nums shadow-[inset_1px_1px_3px_var(--shadow-dark),inset_-1px_-1px_3px_var(--shadow-light)] ${
                reasonValue.length >= REASON_MAX_LENGTH
                  ? "bg-danger/10 text-danger"
                  : "bg-transparent text-muted-foreground"
              }`}
            >
              {reasonValue.length}/{REASON_MAX_LENGTH}
            </span>
          </div>
        </div>

        {/* Error state */}
        {(failure.kind === "invalid" ||
          failure.kind === "generic") && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-danger/25 bg-danger/[0.06] p-3.5 text-danger shadow-sm"
          >
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <p className="text-xs leading-5">{failure.message}</p>
          </div>
        )}

        {/* Confirmation footer */}
        <div className="rounded-2xl border border-border/30 bg-transparent p-4 shadow-[4px_4px_10px_var(--shadow-dark),-4px_-4px_10px_var(--shadow-light)]">
          <div className="flex items-start gap-3">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/30 bg-transparent text-muted-foreground shadow-[inset_1px_1px_3px_var(--shadow-dark),inset_-1px_-1px_3px_var(--shadow-light)]">
              <Clock3 className="size-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold text-foreground">
                {t("security.deactivate.emailRequiredTitle")}
              </p>
              <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                {t("security.deactivate.emailRequiredMessage")}
              </p>
            </div>
          </div>
        </div>

        {/* Action */}
        <div className="flex flex-col gap-3 pt-1">
          <Button
            type="submit"
            variant="outline"
            disabled={isPending}
            className="group relative min-h-12 w-full overflow-hidden rounded-xl border border-danger/30 bg-danger/[0.055] font-semibold text-danger shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-danger/50 hover:bg-danger/10 hover:text-danger hover:shadow-md active:translate-y-0 active:shadow-inner disabled:translate-y-0 disabled:opacity-60"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-danger/[0.07] to-transparent transition-transform duration-700 group-hover:translate-x-full"
            />

            <span className="relative inline-flex items-center justify-center gap-2">
              {isPending ? (
                <>
                  <Loader2
                    className="size-4 animate-spin"
                    aria-hidden="true"
                  />
                  {t("security.deactivate.submitting")}
                </>
              ) : (
                <>
                  <ShieldAlert
                    className="size-4 transition-transform duration-300 group-hover:scale-110"
                    aria-hidden="true"
                  />
                  {t("security.deactivate.submit")}
                </>
              )}
            </span>
          </Button>

          <p className="flex items-center justify-center gap-1.5 text-center text-[10px] leading-4 text-muted-foreground">
            {t("security.deactivate.footerNote")}
          </p>
        </div>
      </form>
      )}
    </section>
  );
}
