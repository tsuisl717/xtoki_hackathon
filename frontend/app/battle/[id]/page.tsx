"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { maxUint256 } from "viem";
import {
  useAccount,
  useReadContract,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { BattleStatus, FEED_LABEL, STATUS_KEY, STATUS_META } from "@/lib/constants";
import { erc20Abi, TOKEN_ADDRESS, GAME_ADDRESS, xTokiAbi } from "@/lib/contracts";
import { useBattle, useClaimable, useXTokiToken } from "@/lib/hooks";
import { leaderOf, usePrice } from "@/lib/price";
import { fmtXToki, headTailAddr, priceToUsd } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { BattleBar } from "@/components/BattleBar";

type Action = "approve" | "join" | "settle" | "cancel" | "void" | "claim" | null;
type Side = "UP" | "DOWN";
const ZERO = "0x0000000000000000000000000000000000000000";

export default function BattlePage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const { price: livePrice, blockNumber } = usePrice();
  const { address, isConnected } = useAccount();
  const { t } = useI18n();

  const { battle, refetch } = useBattle(id);
  const { needsApproval, enoughBalance, refetch: refetchToken } = useXTokiToken(battle?.wager ?? 0n);
  const { data: claimable, refetch: refetchClaim } = useClaimable(address);
  const { data: voidGrace } = useReadContract({
    address: GAME_ADDRESS,
    abi: xTokiAbi,
    functionName: "voidGrace",
  });
  const { data: feeBps } = useReadContract({
    address: GAME_ADDRESS,
    abi: xTokiAbi,
    functionName: "feeBps",
  });

  const { writeContract, data: hash, isPending, reset } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash });
  const [action, setAction] = useState<Action>(null);

  useEffect(() => {
    if (!isSuccess) return;
    refetch();
    refetchToken();
    refetchClaim();
    reset();
    setAction(null);
  }, [isSuccess, refetch, refetchToken, refetchClaim, reset]);

  if (!battle || battle.status === BattleStatus.None) {
    return <div className="card py-20 text-center text-gray-500">{t("battle.notFound", { id })}</div>;
  }

  const sm = STATUS_META[battle.status];
  const pot = battle.wager * 2n;
  const isA = address?.toLowerCase() === battle.playerA.toLowerCase();
  const isB = address?.toLowerCase() === battle.playerB.toLowerCase();
  const started = battle.startPrice > 0n;
  const startUsd = priceToUsd(battle.startPrice);
  const expired = blockNumber > 0 && blockNumber >= battle.expiryBlock;
  const liveLeader =
    battle.status === BattleStatus.Active && !expired ? leaderOf(livePrice, startUsd) : null;
  const aIsUp = battle.aIsUp;
  const aSide: Side = aIsUp ? "UP" : "DOWN";
  const bSide: Side = aIsUp ? "DOWN" : "UP";
  const canVoid =
    battle.status === BattleStatus.Active &&
    voidGrace !== undefined &&
    blockNumber > battle.expiryBlock + Number(voidGrace);
  const busy = isPending || confirming;

  // ── 結算 / 賠付 ──
  const isSettled = battle.status === BattleStatus.Settled;
  const isOpen = battle.status === BattleStatus.Open;
  const isActive = battle.status === BattleStatus.Active;
  const isClosed = battle.status === BattleStatus.Cancelled || battle.status === BattleStatus.Voided;
  const isTie = isSettled && battle.winner.toLowerCase() === ZERO;
  const aWon = isSettled && !isTie && battle.winner.toLowerCase() === battle.playerA.toLowerCase();
  const bWon = isSettled && !isTie && battle.winner.toLowerCase() === battle.playerB.toLowerCase();
  // UP 一定喺左、DOWN 一定喺右（唔理邊個係開盤者 A）
  const upAddr = aIsUp ? battle.playerA : battle.playerB;
  const downAddr = aIsUp ? battle.playerB : battle.playerA;
  const upYou = aIsUp ? isA : isB;
  const downYou = aIsUp ? isB : isA;
  const upEmpty = !started && !aIsUp; // UP 位係未接單嘅 B（A 揀咗 DOWN 時）
  const downEmpty = !started && aIsUp; // DOWN 位係未接單嘅 B（A 揀咗 UP 時）
  const upLeading = liveLeader === "UP";
  const downLeading = liveLeader === "DOWN";
  const upWon = aIsUp ? aWon : bWon;
  const downWon = aIsUp ? bWon : aWon;
  const feeBpsN = Number(feeBps ?? 30);
  const winnerPayout = pot - (pot * BigInt(feeBpsN)) / 10000n; // 贏家全取雙方押注（扣手續費）
  const claimableBig = (claimable as bigint | undefined) ?? 0n;
  // 賠付只畀贏家自己睇（平手雙方都係退款，都睇得到）
  const showPayout = isSettled && ((aWon && isA) || (bWon && isB) || (isTie && (isA || isB)));
  const barMode: "open" | "active" | "settled" = isActive ? "active" : isSettled ? "settled" : "open";

  function onApprove() {
    setAction("approve");
    writeContract({
      address: TOKEN_ADDRESS,
      abi: erc20Abi,
      functionName: "approve",
      args: [GAME_ADDRESS, maxUint256],
    });
  }
  function onJoin() {
    // 接單唔再需要帶報價：起始 tick 由合約即場讀 v4 pool（經 hook）。
    setAction("join");
    writeContract({
      address: GAME_ADDRESS,
      abi: xTokiAbi,
      functionName: "joinBattle",
      args: [BigInt(id)],
    });
  }
  function onCancel() {
    setAction("cancel");
    writeContract({ address: GAME_ADDRESS, abi: xTokiAbi, functionName: "cancelBattle", args: [BigInt(id)] });
  }
  function onVoid() {
    setAction("void");
    writeContract({ address: GAME_ADDRESS, abi: xTokiAbi, functionName: "voidBattle", args: [BigInt(id)] });
  }
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/" className="mb-4 inline-block text-sm text-gray-500 hover:text-gray-300">
        {t("battle.back")}
      </Link>

      <div className="card p-5 sm:p-7">
        {/* ── 標題 ── */}
        <div className="relative">
          <span className={`pill absolute right-0 top-0 bg-white/5 ${sm.color}`}>{t(STATUS_KEY[battle.status])}</span>
          <div className="pt-1 text-center">
            <div className="text-xs tracking-wide text-xtoki-dim">{t("battle.subtitle")}</div>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-gray-100">
              {FEED_LABEL} <span className="text-gray-500">#{id}</span>
            </h1>
            {battle.title && (
              <div className="mx-auto mt-2 max-w-md break-words text-lg font-bold text-xtoki-accent">
                {battle.title}
              </div>
            )}
            {battle.description && (
              <p className="mx-auto mt-1 max-w-md whitespace-pre-wrap break-words text-sm text-gray-400">
                {battle.description}
              </p>
            )}
          </div>
        </div>

        {/* ── 對陣 + VS Bar ── */}
        <div className="mt-7 grid grid-cols-2 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,1fr)]">
          <div className="order-1">
            <PlayerCard
              addr={upAddr}
              side="UP"
              you={upYou}
              empty={upEmpty}
              leading={upLeading}
              winner={upWon}
              loser={isSettled && !isTie && !upWon}
            />
          </div>
          <div className="order-3 col-span-2 flex items-center sm:order-2 sm:col-span-1">
            <BattleBar
              mode={barMode}
              startUsd={startUsd}
              expiryBlock={battle.expiryBlock}
              settleUsd={isSettled ? priceToUsd(battle.settlePrice) : undefined}
            />
          </div>
          <div className="order-2 sm:order-3">
            <PlayerCard
              addr={downAddr}
              side="DOWN"
              you={downYou}
              empty={downEmpty}
              leading={downLeading}
              winner={downWon}
              loser={isSettled && !isTie && !downWon}
            />
          </div>
        </div>

        {/* ── Match Details ── */}
        <div className="mt-7">
          <div className="label mb-2">{t("battle.matchDetails")}</div>
          <div className="grid grid-cols-1 gap-3 rounded-md border border-xtoki-border bg-black/30 p-4 sm:grid-cols-2">
            <Detail icon="🏆" label={t("battle.prizePool")} value={`${fmtXToki(pot)} xToki`} accent />
            <Detail icon="💰" label={t("battle.wagerPerSide")} value={`${fmtXToki(battle.wager)} xToki`} />
          </div>
        </div>

        {/* ── 勝負 / 狀態橫額 ── */}
        {isSettled && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center">
            <span className="text-gray-400">{t("battle.winnerLabel")}</span>
            <span
              className={`break-all font-mono text-sm font-bold ${
                (aWon ? aSide : bSide) === "UP" ? "text-xtoki-up" : "text-xtoki-down"
              }`}
            >
              {aWon ? battle.playerA : battle.playerB}
            </span>
          </div>
        )}
        {isOpen && (
          <div className="mt-6 rounded-md bg-black/30 px-4 py-3 text-center text-sm text-xtoki-accent">
            {t("battle.pendingInfo")}
          </div>
        )}
        {isClosed && (
          <div className="mt-6 rounded-md bg-black/30 px-4 py-3 text-center text-sm text-gray-400">
            {t("battle.closedRefund", { status: t(STATUS_KEY[battle.status]) })}
          </div>
        )}

        {/* ── 操作 / 結果 ── */}
        <div className="mt-6 border-t border-xtoki-border pt-6">
          {isSettled ? (
            !isConnected ? (
              <div className="flex justify-center">
                <ConnectButton />
              </div>
            ) : showPayout ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-baseline gap-2">
                  <span className="label">{t("battle.result")}</span>
                  <span className="text-sm text-gray-400">
                    {isTie ? t("battle.refundLabel") : t("battle.calcPayout")}
                  </span>
                  <span className="text-lg font-extrabold text-xtoki-up">
                    +{fmtXToki(isTie ? battle.wager : winnerPayout)} xToki
                  </span>
                </div>
                {claimableBig > 0n ? (
                  <Link href="/claim" className="text-sm font-semibold text-xtoki-accent hover:underline">
                    {t("claim.goClaim")}
                  </Link>
                ) : (
                  <span className="pill bg-white/5 text-gray-500">{t("battle.nothingToClaim")}</span>
                )}
              </div>
            ) : (
              <div className="text-center text-sm text-gray-500">{t("battle.settledNote")}</div>
            )
          ) : !isConnected ? (
            <div className="flex justify-center">
              <ConnectButton />
            </div>
          ) : (
            <div className="space-y-3">
              {isOpen && !isA && (
                !enoughBalance ? (
                  <button className="btn-ghost w-full" disabled>
                    {t("battle.insufficientXToki")}
                  </button>
                ) : needsApproval ? (
                  <button className="btn-accent w-full" onClick={onApprove} disabled={busy}>
                    {busy && action === "approve" ? t("create.approving") : t("create.approve")}
                  </button>
                ) : (
                  <button
                    className={`${bSide === "UP" ? "btn-up" : "btn-down"} w-full`}
                    onClick={onJoin}
                    disabled={busy}
                  >
                    {busy && action === "join"
                      ? t("battle.joining")
                      : t("battle.join", { side: bSide })}
                  </button>
                )
              )}
              {isOpen && isA && (
                <button className="btn-ghost w-full" onClick={onCancel} disabled={busy}>
                  {busy && action === "cancel" ? t("battle.canceling") : t("battle.cancelOpen")}
                </button>
              )}

              {isActive && expired && (
                <div className="rounded-md border border-xtoki-accent/30 bg-xtoki-accent/10 px-4 py-3 text-center text-sm font-semibold text-xtoki-accent">
                  {t("battle.autoSettling")}
                </div>
              )}
              {isActive && !expired && (
                <button className="btn-ghost w-full" disabled>
                  {t("battle.activeWait")}
                </button>
              )}
              {canVoid && (
                <button className="btn-ghost w-full" onClick={onVoid} disabled={busy}>
                  {busy && action === "void" ? t("battle.voiding") : t("battle.void")}
                </button>
              )}

            </div>
          )}
        </div>
      </div>

      <p className="mt-4 text-center text-xs text-gray-600">{t("battle.footerNote")}</p>
    </div>
  );
}

