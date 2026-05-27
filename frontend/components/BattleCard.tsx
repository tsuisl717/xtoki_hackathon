"use client";

import Link from "next/link";
import { useAccount } from "wagmi";
import { Battle } from "@/lib/types";
import { BattleStatus, FEED_LABEL, STATUS_KEY, STATUS_META } from "@/lib/constants";
import { fmtXToki, fmtUsd, headTailAddr, priceToUsd } from "@/lib/format";
import { leaderOf, usePrice } from "@/lib/price";
import { useI18n } from "@/lib/i18n";
import { BlockCountdown } from "./BlockCountdown";

const ZERO = "0x0000000000000000000000000000000000000000";
const FEE_BPS = 30n; // 0.3%（同 create page 一致）

const arrow = (s: "UP" | "DOWN") => (s === "UP" ? "↗" : "↘");

export function BattleCard({ battle }: { battle: Battle }) {
  const { address, isConnected } = useAccount();
  const { price: livePrice } = usePrice();
  const { t } = useI18n();
  const sm = STATUS_META[battle.status];
  const pot = battle.wager * 2n;
  const started = battle.startPrice > 0n;
  const startUsd = priceToUsd(battle.startPrice);

  const aIsUp = battle.aIsUp;
  const aSide = aIsUp ? "UP" : "DOWN";
  const bSide = aIsUp ? "DOWN" : "UP";

  const me = address?.toLowerCase();
  const you = `(${t("common.you")})`;

  // UP 一定喺左、DOWN 一定喺右（唔理邊個係開盤者 A）
  const upPlayer = aIsUp ? battle.playerA : battle.playerB;
  const downPlayer = aIsUp ? battle.playerB : battle.playerA;
  const upEmpty = !started && !aIsUp; // UP 位係未接單嘅 B（A 揀咗 DOWN 時）
  const downEmpty = !started && aIsUp; // DOWN 位係未接單嘅 B（A 揀咗 UP 時）
  const upIsYou = !!me && upPlayer.toLowerCase() === me;
  const downIsYou = !!me && downPlayer.toLowerCase() === me;
  const upRole = aIsUp ? "A" : "B";
  const downRole = aIsUp ? "B" : "A";

  const dir = battle.status === BattleStatus.Active ? leaderOf(livePrice, startUsd) : null;
  const upLeading = dir === "UP";
  const downLeading = dir === "DOWN";

  const isSettled = battle.status === BattleStatus.Settled;
  const isTie = isSettled && battle.winner.toLowerCase() === ZERO;
  const aWon = isSettled && !isTie && battle.winner.toLowerCase() === battle.playerA.toLowerCase();
  const winDir = aWon ? aSide : bSide;
  const winColor = winDir === "UP" ? "text-xtoki-up" : "text-xtoki-down";
  const youWon = isSettled && !isTie && isConnected && battle.winner.toLowerCase() === me;
  const payout = (pot * (10000n - FEE_BPS)) / 10000n;

  return (
    <Link
      href={`/battle/${battle.id}`}
      className="card group block p-4 transition hover:border-xtoki-accent/60"
    >
      {/* 標題 + 狀態 */}
      <div className="flex items-start justify-between gap-2">
        <div className="text-base font-extrabold text-gray-100">
          <span className="text-xtoki-accent">⚡</span> {FEED_LABEL} {t("card.duel")}{" "}
          <span className="text-xtoki-dim">#{battle.id}</span>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[9px] uppercase tracking-wider text-xtoki-dim">{t("card.matchStatus")}</div>
          <span className={`pill bg-white/5 ${sm.color}`}>
            {t(STATUS_KEY[battle.status])}
            {isSettled ? " ✓" : ""}
          </span>
        </div>
      </div>

      {/* 房間標題（如有）*/}
      {battle.title && (
        <div className="mt-2 truncate text-sm font-semibold text-gray-200" title={battle.title}>
          {battle.title}
        </div>
      )}

      {/* 玩家 */}
      <div className="mt-3 flex items-center justify-between gap-2">
        <PlayerToken addr={upPlayer} side="UP" empty={upEmpty} />
        <span className="shrink-0 text-[10px] font-bold tracking-wider text-xtoki-dim">VS</span>
        <PlayerToken addr={downPlayer} side="DOWN" empty={downEmpty} align="right" />
      </div>

      {/* 起始價 + 獎池 */}
      <div className="mt-3 grid grid-cols-2 gap-3 rounded-md bg-black/30 px-3 py-2.5">
        <div>
          <div className="label">{t("card.entryPrice")}</div>
          <div className="font-bold text-gray-100">{started ? fmtUsd(startUsd) : "—"}</div>
        </div>
        <div className="text-right">
          <div className="label">{t("card.prizePool")}</div>
          <div className="font-bold text-xtoki-accent">{fmtXToki(pot)} xToki</div>
        </div>
      </div>

      {/* 雙方方向 */}
      <div className="mt-3 flex items-center justify-between text-xs font-bold">
        <span className={`text-xtoki-up ${upLeading ? "animate-pulseGlow" : ""}`}>
          {upLeading ? "🔥 " : ""}{upRole} · UP {arrow("UP")}
          {upIsYou ? ` ${you}` : ""}
        </span>
        <span className={`text-xtoki-down ${downLeading ? "animate-pulseGlow" : ""}`}>
          {downIsYou ? `${you} ` : ""}
          DOWN {arrow("DOWN")} · {downRole}{downLeading ? " 🔥" : ""}
        </span>
      </div>

      {/* footer：依狀態顯示 */}
      <div className="mt-3 border-t border-xtoki-border pt-3 text-sm">
        {isSettled ? (
          <div className="flex items-center justify-between gap-2">
            {youWon ? (
              <span className="flex items-baseline gap-1.5">
                <span className="label">{t("card.payout")}</span>
                <span className="font-extrabold text-xtoki-up">+{fmtXToki(payout)} xToki</span>
              </span>
            ) : (
              <span className="text-gray-500">{t("status.settled")}</span>
            )}
            <span className={`truncate font-bold ${winColor}`}>
              {winDir} {arrow(winDir)} {t("card.wins")} · {headTailAddr(battle.winner)}
            </span>
          </div>
        ) : battle.status === BattleStatus.Open ? (
          <div className="flex items-center justify-between">
            <span className="text-xtoki-accent">{t("card.pending")}</span>
            <span className="text-gray-500 transition group-hover:text-xtoki-accent">{t("card.join")}</span>
          </div>
        ) : battle.status === BattleStatus.Active ? (
          <div className="flex items-center justify-between">
            <span className="text-gray-500">{t("card.countdown")}</span>
            <BlockCountdown expiryBlock={battle.expiryBlock} onExpired />
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <span className="text-gray-500">{t(STATUS_KEY[battle.status])}</span>
            <span className="text-gray-600">{t("card.refunded")}</span>
          </div>
        )}
      </div>
    </Link>
  );
}

function PlayerToken({
  addr,
  side,
  empty,
  align,
}: {
  addr: `0x${string}`;
  side: "UP" | "DOWN";
  empty?: boolean;
  align?: "right";
}) {
  const { t } = useI18n();
  const isEmpty = empty || addr === ZERO;
  const isUp = side === "UP";
  const disc = isEmpty
    ? "from-gray-700 to-gray-800 border-xtoki-border"
    : isUp
      ? "from-xtoki-up/50 to-xtoki-up/10 border-xtoki-up/50"
      : "from-xtoki-down/50 to-xtoki-down/10 border-xtoki-down/50";
  return (
    <div className={`flex min-w-0 items-center gap-2 ${align === "right" ? "flex-row-reverse" : ""}`}>
      <span className={`h-7 w-7 shrink-0 rounded-full border bg-gradient-to-b ${disc}`} />
      <span className="truncate font-mono text-xs font-bold text-gray-200">
        {isEmpty ? t("card.waiting") : headTailAddr(addr)}
      </span>
    </div>
  );
}
