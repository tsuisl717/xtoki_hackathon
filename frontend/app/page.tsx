"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useAccount } from "wagmi";
import { useAllBattles } from "@/lib/hooks";
import { BattleCard } from "@/components/BattleCard";
import { MintCard } from "@/components/MintCard";
import { EconomyFlow } from "@/components/EconomyFlow";
import { BattleStatus } from "@/lib/constants";
import { useI18n } from "@/lib/i18n";

type Tab = "open" | "active" | "mine" | "all";
type SortKey = "new" | "pool";

const TABS: { key: Tab; dot?: string; star?: boolean }[] = [
  { key: "all" },
  { key: "open", dot: "bg-xtoki-accent" },
  { key: "active", dot: "bg-xtoki-accent2" },
  { key: "mine", star: true },
];

const PAGE_SIZE = 9;

export default function LobbyPage() {
  const { address } = useAccount();
  const { battles, isLoading } = useAllBattles();
  const { t, locale } = useI18n();
  const [tab, setTab] = useState<Tab>("all");
  const [sort, setSort] = useState<SortKey>("new");
  const [page, setPage] = useState(1);

  const me = address?.toLowerCase();
  const isMine = (b: (typeof battles)[number]) =>
    !!me && [b.playerA, b.playerB].some((p) => p.toLowerCase() === me);

  const counts = useMemo(
    () => ({
      open: battles.filter((b) => b.status === BattleStatus.Open).length,
      active: battles.filter((b) => b.status === BattleStatus.Active).length,
      all: battles.length,
      mine: battles.filter(isMine).length,
    }),
    [battles, me],
  );

  const filtered = useMemo(() => {
    const byTab =
      tab === "open"
        ? battles.filter((b) => b.status === BattleStatus.Open)
        : tab === "active"
          ? battles.filter((b) => b.status === BattleStatus.Active)
          : tab === "mine"
            ? battles.filter(isMine)
            : battles;
    return sort === "pool"
      ? [...byTab].sort((a, b) => (b.wager > a.wager ? 1 : b.wager < a.wager ? -1 : 0))
      : byTab;
  }, [battles, tab, me, sort]);

  // 換 tab / 排序就翻去第一頁
  useEffect(() => setPage(1), [tab, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const curPage = Math.min(page, pageCount);
  const pageItems = filtered.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);

  const up = (s: ReactNode) => <span className="text-xtoki-up">{s}</span>;
  const down = (s: ReactNode) => <span className="text-xtoki-down">{s}</span>;

  const howSteps: ReactNode[] =
    locale === "en"
      ? [
          <>
            <span className="text-gray-200">Open</span>: Player A stakes xToki and picks a direction —{" "}
            {up("UP (rise)")} or {down("DOWN (fall)")}.
          </>,
          <>
            <span className="text-gray-200">Join</span>: Player B automatically takes the opposite side. At
            join the current OKB/USD (Pyth oracle) is locked as the start price, a 0.3% fee is taken upfront
            (0.24% burned + up to 0.06% to referrers), and a 100-block (~3 min) countdown begins.
          </>,
          <>
            <span className="text-gray-200">Settle</span>: After 100 blocks anyone can settle — it reads
            OKB/USD from the oracle. Above start → {up("UP wins")}; below → {down("DOWN wins")}. Exactly equal
            → no tie: the countdown extends so the next reading decides.
          </>,
          <>
            <span className="text-gray-200">Claim</span>: The winner takes the whole pot (already net of the
            start-time 0.3%). No ties — there is always a winner.
          </>,
        ]
      : [
          <>
            <span className="text-gray-200">开盘</span>：玩家 A 投入 xToki，并选择预测方向 —{" "}
            {up("UP（升）")} 或 {down("DOWN（跌）")}。
          </>,
          <>
            <span className="text-gray-200">接单</span>：玩家 B
            自动接相反方向。接单一刻锁定当前 OKB/USD（Pyth 预言机）为起始价，并即时抽 0.3%（0.24% 烧 + 最多
            0.06% 给推荐人），开始计 100 个 block（约 3 分钟）。
          </>,
          <>
            <span className="text-gray-200">结算</span>：100 个 block 后任何人可结算 — 读 OKB/USD
            预言机。收市价高于起始价 → {up("UP 赢")}；低于 → {down("DOWN 赢")}。刚好相等 →
            没有和局：倒数延长，下一个读数定生死。
          </>,
          <>
            <span className="text-gray-200">领奖</span>：赢家全取整个彩池（已扣开盘抽的
            0.3%）。没有和局，所以一定有赢家。
          </>,
        ];

  return (
    <div>
      {/* Mint token */}
      <section className="mb-6">
        <MintCard />
      </section>

      {/* 經濟模型 flow chart */}
      <section className="mb-6">
        <EconomyFlow />
      </section>

      {/* How to play */}
      <section className="card mb-6 overflow-hidden p-6 sm:p-8">
        <div className="label mb-2">{t("lobby.howto.tag")}</div>
        <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-gray-400">
          {howSteps.map((node, i) => (
            <li key={i} className="flex gap-3">
              <span className="font-bold text-xtoki-accent">{i + 1}</span>
              <span>{node}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.map((tb) => {
          const active = tab === tb.key;
          return (
            <button
              key={tb.key}
              onClick={() => setTab(tb.key)}
              className={`flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-semibold transition ${
                active
                  ? "bg-xtoki-accent text-black"
                  : "border border-xtoki-border text-gray-300 hover:border-xtoki-accent/40 hover:bg-white/5"
              }`}
            >
              {tb.star ? (
                <span className={active ? "text-black" : "text-xtoki-accent2"}>★</span>
              ) : (
                <span className={`h-2 w-2 rounded-full ${active ? "bg-black/70" : tb.dot ?? "bg-gray-500"}`} />
              )}
              <span>{t(`tab.${tb.key}`)}</span>
              <span
                className={`ml-0.5 rounded-sm px-1.5 text-[10px] font-bold tabular-nums ${
                  active ? "bg-black/15 text-black" : "bg-white/10 text-gray-300"
                }`}
              >
                {counts[tb.key]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Grid */}
      {isLoading && battles.length === 0 ? (
        <div className="py-20 text-center text-gray-500">{t("lobby.loading")}</div>
      ) : filtered.length === 0 ? (
        <div className="card py-16 text-center text-gray-500">
          <p className="text-lg">{t("lobby.empty")}</p>
          <Link href="/create" className="btn-accent mt-4">
            {t("lobby.beFirst")}
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pageItems.map((b) => (
              <BattleCard key={b.id} battle={b} />
            ))}
          </div>

          {/* 分頁 + 排序 + 開盤 */}
          <div className="mt-6 flex flex-col gap-3 border-t border-xtoki-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              {pageCount > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={curPage <= 1}
                    className="rounded-sm border border-xtoki-border px-2 py-1 text-sm text-gray-300 transition hover:border-xtoki-accent/40 disabled:opacity-30"
                    aria-label={t("lobby.prev")}
                  >
                    ‹
                  </button>
                  <span className="text-xs tabular-nums text-gray-500">
                    {curPage} / {pageCount}
                  </span>
                  <button
                    onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                    disabled={curPage >= pageCount}
                    className="rounded-sm border border-xtoki-border px-2 py-1 text-sm text-gray-300 transition hover:border-xtoki-accent/40 disabled:opacity-30"
                    aria-label={t("lobby.next")}
                  >
                    ›
                  </button>
                </div>
              )}
              <label className="flex items-center gap-2 text-xs text-gray-500">
                <span>{t("lobby.sort")}</span>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortKey)}
                  className="rounded-sm border border-xtoki-border bg-black/40 px-2 py-1 text-gray-200 outline-none focus:border-xtoki-accent"
                >
                  <option value="new">{t("lobby.sort.new")}</option>
                  <option value="pool">{t("lobby.sort.pool")}</option>
                </select>
              </label>
            </div>
            <Link href="/create" className="btn-accent">
              {t("lobby.create")}
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