function Detail({
  icon,
  label,
  value,
  accent,
}: {
  icon: string;
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2 text-sm text-gray-400">
        <span>{icon}</span>
        {label}:
      </span>
      <span className={`text-base font-bold ${accent ? "text-xtoki-accent" : "text-gray-100"}`}>{value}</span>
    </div>
  );
}

function PlayerCard({
  addr,
  side,
  you,
  empty,
  leading,
  winner,
  loser,
}: {
  addr: `0x${string}`;
  side: Side;
  you?: boolean;
  empty?: boolean;
  leading?: boolean;
  winner?: boolean;
  loser?: boolean;
}) {
  const { t } = useI18n();
  const isUp = side === "UP";
  const text = isUp ? "text-xtoki-up" : "text-xtoki-down";
  const isEmpty = empty || addr === ZERO;
  const highlighted = !isEmpty && (leading || winner);
  const ring = isUp
    ? "border-xtoki-up ring-1 ring-xtoki-up/40 shadow-[0_0_24px_-6px] shadow-xtoki-up/50"
    : "border-xtoki-down ring-1 ring-xtoki-down/40 shadow-[0_0_24px_-6px] shadow-xtoki-down/50";

  return (
    <div
      className={`relative flex flex-col items-center gap-2 rounded-lg border bg-black/30 p-4 text-center transition-all ${
        isEmpty
          ? "border-dashed border-xtoki-border"
          : highlighted
            ? ring
            : "border-xtoki-border"
      } ${loser ? "opacity-60" : ""}`}
    >
      <div className="font-mono text-sm font-extrabold text-gray-100">
        {isEmpty ? "—" : headTailAddr(addr)}
        {you && <span className="ml-1 text-xtoki-accent">({t("common.you")})</span>}
      </div>
      <div className={`text-xs font-bold ${isEmpty ? "text-gray-500" : text}`}>
        {isEmpty ? t("battle.waitingOpp") : `${t("battle.prediction")}${side} ${isUp ? "↑" : "↓"}`}
      </div>
      {leading && !winner && (
        <span className="animate-pulseGlow text-[10px] font-bold text-gray-300">{t("battle.leadingNow")}</span>
      )}
    </div>
  );
}
