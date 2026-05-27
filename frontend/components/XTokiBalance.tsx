"use client";

import Link from "next/link";
import { useAccount } from "wagmi";
import { useXTokiToken } from "@/lib/hooks";
import { fmtXToki } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export function XTokiBalance() {
  const { isConnected } = useAccount();
  const { balance } = useXTokiToken(0n);
  const { t } = useI18n();

  if (!isConnected) return null;

  return (
    <Link
      href="/"
      title={t("balance.tooltip")}
      className="flex items-center gap-1.5 rounded-md border border-xtoki-border bg-black/30 px-3 py-1.5 text-sm transition hover:border-xtoki-accent/50"
    >
      <span className="font-bold tabular-nums text-gray-100">{fmtXToki(balance)}</span>
      <span className="text-xs text-gray-500">xToki</span>
    </Link>
  );
}
