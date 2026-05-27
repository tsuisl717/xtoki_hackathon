"use client";

import Link from "next/link";
import { useAccount } from "wagmi";
import { useClaimable } from "@/lib/hooks";
import { fmtXToki } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

/** Navbar badge：有待領餘額先顯示，撳入去 /claim 頁一次過領取。 */
export function ClaimButton() {
  const { address } = useAccount();
  const { data: claimable } = useClaimable(address);
  const { t } = useI18n();
  const amount = (claimable as bigint | undefined) ?? 0n;

  if (!address || amount === 0n) return null;

  return (
    <Link href="/claim" className="btn-accent !py-1.5 text-sm">
      {t("battle.claimAmt", { v: fmtXToki(amount) })}
    </Link>
  );
}
