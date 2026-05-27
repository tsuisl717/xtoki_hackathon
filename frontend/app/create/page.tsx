"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { maxUint256 } from "viem";
import { useAccount, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { erc20Abi, TOKEN_ADDRESS, GAME_ADDRESS, xTokiAbi } from "@/lib/contracts";
import { useMinWager, useXTokiToken } from "@/lib/hooks";
import { fmtXToki, parseXToki } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export default function CreatePage() {
  const router = useRouter();
  const { isConnected } = useAccount();
  const { t } = useI18n();

  const [wager, setWager] = useState("1000");
  const [side, setSide] = useState<"up" | "down">("up");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const wagerWei = (() => {
    try {
      return parseXToki(wager);
    } catch {
      return 0n;
    }
  })();

  const { balance, needsApproval, enoughBalance, refetch } = useXTokiToken(wagerWei);
  const { data: minWagerData } = useMinWager();
  const minWei = (minWagerData as bigint | undefined) ?? 0n;
  const { writeContract, data: hash, isPending, reset } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash });
  const [action, setAction] = useState<"approve" | "create" | null>(null);

  useEffect(() => {
    if (!isSuccess) return;
    if (action === "create") {
      router.push("/");
    } else {
      refetch();
      reset();
      setAction(null);
    }
  }, [isSuccess, action, router, refetch, reset]);

  const wagerValid = wagerWei > 0n && wagerWei >= minWei;
  const tooSmall = wagerWei > 0n && minWei > 0n && wagerWei < minWei;
  const busy = isPending || confirming;

  function onApprove() {
    setAction("approve");
    writeContract({
      address: TOKEN_ADDRESS,
      abi: erc20Abi,
      functionName: "approve",
      args: [GAME_ADDRESS, maxUint256],
    });
  }
  function onCreate() {
    setAction("create");
    writeContract({
      address: GAME_ADDRESS,
      abi: xTokiAbi,
      functionName: "createBattle",
      args: [wagerWei, side === "up", title.trim(), description.trim()],
    });
  }
  if (!isConnected) {
    return (
      <div className="card flex flex-col items-center gap-4 py-20">
        <p className="text-gray-400">{t("create.connectFirst")}</p>
        <ConnectButton />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-1 text-2xl font-extrabold">{t("create.title")}</h1>
      <p className="mb-6 text-sm text-gray-500">
        {t("create.introA")}
        <span className="font-semibold text-gray-300">{t("create.introPlayerA")}</span>
        {t("create.introB")}
        <b>{t("create.introBlocks")}</b>
        {t("create.introC")}
      </p>

      <div className="card space-y-6 p-6">
        {/* 選方向 UP / DOWN */}
        <div>
          <label className="mb-2 block text-sm text-gray-400">{t("create.chooseDir")}</label>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setSide("up")}
              className={`rounded-md border p-4 text-center transition ${
                side === "up"
                  ? "border-xtoki-up bg-xtoki-up/10 ring-1 ring-xtoki-up/50"
                  : "border-xtoki-border hover:border-xtoki-up/40 hover:bg-white/5"
              }`}
            >
              <div className="text-2xl">📈</div>
              <div className="font-bold text-xtoki-up">UP</div>
              <div className="text-[10px] text-xtoki-dim">{t("create.upHint")}</div>
            </button>
            <button
              onClick={() => setSide("down")}
              className={`rounded-md border p-4 text-center transition ${
                side === "down"
                  ? "border-xtoki-down bg-xtoki-down/10 ring-1 ring-xtoki-down/50"
                  : "border-xtoki-border hover:border-xtoki-down/40 hover:bg-white/5"
              }`}
            >
              <div className="text-2xl">📉</div>
              <div className="font-bold text-xtoki-down">DOWN</div>
              <div className="text-[10px] text-xtoki-dim">{t("create.downHint")}</div>
            </button>
          </div>
        </div>

        {/* Wager */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-sm text-gray-400">{t("create.stakeLabel")}</label>
            <span className="text-xs text-gray-500">{t("create.balance", { v: fmtXToki(balance) })}</span>
          </div>
          <input
            className="input"
            type="number"
            inputMode="decimal"
            placeholder="1000"
            value={wager}
            onChange={(e) => setWager(e.target.value)}
          />
          <p className="mt-2 text-xs text-gray-500">
            {t("create.winReturn", { v: fmtXToki((wagerWei * 2n * 9970n) / 10000n) })}
          </p>
          {minWei > 0n && (
            <p className={`mt-1.5 text-xs ${tooSmall ? "text-xtoki-down" : "text-gray-500"}`}>
              {tooSmall ? t("create.tooSmall", { v: fmtXToki(minWei) }) : t("create.minStake", { v: fmtXToki(minWei) })}
            </p>
          )}
        </div>

        {/* 房間標題 + 描述（可選）*/}
        <div className="space-y-3">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-sm text-gray-400">{t("create.titleLabel")}</label>
              <span className="text-[10px] text-gray-600 tabular-nums">{title.length}/80</span>
            </div>
            <input
              className="input"
              type="text"
              maxLength={80}
              placeholder={t("create.titlePlaceholder")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-sm text-gray-400">{t("create.descLabel")}</label>
              <span className="text-[10px] text-gray-600 tabular-nums">{description.length}/200</span>
            </div>
            <textarea
              className="input min-h-[64px] resize-y"
              maxLength={200}
              placeholder={t("create.descPlaceholder")}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>

        {/* Action */}
        <div className="border-t border-xtoki-border pt-4">
          {!enoughBalance && wagerValid ? (
            <button className="btn-ghost w-full" disabled>
              {t("create.insufficient")}
            </button>
          ) : needsApproval ? (
            <button className="btn-accent w-full" onClick={onApprove} disabled={busy || !wagerValid}>
              {busy && action === "approve" ? t("create.approving") : t("create.approve")}
            </button>
          ) : (
            <button
              className={`${side === "up" ? "btn-up" : "btn-down"} w-full`}
              onClick={onCreate}
              disabled={busy || !wagerValid}
            >
              {busy && action === "create"
                ? t("create.opening")
                : side === "up"
                  ? t("create.openUp")
                  : t("create.openDown")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
