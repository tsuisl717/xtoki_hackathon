"use client";

import { usePrice } from "@/lib/price";
import { useI18n } from "@/lib/i18n";

/** Pyth Hermes 取價失敗 / 報價過舊時，全站顯示「維護中」橫額。由 PriceProvider 偵測。 */
export function PythStatusBanner() {
  const { pythDown } = usePrice();
  const { t } = useI18n();
  if (!pythDown) return null;

  return (
    <div className="border-b border-xtoki-down/40 bg-xtoki-down/10">
      <div className="mx-auto w-full max-w-7xl px-4 py-2.5 text-center text-sm text-xtoki-down">
        🛠️ <b>{t("pyth.down.bold")}</b> — {t("pyth.down.body")}
      </div>
    </div>
  );
}
