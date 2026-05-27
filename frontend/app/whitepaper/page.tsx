"use client";

import type { ReactNode } from "react";
import { explorerAddress, TOKEN_ADDRESS, GAME_ADDRESS, TARGET_CHAIN_ID } from "@/lib/contracts";
import { useI18n } from "@/lib/i18n";

function Section({ tag, children }: { tag: string; children: ReactNode }) {
  return (
    <section className="card p-6">
      <div className="label mb-3">{tag}</div>
      <div className="space-y-2 text-sm leading-relaxed text-gray-300">{children}</div>
    </section>
  );
}

const Hi = ({ children }: { children: ReactNode }) => <span className="font-semibold text-xtoki-accent">{children}</span>;

function AddrRow({ label, addr }: { label: string; addr: string }) {
  const href = addr.startsWith("0x") ? explorerAddress(addr) : null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-xtoki-border py-2 first:border-t-0">
      <span className="text-gray-400">{label}</span>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="font-mono text-xs text-xtoki-accent hover:underline">
          {addr}
        </a>
      ) : (
        <span className="font-mono text-xs text-gray-300">{addr}</span>
      )}
    </div>
  );
}

export default function WhitepaperPage() {
  const { locale } = useI18n();
  const en = locale === "en";
  const chainName = TARGET_CHAIN_ID === 196 ? "X Layer mainnet (196)" : TARGET_CHAIN_ID === 1952 ? "X Layer testnet (1952)" : `chain ${TARGET_CHAIN_ID}`;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-gray-100">{en ? "xToki — Whitepaper" : "xToki — 白皮书"}</h1>
        <p className="mt-1 text-sm text-gray-500">
          {en
            ? "Fully on-chain OKB/USD prediction duels, powered by a bonding-curve chip token on X Layer (Uniswap v4)."
            : "X Layer 上完全链上的 OKB/USD 预测对战，以 bonding-curve 筹码代币驱动（Uniswap v4）。"}
        </p>
      </div>

      <Section tag={en ? "1 · Overview" : "1 · 概述"}>
        {en ? (
          <p>
            <Hi>xToki</Hi> is a fully on-chain prediction game on X Layer. Players mint the chip token (xToki) with native
            OKB along a bonding curve, then stake it to predict whether <Hi>OKB/USD</Hi> rises or falls over a{" "}
            <Hi>100-block (~3 min)</Hi> window. The winner takes the pot; every settlement burns a slice of xToki, making the
            token deflationary.
          </p>
        ) : (
          <p>
            <Hi>xToki</Hi> 是 X Layer 上完全链上的预测游戏。玩家用 native OKB 沿 bonding curve mint 筹码代币 xToki，再押注预测{" "}
            <Hi>OKB/USD</Hi> 在 <Hi>100 个 block（约 3 分钟）</Hi>内升或跌。赢家全取彩池；每次结算都会销毁部分 xToki，令代币通缩。
          </p>
        )}
      </Section>

      <Section tag={en ? "2 · Token — xToki" : "2 · 代币 xToki"}>
        {en ? (
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Hard cap <Hi>21,000,000 xToki</Hi> — no pre-mint, no team allocation; 100% minted by users via the curve.</li>
            <li>Price curve <Hi>p(s) = √s / SCALE</Hi> (sqrt / concave): early mints appreciate fast. Minting all 21M raises ~64k OKB.</li>
            <li>Mint with native OKB → <Hi>0.3%</Hi> fee to the treasury, <Hi>99.7%</Hi> to the reserve (protocol-owned liquidity backing).</li>
          </ul>
        ) : (
          <ul className="list-disc space-y-1.5 pl-5">
            <li>硬上限 <Hi>21,000,000 xToki</Hi> —— 无 pre-mint、无团队预留；100% 由用户经曲线 mint。</li>
            <li>价格曲线 <Hi>p(s) = √s / SCALE</Hi>（sqrt / concave）：前期升得快。Mint 满 21M 约募 64k OKB。</li>
            <li>用 native OKB mint → <Hi>0.3%</Hi> 手续费入金库，<Hi>99.7%</Hi> 入储备（协议自有流动性 backing）。</li>
          </ul>
        )}
      </Section>

      <Section tag={en ? "3 · Prediction Duels" : "3 · 预测对战"}>
        {en ? (
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Player A opens a duel, stakes xToki, picks <Hi>UP</Hi> or <Hi>DOWN</Hi>; Player B joins the opposite side with an equal stake.</li>
            <li>At join, the OKB/USD price is locked as the start price and a 100-block countdown begins.</li>
            <li>At expiry anyone settles: higher than start → UP wins, lower → DOWN wins. Exactly equal → <Hi>no tie</Hi>; the timer extends until the next reading decides.</li>
            <li>Winner takes the whole pot minus a 0.3% fee.</li>
          </ul>
        ) : (
          <ul className="list-disc space-y-1.5 pl-5">
            <li>玩家 A 开盘、押 xToki、选 <Hi>UP</Hi> 或 <Hi>DOWN</Hi>；玩家 B 自动接相反方向，押同额。</li>
            <li>接单一刻锁定当前 OKB/USD 为起始价，开始计 100 个 block。</li>
            <li>到期任何人可结算：收市高于起始 → UP 赢，低于 → DOWN 赢。<Hi>没有和局</Hi>：刚好相等就延长，下一个读数定生死。</li>
            <li>赢家全取整个彩池（扣 0.3%）。</li>
          </ul>
        )}
      </Section>

      <Section tag={en ? "4 · Fees, Burn & Referral" : "4 · 费用、通缩与推荐"}>
        {en ? (
          <>
            <p>Three independent 0.3% flows:</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li><Hi>Mint</Hi>: 0.3% → treasury.</li>
              <li><Hi>Secondary trading</Hi> (xToki/OKB Uniswap v4 pool): 0.3% per swap → treasury (via TokiFeeHook).</li>
              <li><Hi>Duel</Hi>: 0.3% taken at the start — burned (deflation). With a referrer, 20% of that fee (≈0.06% of pot) goes to the referrer, the rest burns.</li>
            </ul>
          </>
        ) : (
          <>
            <p>三条独立的 0.3%：</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li><Hi>Mint</Hi>：0.3% → 金库。</li>
              <li><Hi>二级买卖</Hi>（xToki/OKB Uniswap v4 池）：每笔 swap 0.3% → 金库（经 TokiFeeHook）。</li>
              <li><Hi>对战</Hi>：开盘即抽 0.3% —— 销毁通缩。有推荐人则该费用的 20%（≈彩池 0.06%）给推荐人，其余烧掉。</li>
            </ul>
          </>
        )}
      </Section>

      <Section tag={en ? "5 · Treasury" : "5 · 金库"}>
        <p>
          {en
            ? "The treasury accumulates OKB from mint + swap fees. When the market price drifts from the curve, the treasury can (manually) buy back, mint, sell, or run campaigns to stabilize price and deepen liquidity."
            : "金库累积 mint + swap 的 OKB。当市价偏离曲线时，金库可（手动）回购 / 铸币 / 抛售 / 搞活动，稳定币价并加深流动性。"}
        </p>
      </Section>

      <Section tag={en ? "6 · Uniswap v4 Hook" : "6 · Uniswap v4 Hook"}>
        <p>
          {en
            ? "The xToki/OKB secondary pool runs on Uniswap v4 with a custom hook (TokiFeeHook) that skims a 0.3% trading fee to the treasury as ERC-6909 claims (gas-efficient). This is the core v4 integration."
            : "xToki/OKB 二级池建在 Uniswap v4 上，挂自定义 hook（TokiFeeHook），每笔交易抽 0.3% 以 ERC-6909 claims 形式归金库（省 gas）。这是核心 v4 整合。"}
        </p>
      </Section>

      <Section tag={en ? "7 · Oracle" : "7 · 预言机"}>
        <p>
          {en
            ? "OKB/USD comes from a push oracle (OkbPriceOracle): a settler feeds real Pyth Hermes OKB/USD on-chain, since X Layer has no native Pyth contract. Duels read this oracle for the start and settle prices — so the live ticker, start and settle prices are all the same source."
            : "OKB/USD 来自 push 预言机（OkbPriceOracle）：由 settler 把真实 Pyth Hermes OKB/USD 上链（X Layer 链上没有 Pyth 合约）。对战的起始价与结算价都读这个预言机 —— 即时报价、起始、结算同源一致。"}
        </p>
      </Section>

      <Section tag={en ? "8 · Trust & Risks" : "8 · 信任与风险"}>
        {en ? (
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Escrowed funds (stakes, payouts, refunds) are protected by the contract — the owner cannot touch player balances or pots.</li>
            <li>Trust assumptions: the oracle updater (settler) is trusted to feed honest prices; the treasury controls the reserve.</li>
            <li>This is a demo. Not financial advice.</li>
          </ul>
        ) : (
          <ul className="list-disc space-y-1.5 pl-5">
            <li>托管资金（押注、彩金、退款）受合约保护 —— owner 无法动用玩家余额或彩池。</li>
            <li>信任假设：预言机 updater（settler）被信任会喂诚实价格；金库控制储备。</li>
            <li>此为 demo，并非投资建议。</li>
          </ul>
        )}
      </Section>

      <Section tag={en ? "9 · Contracts" : "9 · 合约"}>
        <div className="text-xs">
          <AddrRow label={en ? "Network" : "网络"} addr={chainName} />
          <AddrRow label={en ? "Game (xToki)" : "对战合约 (xToki)"} addr={GAME_ADDRESS} />
          <AddrRow label={en ? "Token (xToki)" : "代币 (xToki)"} addr={TOKEN_ADDRESS} />
        </div>
      </Section>
    </div>
  );
}
