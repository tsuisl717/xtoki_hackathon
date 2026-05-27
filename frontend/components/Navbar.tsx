"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { ClaimButton } from "./ClaimButton";
import { XTokiBalance } from "./XTokiBalance";
import { LangSwitch } from "./LangSwitch";
import { useIsOwner } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { IS_MAINNET } from "@/lib/contracts";
import { EthPriceTicker } from "./EthPriceTicker";

const links = [
  { href: "/", labelKey: "nav.lobby" },
  { href: "/create", labelKey: "nav.create" },
  { href: "/leaderboard", labelKey: "nav.leaderboard" },
  { href: "/referral", labelKey: "nav.referral" },
  { href: "/claim", labelKey: "nav.claim" },
  { href: "/whitepaper", labelKey: "nav.whitepaper" },
];

export function Navbar() {
  const pathname = usePathname();
  const isOwner = useIsOwner();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  // 換頁就收埋 mobile menu
  useEffect(() => setOpen(false), [pathname]);

  // 主網：隱藏 admin 入口（testnet-only）
  const navLinks =
    isOwner && !IS_MAINNET ? [...links, { href: "/admin", labelKey: "nav.admin" }] : links;

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <header className="sticky top-0 z-40 border-b border-xtoki-border bg-xtoki-bg/80 backdrop-blur">
      <div className="mx-auto flex w-full max-w-7xl items-center gap-2 px-4 py-2 sm:gap-3 sm:py-3">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <Image
            src="/image/xtoki_text1.png"
            alt="xToki"
            width={128}
            height={128}
            priority
            className="mx-0 -my-6 h-16 w-16 rounded-full sm:-mx-4 sm:-my-8 sm:h-24 sm:w-24"
          />
          <span className="hidden text-[11px] tracking-wider text-xtoki-dim lg:inline">
            100-block okb/usd
          </span>
        </Link>

        {/* desktop nav（≥lg 先 inline，細螢幕用 hamburger）*/}
        <nav className="hidden items-center gap-0.5 text-sm lg:flex">
          {navLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`rounded-sm px-3 py-1.5 transition ${
                isActive(l.href) ? "bg-xtoki-accent/10 text-xtoki-accent" : "text-gray-400 hover:text-gray-100"
              }`}
            >
              {t(l.labelKey)}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <div className="hidden lg:block">
            <EthPriceTicker />
          </div>
          <div className="hidden lg:block">
            <XTokiBalance />
          </div>
          <LangSwitch />
          {/* claim badge 喺手機霸位（撐爆 navbar 闊度）→ 收落 hamburger menu，sm+ 先喺 topbar 顯示 */}
          <div className="hidden sm:block">
            <ClaimButton />
          </div>
          <ConnectButton
            showBalance={false}
            chainStatus="icon"
            accountStatus={{ smallScreen: "avatar", largeScreen: "address" }}
          />

          {/* hamburger（<lg 先見）*/}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label="menu"
            aria-expanded={open}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-xtoki-border text-gray-300 hover:border-xtoki-accent/40 hover:text-gray-100 lg:hidden"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {open ? <path d="M6 6l12 12M6 18L18 6" /> : <path d="M3 6h18M3 12h18M3 18h18" />}
            </svg>
          </button>
        </div>
      </div>

      {/* mobile dropdown */}
      {open && (
        <nav className="border-t border-xtoki-border bg-xtoki-bg/95 px-3 py-2 lg:hidden">
          <div className="grid grid-cols-2 gap-1">
            {navLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`rounded-md px-3 py-2.5 text-sm font-medium transition ${
                  isActive(l.href)
                    ? "bg-xtoki-accent/10 text-xtoki-accent"
                    : "text-gray-300 hover:bg-white/5"
                }`}
              >
                {t(l.labelKey)}
              </Link>
            ))}
          </div>
          <div className="mt-2 border-t border-xtoki-border pt-2">
            {/* claim badge（mobile-only；sm+ 已喺 topbar）*/}
            <div className="mb-2 sm:hidden">
              <ClaimButton />
            </div>
            <div className="flex items-center justify-between">
              <XTokiBalance />
              <EthPriceTicker />
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
