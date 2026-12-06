"use client";

import { useRouter } from "next/navigation";
import { ShieldX } from "lucide-react";
import { useLocale } from "@/providers/locale-provider";
import { Button } from "@ui/button";

export function ForbiddenView() {
  const { t } = useLocale();
  const router = useRouter();

  return (
    <div className="flex h-full items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-2xl border border-border/40 bg-background p-5 sm:p-8 text-center shadow-nm">
        <ShieldX className="mx-auto h-10 w-10 text-primary" />
        <h1 className="mt-4 text-lg font-semibold text-foreground">
          {t("guard.forbiddenTitle")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("guard.forbiddenBody")}
        </p>
        <Button className="mt-6" onClick={() => router.push("/dashboard")}>
          {t("guard.backToDashboard")}
        </Button>
      </div>
    </div>
  );
}
