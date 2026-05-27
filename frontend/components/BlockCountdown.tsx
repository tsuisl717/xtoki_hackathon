"use client";

import { usePrice } from "@/lib/price";
import { SECONDS_PER_BLOCK } from "@/lib/constants";
import { useI18n } from "@/lib/i18n";

/** 根據當前 block 顯示「還差 N block (~Ns)」*/
export function BlockCountdown({ expiryBlock, onExpired }: { expiryBlock: number; onExpired?: boolean }) {
  const { blockNumber } = usePrice();
  const { t } = useI18n();
  if (!blockNumber) return <span className="text-gray-400">…</span>;

  const left = expiryBlock - blockNumber;
  if (left <= 0) {
    return (
      <span className="font-bold text-xtoki-accent">{onExpired ? t("countdown.ready") : t("countdown.zero")}</span>
    );
  }
  const urgent = left <= 1;
  return (
    <span className={`font-bold tabular-nums ${urgent ? "animate-pulseGlow text-xtoki-down" : "text-gray-100"}`}>
      {t("countdown.left", { n: left, s: left * SECONDS_PER_BLOCK })}
    </span>
  );
}
