import { useEffect, useRef } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";

/**
 * Re-validates only currently errored fields when the UI locale changes so
 * inline Zod error messages immediately match the selected language.
 */
export function useRetranslateFormErrors<T extends FieldValues>(
  form: UseFormReturn<T>,
  locale: string,
): void {
  const prevLocaleRef = useRef(locale);

  useEffect(() => {
    if (prevLocaleRef.current === locale) return;
    prevLocaleRef.current = locale;

    const errorFields = Object.keys(form.formState.errors);
    if (errorFields.length > 0) {
      void form.trigger(errorFields as never);
    }
  }, [form, locale]);
}
