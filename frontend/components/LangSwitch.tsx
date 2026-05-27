"use client";

import { useI18n, type Locale } from "@/lib/i18n";

const OPTS: { key: Locale; labelKey: string }[] = [
  { key: "zh", labelKey: "lang.zh" },
  { key: "en", labelKey: "lang.en" },
];

export function LangSwitch() {
  const { locale, setLocale, t } = useI18n();
  return (
    <div className="flex items-center rounded-md border border-xtoki-border bg-black/30 p-0.5 text-xs">
      {OPTS.map((o) => (
        <button
          key={o.key}
          onClick={() => setLocale(o.key)}
          className={`rounded-sm px-2 py-1 font-semibold transition ${
            locale === o.key ? "bg-xtoki-accent text-black" : "text-gray-400 hover:text-gray-100"
          }`}
          aria-pressed={locale === o.key}
        >
          {t(o.labelKey)}
        </button>
      ))}
    </div>
  );
}
