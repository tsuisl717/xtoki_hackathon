"use client";

import { usePrice } from "@/lib/price";
import { fmtUsd } from "@/lib/format";
import { SECONDS_PER_BLOCK } from "@/lib/constants";
import { useI18n } from "@/lib/i18n";

/** 相對 strike 偏離 ~0.4% 就接近一面倒（短線 OKB 夠刺激）*/
const SENS = 0.004;
const TEAL = "45,212,191";
const ROSE = "244,63,94";

function stripes(rgb: string, strong: boolean) {
  const a1 = strong ? 0.85 : 0.4;
  const a2 = strong ? 0.4 : 0.15;
  return `repeating-linear-gradient(135deg, rgba(${rgb},${a1}) 0 10px, rgba(${rgb},${a2}) 10px 20px)`;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

type Mode = "open" | "active" | "settled";

/**
 * VS Bar（左右對波 / 拔河）：UP 喺左綠、DOWN 喺右紅。
 * - active：跟即時 OKB 價 vs 起始價滑動，領先嗰邊波氣強啲。
 * - settled：定格喺結算結果，贏面嗰邊發光。
 * - open：起始價未定，中性 50/50。
 */
export function BattleBar({
  startUsd,
  expiryBlock,
  settleUsd,
  mode,
}: {
  startUsd: number;
  expiryBlock?: number;
  settleUsd?: number;
  mode: Mode;
}) {
  const { price, dir, blockNumber } = usePrice();
  const { t } = useI18n();
  const started = startUsd > 0;
  const cmp = mode === "settled" ? settleUsd ?? null : mode === "active" ? price : null;

  const delta = started && cmp != null ? (cmp - startUsd) / startUsd : 0;
  const upShare = started && cmp != null ? 50 + 50 * Math.tanh(delta / SENS) : 50; // UP 佔比 0..100
  const downShare = 100 - upShare;
  const leader = !started || cmp == null ? null : delta > 0 ? "UP" : delta < 0 ? "DOWN" : "tie";
  const upLeading = leader === "UP";
  const downLeading = leader === "DOWN";
  const frozen = mode === "settled";
  const dominance = Math.round(Math.abs(upShare - 50) * 2); // 領先幅度 0..100
  const dividerLeft = started && cmp != null ? clamp(upShare, 18, 82) : 50;

  const blocksLeft = expiryBlock !== undefined && blockNumber > 0 ? expiryBlock - blockNumber : null;

  return (
    <div className="w-full">
      {/* 還剩幾多個 block 開獎（對戰中）*/}
      {mode === "active" && expiryBlock !== undefined && (
        <div className="mb-3 text-center">
          {blocksLeft === null ? (
            <span className="text-sm text-gray-400">{t("bar.counting")}</span>
          ) : blocksLeft > 0 ? (
            <span className="text-sm">
              <span className="text-gray-400">{t("bar.remainPrefix")}</span>
              <span
                className={`text-2xl font-extrabold tabular-nums ${
                  blocksLeft <= 1 ? "animate-pulseGlow text-xtoki-down" : "text-xtoki-accent"
                }`}
              >
                {blocksLeft}
              </span>
              <span className="text-gray-400">{t("bar.remainSuffix", { s: blocksLeft * SECONDS_PER_BLOCK })}</span>
            </span>
          ) : (
            <span className="animate-pulseGlow text-sm font-bold text-xtoki-accent">
              {t("bar.ready")}
            </span>
          )}
        </div>
      )}

      {/* 價格籌碼 + 對波 bar */}
      <div className="relative px-1 pb-11 pt-11">
        {/* 起始價（上）*/}
        {started && (
          <div className="absolute top-0 z-20 -translate-x-1/2" style={{ left: `${dividerLeft}%` }}>
            <PriceChip label={t("bar.start")} value={fmtUsd(startUsd)} tone="neutral" />
          </div>
        )}
        {/* 即時 / 結算價（下）*/}
        {started && cmp != null && (
          <div className="absolute bottom-0 z-20 -translate-x-1/2" style={{ left: `${dividerLeft}%` }}>
            <PriceChip
              label={mode === "settled" ? t("bar.settle") : t("bar.live")}
              value={fmtUsd(cmp)}
              tone={upLeading ? "up" : downLeading ? "down" : "neutral"}
            />
          </div>
        )}

        <div
          className={`relative h-9 w-full overflow-hidden rounded-full border bg-black/60 transition-shadow ${
            frozen && upLeading
              ? "border-xtoki-up/60 shadow-[0_0_20px_-4px] shadow-xtoki-up/50"
              : frozen && downLeading
                ? "border-xtoki-down/60 shadow-[0_0_20px_-4px] shadow-xtoki-down/50"
                : "border-xtoki-border"
          }`}
        >
          {/* UP side (teal, 左) */}
          <div
            className={`absolute inset-y-0 left-0 transition-[width] duration-700 ease-out ${
              frozen ? "" : upLeading ? "animate-waveFast" : "animate-wave"
            }`}
            style={{
              width: `${upShare}%`,
              backgroundImage: stripes(TEAL, upLeading),
              backgroundSize: "40px 40px",
              boxShadow: upLeading ? "inset 0 0 30px rgba(45,212,191,0.55)" : "none",
            }}
          />
          {/* DOWN side (rose, 右) */}
          <div
            className={`absolute inset-y-0 right-0 transition-[width] duration-700 ease-out ${
              frozen ? "" : downLeading ? "animate-waveFast" : "animate-wave"
            }`}
            style={{
              width: `${downShare}%`,
              backgroundImage: stripes(ROSE, downLeading),
              backgroundSize: "40px 40px",
              boxShadow: downLeading ? "inset 0 0 30px rgba(244,63,94,0.55)" : "none",
              transform: "rotateY(180deg)", // 鏡像條紋，同 UP 對稱（/// vs \\\）
            }}
          />

          {/* 中間分界線（跟價格滑動）*/}
          {started && (
            <div
              className="absolute inset-y-0 z-10 -translate-x-1/2"
              style={{ left: `${dividerLeft}%` }}
            >
              <div className="h-full w-px bg-white/80 shadow-[0_0_10px_2px] shadow-white/50" />
            </div>
          )}

          {/* 文字疊上去 */}
          <div className="pointer-events-none absolute inset-0 z-[15] flex items-center justify-between px-3.5 text-xs font-extrabold drop-shadow">
            <span className={`text-white/90 ${!frozen && upLeading ? "animate-pulseGlow" : ""}`}>
              ↑ UP {started ? `${Math.round(upShare)}%` : ""}
            </span>
            <span className={`text-white/90 ${!frozen && downLeading ? "animate-pulseGlow" : ""}`}>
              {started ? `${Math.round(downShare)}%` : ""} DOWN ↓
            </span>
          </div>
        </div>
      </div>

      {/* 即時走勢 / 結算結論 */}
      <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs">
        {!started ? (
          <span className="text-gray-500">{t("bar.pendingStart")}</span>
        ) : leader === "UP" || leader === "DOWN" ? (
          <span className={`mt-2 font-bold ${upLeading ? "text-xtoki-up" : "text-xtoki-down"}`}>
            {mode === "settled" ? "🏆 " : "🔥 "}
            {upLeading ? "UP ↑" : "DOWN ↓"} {mode === "settled" ? t("bar.wins") : t("bar.leads")} {dominance}%
          </span>
        ) : (
          <span className="text-gray-400">{t("bar.even")}</span>
        )}
        {mode === "active" && started && (
          <>
            <span className="text-gray-600">·</span>
            <span
              className={`font-bold tabular-nums ${
                dir === "up" ? "text-xtoki-up" : dir === "down" ? "text-xtoki-down" : "text-gray-200"
              }`}
            >
              {price != null ? fmtUsd(price) : "…"}
              {dir === "up" ? " ▲" : dir === "down" ? " ▼" : ""}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function PriceChip({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "up" | "down" | "neutral";
}) {
  const toneCls =
    tone === "up"
      ? "border-xtoki-up/60 text-xtoki-up"
      : tone === "down"
        ? "border-xtoki-down/60 text-xtoki-down"
        : "border-xtoki-border text-gray-200";
  return (
    <div className={`flex items-center gap-2 whitespace-nowrap rounded-md border bg-black/85 px-3 py-1 ${toneCls}`}>
      <span className="text-xs uppercase tracking-wider text-xtoki-dim">{label}</span>
      <span className="text-lg font-bold tabular-nums">{value}</span>
    </div>
  );
}
