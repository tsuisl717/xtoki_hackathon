"use client";

import { useEffect } from "react";
import { useAccount, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { GAME_ADDRESS, xTokiAbi } from "@/lib/contracts";
import { useClaimable } from "@/lib/hooks";
import { fmtXToki } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export default function ClaimPage() {
  const { address, isConnected } = useAccount();
  const { data: claimable, refetch } = useClaimable(address);
  const { writeContract, data: hash, isPending, reset } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash });
  const { t } = useI18n();

  useEffect(() => {
    if (isSuccess) {
      refetch();
      reset();
    }
  }, [isSuccess, refetch, reset]);

  const amount = (claimable as bigint | undefined) ?? 0n;
  const busy = isPending || confirming;

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-1 text-2xl font-extrabold">{t("claim.title")}</h1>
      <p className="mb-6 text-sm text-gray-500">{t("claim.intro")}</p>

      {!isConnected ? (
        <div className="card flex flex-col items-center gap-4 py-16">
          <p className="text-gray-400">{t("claim.connectFirst")}</p>
          <ConnectButton />
        </div>
      ) : (
        <div className="card space-y-6 p-6">
          <div className="rounded-md bg-black/30 p-5 text-center">
            <div className="label">{t("claim.balanceLabel")}</div>
            <div className="mt-1 text-3xl font-extrabold text-xtoki-accent">{fmtXToki(amount)} xToki</div>
          </div>

          <button
            className="btn-accent w-full"
            disabled={busy || amount === 0n}
            onClick={() =>
              writeContract({ address: GAME_ADDRESS, abi: xTokiAbi, functionName: "claim" })
            }
          >
            {busy ? t("battle.claiming") : amount === 0n ? t("claim.empty") : t("claim.btn", { v: fmtXToki(amount) })}
          </button>

          {isSuccess && <p className="text-center text-sm text-xtoki-up">{t("claim.success")}</p>}
          <p className="text-xs text-gray-500">{t("claim.note")}</p>
        </div>
      )}
    </div>
  );
}
