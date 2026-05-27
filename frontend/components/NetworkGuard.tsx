"use client";

import { useAccount, useSwitchChain } from "wagmi";
import { SUPPORTED_CHAIN } from "@/lib/wagmi";
import { useI18n } from "@/lib/i18n";

export function NetworkGuard() {
  const { isConnected, chainId } = useAccount();
  const { switchChain, isPending, error } = useSwitchChain();
  const { t } = useI18n();

  // 未連 / 已經喺 Sepolia → 唔顯示
  if (!isConnected || chainId === SUPPORTED_CHAIN.id) return null;

  return (
    <div className="border-b border-xtoki-down/40 bg-xtoki-down/15">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-center gap-3 px-4 py-2.5 text-sm">
        <span className="text-xtoki-down">
          {t("net.warnA")}
          <b>X-Layer</b>
          {t("net.warnB")}
        </span>
        <button
          className="btn-down !py-1.5 text-xs"
          disabled={isPending}
          onClick={() => switchChain({ chainId: SUPPORTED_CHAIN.id })}
        >
          {isPending ? t("net.switching") : t("net.switch")}
        </button>
        {error && <span className="text-xs text-xtoki-down/80">{error.message}</span>}
      </div>
    </div>
  );
}
