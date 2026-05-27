"use client";

import { useEffect, useState } from "react";
import { formatEther, parseEther } from "viem";
import { useAccount, useReadContract, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { TOKEN_ADDRESS, tokiAbi } from "@/lib/contracts";
import { useIsOwner } from "@/lib/hooks";
import { shortAddr } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

const fmtOkb = (wei: bigint) => Number(formatEther(wei)).toFixed(4);

/** 金庫：提取 Toki 合約嘅 native OKB 儲備（mint 嘅 99.7%，POL backing）。只有 Toki treasury 可提。 */
export default function AdminPage() {
  const { address, isConnected } = useAccount();
  const isOwner = useIsOwner();
  const { t } = useI18n();

  const { data: reserve, refetch } = useReadContract({
    address: TOKEN_ADDRESS,
    abi: tokiAbi,
    functionName: "reserve",
    query: { refetchInterval: 5000 },
  });
  const { data: tokiTreasury } = useReadContract({
    address: TOKEN_ADDRESS,
    abi: tokiAbi,
    functionName: "treasury",
  });

  const [amount, setAmount] = useState("");
  const { writeContract, data: hash, isPending, reset } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (isSuccess) {
      refetch();
      reset();
      setAmount("");
    }
  }, [isSuccess, refetch, reset]);

  const reserveWei = (reserve as bigint | undefined) ?? 0n;
  const busy = isPending || confirming;
  const isTreasury =
    !!address && !!tokiTreasury && address.toLowerCase() === (tokiTreasury as string).toLowerCase();

  const amountWei = (() => {
    try {
      return amount.trim() ? parseEther(amount) : reserveWei; // 留空 = 全部
    } catch {
      return 0n;
    }
  })();
  const canWithdraw = isTreasury && amountWei > 0n && amountWei <= reserveWei && !busy;

  function onWithdraw() {
    if (!address || !canWithdraw) return;
    writeContract({
      address: TOKEN_ADDRESS,
      abi: tokiAbi,
      functionName: "withdrawReserveForPOL",
      args: [address, amountWei],
    });
  }

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-1 text-2xl font-extrabold">{t("admin.title")}</h1>
      <p className="mb-6 text-sm text-gray-500">{t("admin.intro")}</p>

      {!isConnected ? (
        <div className="card flex flex-col items-center gap-4 py-16">
          <p className="text-gray-400">{t("admin.connectFirst")}</p>
          <ConnectButton />
        </div>
      ) : !isOwner && !isTreasury ? (
        <div className="card py-16 text-center text-gray-500">{t("admin.notOwner")}</div>
      ) : (
        <div className="card space-y-6 p-6">
          <div className="rounded-md bg-black/30 p-5 text-center">
            <div className="label">{t("admin.reserveLabel")}</div>
            <div className="mt-1 text-3xl font-extrabold text-xtoki-accent">{fmtOkb(reserveWei)} OKB</div>
            <p className="mt-2 text-xs text-gray-500">{t("admin.reserveNote")}</p>
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-500">{t("admin.toTreasury")}</span>
            <span className="font-mono text-gray-300">{tokiTreasury ? shortAddr(tokiTreasury as string) : "…"}</span>
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-400">{t("admin.amountLabel")}</label>
            <div className="flex items-center gap-2">
              <input
                className="input flex-1"
                type="number"
                inputMode="decimal"
                placeholder={fmtOkb(reserveWei)}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <button
                className="rounded-sm border border-xtoki-border px-3 py-2 text-xs text-xtoki-accent hover:bg-white/5"
                onClick={() => setAmount(formatEther(reserveWei))}
              >
                {t("admin.max")}
              </button>
            </div>
          </div>

          {!isTreasury && <p className="text-xs text-xtoki-down">{t("admin.notTreasury")}</p>}

          <button className="btn-accent w-full" disabled={!canWithdraw} onClick={onWithdraw}>
            {busy
              ? t("admin.withdrawing")
              : reserveWei === 0n
                ? t("admin.reserveEmpty")
                : t("admin.withdrawBtn", { v: fmtOkb(amountWei) })}
          </button>

          {isSuccess && <p className="text-center text-sm text-xtoki-up">{t("admin.success")}</p>}
        </div>
      )}
    </div>
  );
}
