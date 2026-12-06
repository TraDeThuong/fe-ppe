"use client";

import { useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Mail, MailCheck, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@ui/button";
import { FormField, Input, PasswordInput } from "@ui/form";

import { shouldToastError, useRegister } from "@/hooks/auth";
import { ApiError } from "@/lib/axios";
import { PASSWORD_MAX_LENGTH } from "@/lib/password-policy";
import { normalizeEmail } from "@/lib/email";
import { useLocale } from "@/providers/locale-provider";
import { useRetranslateFormErrors } from "@/hooks/auth/use-retranslate-form-errors";
import { ErrorCode } from "@/types";
import { PasswordChecklist } from "../password-checklist";
import {
  isTurnstileConfigured,
  TurnstileField,
  type TurnstileFieldHandle,
} from "../turnstile-field";

interface RegisterFormValues {
  email: string;
  password: string;
  confirmPassword: string;
  fullName?: string;
}

type RegisterFailure =
  | { kind: "none" }
  | { kind: "captcha"; message: string }
  | { kind: "generic"; message: string };

export function RegisterForm() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const turnstileRef = useRef<TurnstileFieldHandle>(null);

  const [failure, setFailure] = useState<RegisterFailure>({ kind: "none" });
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [registeredEmail, setRegisteredEmail] = useState<string>("");

  const schema = useMemo(
    () =>
      z.object({
        email: z
          .string()
          .transform(normalizeEmail)
          .pipe(z.string().min(1, t("register.emailRequired")))
          .pipe(z.email(t("register.emailInvalid"))),
        password: z
          .string()
          .min(1, t("register.passwordRequired"))
          .min(8, t("register.passwordInvalid"))
          .max(PASSWORD_MAX_LENGTH, t("register.passwordTooLong"))
          .regex(/[a-z]/, t("register.passwordInvalid"))
          .regex(/[A-Z]/, t("register.passwordInvalid"))
          .regex(/[0-9]/, t("register.passwordInvalid"))
          .regex(/[^a-zA-Z0-9]/, t("register.passwordInvalid")),
        confirmPassword: z.string().min(1, t("register.confirmPasswordRequired")),
        fullName: z.string().trim().optional(),
      })
      // Báo lỗi dưới ô xác nhận — chỉ so khớp ở FE, BE không nhận field này
      .refine((values) => values.password === values.confirmPassword, {
        message: t("register.confirmPasswordMismatch"),
        path: ["confirmPassword"],
      }),
    [t],
  );

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "", confirmPassword: "", fullName: "" },
  });
  useRetranslateFormErrors(form, locale);

  const register = useRegister({
    suppressToast: true,
    onSuccess: () => {
      setRegisteredEmail(normalizeEmail(form.getValues("email")));
    },
    onError: (error) => {
      // Token Turnstile chỉ dùng 1 lần — đã gửi lên server là phải reset để lần thử sau không dính CAPTCHA_INVALID
      resetTurnstileToken();

      // 422: lỗi theo field → gắn thẳng dưới đúng ô input
      if (error instanceof ApiError && error.status === 422 && error.errors?.length) {
        for (const fieldError of error.errors) {
          if (
            fieldError.field === "email" ||
            fieldError.field === "password" ||
            fieldError.field === "fullName"
          ) {
            form.setError(fieldError.field, { message: fieldError.message });
          }
        }
        return;
      }

      // Lỗi đã được interceptor toast toàn cục (mạng / 5xx / 429) → không hiện banner đè
      if (!shouldToastError(error)) return;

      // Token captcha chỉ dùng 1 lần — reset widget và yêu cầu tick lại
      if (
        error instanceof ApiError &&
        (error.code === ErrorCode.CAPTCHA_REQUIRED ||
          error.code === ErrorCode.CAPTCHA_INVALID)
      ) {
        setFailure({ kind: "captcha", message: t("register.captchaRequired") });
        return;
      }

      if (error instanceof ApiError) {
        setFailure({ kind: "generic", message: error.message });
        return;
      }

      setFailure({ kind: "generic", message: t("register.genericError") });
    },
  });

  const turnstileRequired = isTurnstileConfigured();
  const success = registeredEmail !== "";

  function resetTurnstileToken() {
    setTurnstileToken(null);
    turnstileRef.current?.reset();
  }

  function onSubmit(values: RegisterFormValues) {
    if (turnstileRequired && !turnstileToken) {
      setFailure({ kind: "captcha", message: t("register.captchaRequired") });
      return;
    }
    setFailure({ kind: "none" });
    register.mutate({
      email: normalizeEmail(values.email),
      password: values.password,
      fullName: values.fullName?.trim() || undefined,
      turnstileToken: turnstileToken ?? undefined,
    });
  }

  // ── Màn "check email" (anti-enum: không tiết lộ email đã tồn tại hay chưa) ──
  if (success) {
    return (
      <div
        data-testid="register-success"
        className="flex flex-col items-center gap-4 py-6 text-center"
      >
        <span className="flex size-14 items-center justify-center rounded-full bg-success/15 text-success">
          <MailCheck className="size-7" aria-hidden="true" />
        </span>
        <h2 className="text-xl font-bold tracking-tight">{t("register.successTitle")}</h2>
        <p className="max-w-sm text-sm leading-6 text-muted-foreground">
          {t("register.successMessage")}
        </p>
        <Button type="button" className="mt-2" onClick={() => router.replace("/login")}>
          {t("register.backToLogin")}
        </Button>
      </div>
    );
  }

  const password = form.watch("password") ?? "";

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-3">
      <FormField id="fullName" label={t("register.fullName")} error={form.formState.errors.fullName?.message}>
        <Input
          autoComplete="name"
          placeholder={t("register.fullNamePlaceholder")}
          prefix={<User aria-hidden="true" />}
          disabled={register.isPending}
          {...form.register("fullName")}
        />
      </FormField>

      <FormField
        id="email"
        label={t("register.email")}
        required
        error={form.formState.errors.email?.message}
      >
        <Input
          type="email"
          autoComplete="email"
          spellCheck={false}
          placeholder={t("register.emailPlaceholder")}
          prefix={<Mail aria-hidden="true" />}
          disabled={register.isPending}
          {...form.register("email")}
        />
      </FormField>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField
          id="password"
          label={t("register.password")}
          required
          error={form.formState.errors.password?.message}
        >
          <PasswordInput
            autoComplete="new-password"
            placeholder={t("register.passwordPlaceholder")}
            disabled={register.isPending}
            {...form.register("password")}
          />
        </FormField>

        <FormField
          id="confirmPassword"
          label={t("register.confirmPassword")}
          required
          error={form.formState.errors.confirmPassword?.message}
        >
          <PasswordInput
            autoComplete="new-password"
            placeholder={t("register.confirmPasswordPlaceholder")}
            disabled={register.isPending}
            {...form.register("confirmPassword")}
          />
        </FormField>
      </div>

      {/* Checklist password policy realtime — cập nhật theo từng ký tự gõ */}
      <PasswordChecklist
        titleKey="register.checklistTitle"
        labelPrefix="register.checklist"
        password={password}
      />

      <TurnstileField
        ref={turnstileRef}
        action="register"
        onToken={setTurnstileToken}
      />

      {failure.kind === "captcha" && (
        <div
          role="alert"
          className="rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-sm text-amber-800 dark:text-amber-300"
        >
          {failure.message}
        </div>
      )}

      {failure.kind === "generic" && (
        <div
          role="alert"
          className="rounded-xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {failure.message}
        </div>
      )}

      <Button
        type="submit"
        className="w-full"
        disabled={register.isPending}
      >
        {register.isPending ? (
          <span className="inline-flex items-center gap-2">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            {t("register.submitting")}
          </span>
        ) : (
          t("register.submit")
        )}
      </Button>
    </form>
  );
}
