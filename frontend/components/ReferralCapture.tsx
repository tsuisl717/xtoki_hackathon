"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAccount } from "wagmi";
import { ZERO_ADDRESS } from "@/lib/contracts";
import { useReferrer } from "@/lib/hooks";

/** localStorage key：暫存由 ?ref= 連結帶嚟、未綁定嘅推薦人地址 */
export const REF_KEY = "xtoki.ref";
const ADDR_RE = /^0x[a-fA-F0-9]{40}$/;

/**
 * 任何頁面經 `?ref=` 連結進入時：
 *   1. 將有效推薦人地址暫存落 localStorage（之後喺 /referral 一次性綁定）。
 *   2. 如果今個用家未綁定推薦人 → 自動跳轉去 /referral。
 * 掛喺 layout（Providers 內），全站生效。
 */
export function ReferralCapture() {
  const router = useRouter();
  const pathname = usePathname();
  const { address, isConnected } = useAccount();

  const [refParam, setRefParam] = useState<string | null>(null); // null = 冇 ?ref= param
  const [checked, setChecked] = useState(false);
  const handled = useRef(false);

  // mount：讀 ?ref=，有效就存低
  useEffect(() => {
    try {
      const ref = new URLSearchParams(window.location.search).get("ref");
      if (ref !== null) {
        if (ADDR_RE.test(ref)) localStorage.setItem(REF_KEY, ref.toLowerCase());
        setRefParam(ref);
      }
    } catch {
      /* ignore */
    }
    setChecked(true);
  }, []);

  // 只有經 ?ref= 連結嚟先去查鏈上推薦人（避免每頁都讀合約）
  const active = refParam !== null;
  const { data: referrer, isLoading } = useReferrer(active && address ? address : undefined);

  useEffect(() => {
    if (handled.current || !checked || !active) return;
    if (pathname === "/referral") {
      handled.current = true;
      return;
    }
    // 已連錢包但仲未讀到推薦人狀態 → 等多陣，避免錯誤跳轉已綁定用家
    if (isConnected && isLoading) return;

    handled.current = true;
    const bound = isConnected && !!referrer && referrer !== ZERO_ADDRESS;
    // 已有推薦人 → 淨係清走 ?ref= param；未綁定 → 跳去 referral page
    router.replace(bound ? pathname : "/referral");
  }, [checked, active, pathname, isConnected, isLoading, referrer, router]);

  return null;
}
