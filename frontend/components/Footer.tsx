"use client";

import { useI18n } from "@/lib/i18n";

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="border-t border-xtoki-border py-6 text-center text-[11px] tracking-wide text-xtoki-dim">
      <span className="text-xtoki-up">●</span> {t("footer.text")}
    </footer>
  );
}
