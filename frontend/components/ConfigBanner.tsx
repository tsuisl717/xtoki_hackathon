"use client";

import { IS_CONFIGURED } from "@/lib/contracts";
import { useI18n } from "@/lib/i18n";

export function ConfigBanner() {
  const { t } = useI18n();
  if (IS_CONFIGURED) return null;

  return (
    <div className="border-b border-xtoki-accent/40 bg-xtoki-accent/15">
      <div className="mx-auto w-full max-w-7xl px-4 py-2.5 text-center text-sm text-xtoki-accent">
        ⚙️ <b>{t("config.bold")}</b>
        {t("config.a")}
        <code className="rounded bg-black/40 px-1">frontend/.env.local</code>
        {t("config.b")}
        <code className="rounded bg-black/40 px-1">NEXT_PUBLIC_GAME_ADDRESS</code>
        {t("config.c")}
        <code className="rounded bg-black/40 px-1">NEXT_PUBLIC_TOKEN_ADDRESS</code>
        {t("config.d")}
        <code className="rounded bg-black/40 px-1">npm run dev</code>
        {t("config.e")}
      </div>
    </div>
  );
}
