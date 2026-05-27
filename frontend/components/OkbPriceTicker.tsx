"use client";

import { usePrice } from "@/lib/price";
import { fmtUsd } from "@/lib/format";
import { FEED_LABEL } from "@/lib/constants";

export function OkbPriceTicker() {
  const { price, dir } = usePrice();
  const color = dir === "up" ? "text-xtoki-up" : dir === "down" ? "text-xtoki-down" : "text-gray-300";

  return (
    <div className="flex items-center gap-2 rounded-md border border-xtoki-border bg-black/30 px-3 py-1.5 text-sm">
      <span className="text-xtoki-dim">{FEED_LABEL}</span>
      <span className={`font-bold tabular-nums ${color}`}>
        {price === null ? "…" : fmtUsd(price)}
        {dir === "up" ? " ▲" : dir === "down" ? " ▼" : ""}
      </span>
      <span className="text-[10px] text-xtoki-accent2">Pyth</span>
    </div>
  );
}
