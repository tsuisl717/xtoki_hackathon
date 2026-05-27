"use client";

import { useMemo } from "react";
import { useAccount } from "wagmi";
import { useLeaderboard } from "@/lib/hooks";
import { fmtXToki, shortAddr, winRate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export default function LeaderboardPage() {
  const { address } = useAccount();
  const { rows, isLoading } = useLeaderboard();
  const { t } = useI18n();

  const ranked = useMemo(() => {
    return rows
      .map((r) => {
        const net = r.stats.totalWon - r.stats.totalWagered; // 淨利（可為負）
        return { ...r, net };
      })
      .sort((a, b) => (b.net > a.net ? 1 : b.net < a.net ? -1 : 0));
  }, [rows]);

  return (
    <div>
      <h1 className="mb-1 text-2xl font-extrabold">{t("lb.title")}</h1>
      <p className="mb-6 text-sm text-gray-500">{t("lb.subtitle")}</p>

      {isLoading && ranked.length === 0 ? (
        <div className="py-20 text-center text-gray-500">{t("common.loading")}</div>
      ) : ranked.length === 0 ? (
        <div className="card py-16 text-center text-gray-500">{t("lb.empty")}</div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[460px] text-sm">
            <thead className="border-b border-xtoki-border text-left text-[11px] uppercase tracking-[0.14em] text-xtoki-dim">
              <tr>
                <th className="px-3 py-3 sm:px-4">#</th>
                <th className="px-3 py-3 sm:px-4">{t("lb.player")}</th>
                <th className="px-3 py-3 sm:px-4 text-center">{t("lb.wlt")}</th>
                <th className="px-3 py-3 sm:px-4 text-center">{t("lb.winRate")}</th>
                <th className="px-3 py-3 sm:px-4 text-right">{t("lb.net")}</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((r, i) => {
                const me = address && r.address.toLowerCase() === address.toLowerCase();
                const w = Number(r.stats.wins);
                const l = Number(r.stats.losses);
                const ti = Number(r.stats.ties);
                const positive = r.net >= 0n;
                const medal = ["🥇", "🥈", "🥉"][i] ?? `${i + 1}`;
                return (
                  <tr
                    key={r.address}
                    className={`border-b border-xtoki-border/50 ${me ? "bg-xtoki-accent/5" : ""}`}
                  >
                    <td className="px-3 py-3 sm:px-4 text-lg">{medal}</td>
                    <td className="px-3 py-3 sm:px-4 font-mono">
                      {shortAddr(r.address)}
                      {me && <span className="ml-2 text-[10px] text-xtoki-accent2">{t("common.you")}</span>}
                    </td>
                    <td className="px-3 py-3 sm:px-4 text-center text-gray-300">
                      <span className="text-xtoki-up">{w}</span> /{" "}
                      <span className="text-xtoki-down">{l}</span> /{" "}
                      <span className="text-gray-500">{ti}</span>
                    </td>
                    <td className="px-3 py-3 sm:px-4 text-center">{winRate(w, l, ti)}</td>
                    <td
                      className={`px-3 py-3 sm:px-4 text-right font-bold ${
                        positive ? "text-xtoki-up" : "text-xtoki-down"
                      }`}
                    >
                      {positive ? "+" : "−"}
                      {fmtXToki(r.net < 0n ? -r.net : r.net)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
