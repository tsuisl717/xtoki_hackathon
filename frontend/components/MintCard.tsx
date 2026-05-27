"use client";

import { useEffect, useMemo, useState } from "react";
import { formatEther, maxUint256, parseEther } from "viem";
import { useAccount, useBalance, useReadContract, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import {
  erc20Abi,
  explorerAddress,
  HOOK_ADDRESS,
  MAX_SQRT_PRICE,
  POOL_FEE,
  POOL_TICK_SPACING,
  TOKEN_ADDRESS,
  SWAP_ROUTER_ADDRESS,
  swapRouterAbi,
  tokiAbi,
  ZERO_ADDRESS,
} from "@/lib/contracts";
import { parseXToki, shortAddr } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { usePrice } from "@/lib/price";
import { BondingCurveChart } from "@/components/BondingCurveChart";

const SCALE_R = 1e15; // 對應合約 Toki.SCALE_R
const K = 1e9 / SCALE_R; // OKB per sqrt(token)：priceAt(n) = sqrt(n)·K
const priceAt = (n: number) => Math.sqrt(Math.max(n, 0)) * K;
const FEE = 0.003; // 0.3% mint fee
const SELL_FEE = 0.006; // 賣出約 0.6%（0.3% hook + 0.3% LP），未計滑點
const QUICK = [0.01, 0.05, 0.1]; // OKB
const SELL_PCT = [25, 50, 100]; // % of xToki balance

const fmtTok = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

// Uniswap 交易頁（二級買賣 xToki/OKB）。outputCurrency 預填 xToki。
const UNISWAP_SWAP = `https://app.uniswap.org/swap?outputCurrency=${TOKEN_ADDRESS}`;

/** Swap-style 籌碼 widget：mint = OKB 經 bonding curve 買；sell = xToki 經 v4 池賣返 OKB。左圖右 widget。 */
export function MintCard() {
  const { address, isConnected } = useAccount();
  const { data: okb, refetch: refetchOkb } = useBalance({ address });
  const { price: okbUsd } = usePrice();
  const { t } = useI18n();

  const [mode, setMode] = useState<"mint" | "sell">("mint");
  const [amount, setAmount] = useState("0.05"); // OKB（mint）
  const [sellAmt, setSellAmt] = useState(""); // xToki（sell）

  const { data: ts, refetch: refetchTs } = useReadContract({
    address: TOKEN_ADDRESS,
    abi: tokiAbi,
    functionName: "totalSupply",
    query: { refetchInterval: 5000 },
  });
  const { data: xtokiBal, refetch: refetchXt } = useReadContract({
    address: TOKEN_ADDRESS,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address, refetchInterval: 5000 },
  });
  const { data: allowance, refetch: refetchAllow } = useReadContract({
    address: TOKEN_ADDRESS,
    abi: erc20Abi,
    functionName: "allowance",
    args: address ? [address, SWAP_ROUTER_ADDRESS] : undefined,
    query: { enabled: !!address },
  });

  const { writeContract, data: hash, isPending, reset } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (!isSuccess) return;
    refetchTs();
    refetchOkb();
    refetchXt();
    refetchAllow();
    reset();
  }, [isSuccess, refetchTs, refetchOkb, refetchXt, refetchAllow, reset]);

  const busy = isPending || confirming;
  const n0 = ts !== undefined ? Number(ts as bigint) / 1e18 : 0;
  const usd = okbUsd != null && okbUsd > 0;
  const fmtP = (okbPrice: number) => (usd ? `$${(okbPrice * (okbUsd as number)).toFixed(5)}` : `${okbPrice.toFixed(6)} OKB`);

  // ── mint ──
  const okbWei = (() => {
    try {
      return parseXToki(amount);
    } catch {
      return 0n;
    }
  })();
  const okbIn = Number(amount) || 0;

  const preview = useMemo(() => {
    if (okbIn <= 0) return null;
    const net = okbIn * (1 - FEE);
    const n1 = Math.pow(Math.pow(n0, 1.5) + (net * 1.5) / K, 2 / 3);
    const tokiOut = n1 - n0;
    if (!(tokiOut > 0)) return null;
    const avg = okbIn / tokiOut; // OKB per xToki（含 fee）
    const spotBefore = priceAt(n0);
    const impact = spotBefore > 0 ? (priceAt(n1) / spotBefore - 1) * 100 : 0;
    const vsSpot = spotBefore > 0 ? (avg / spotBefore - 1) * 100 : 0;
    return { tokiOut, avg, impact, vsSpot };
  }, [okbIn, n0]);

  function onMint() {
    if (!address || okbWei <= 0n) return;
    writeContract({ address: TOKEN_ADDRESS, abi: tokiAbi, functionName: "mint", value: okbWei });
  }
  function onMax() {
    if (!okb) return;
    setAmount(Math.max(0, Number(okb.formatted) - 0.005).toFixed(4)); // 留少少做 gas
  }

  // ── sell（v4 池 swap xToki→OKB）──
  const xtBal = (xtokiBal as bigint | undefined) ?? 0n;
  const allow = (allowance as bigint | undefined) ?? 0n;
  const sellWei = (() => {
    try {
      return sellAmt.trim() ? parseEther(sellAmt) : 0n;
    } catch {
      return 0n;
    }
  })();
  const sellTok = Number(sellAmt) || 0;
  const needApprove = sellWei > 0n && allow < sellWei;
  const tooMuch = sellWei > xtBal;
  const canSell = sellWei > 0n && !tooMuch && !needApprove && !busy;

  const sellPreview = useMemo(() => {
    if (sellTok <= 0) return null;
    const spot = priceAt(n0); // OKB per xToki
    const gross = sellTok * spot;
    return { est: gross * (1 - SELL_FEE), spot, fee: gross * 0.003 }; // fee = 0.3% → 金庫
  }, [sellTok, n0]);

  function onApprove() {
    if (!address) return;
    writeContract({ address: TOKEN_ADDRESS, abi: erc20Abi, functionName: "approve", args: [SWAP_ROUTER_ADDRESS, maxUint256] });
  }
  function onSell() {
    if (!address || !canSell) return;
    writeContract({
      address: SWAP_ROUTER_ADDRESS,
      abi: swapRouterAbi,
      functionName: "swap",
      args: [
        { currency0: ZERO_ADDRESS, currency1: TOKEN_ADDRESS, fee: POOL_FEE, tickSpacing: POOL_TICK_SPACING, hooks: HOOK_ADDRESS },
        { zeroForOne: false, amountSpecified: -sellWei, sqrtPriceLimitX96: MAX_SQRT_PRICE - 1n }, // 賣 xToki(1)→OKB(0)，exactInput
        { takeClaims: false, settleUsingBurn: false },
        "0x",
      ],
    });
  }

  const Tab = ({ m, label }: { m: "mint" | "sell"; label: string }) => (
    <button
      onClick={() => setMode(m)}
      className={`flex-1 rounded-sm py-1.5 text-xs font-bold lowercase transition ${
        mode === m ? "bg-xtoki-accent/15 text-xtoki-accent" : "text-gray-500 hover:text-gray-300"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="card space-y-4 p-4 sm:space-y-5 sm:p-6">
      <div>
        <div className="text-lg font-extrabold text-gray-100">{t("faucet.title")}</div>
        <p className="mt-1 text-xs text-gray-500">{t("faucet.intro")}</p>
      </div>

      <div className="sm:grid block items-stretch gap-4 sm:gap-5 lg:grid-cols-3">
        {/* 左：bonding curve 圖（佔 2/3）— 未連錢包都顯示。
            手機要俾明確高度（h-full chart 喺冇定高 grid cell 度會塌），lg 先交返 grid stretch。 */}
        <div className="h-56 sm:h-72 lg:col-span-2 lg:h-auto">
          <BondingCurveChart />
        </div>

        {/* 右：swap-style widget（佔 1/3） */}
        <div className="rounded-md border border-xtoki-border bg-black/20 p-3">
          {/* mint / sell 切換 */}
          <div className="mb-3 flex gap-1 rounded-md border border-xtoki-border bg-black/40 p-1">
            <Tab m="mint" label={t("mint.tabMint")} />
            <Tab m="sell" label={t("mint.tabSell")} />
          </div>

          {mode === "mint" ? (
            <>
              {/* pay / bal */}
              <div className="flex items-center justify-between text-[11px] lowercase text-gray-500">
                <span>{t("mint.pay")}</span>
                <span>
                  {t("mint.bal")}: {okb ? Number(okb.formatted).toFixed(4) : isConnected ? "…" : "—"}
                </span>
              </div>

              {/* amount input */}
              <div className="mt-1 flex items-center gap-2 rounded-md border border-xtoki-border bg-black/40 px-3 py-2.5">
                <input
                  className="min-w-0 flex-1 bg-transparent text-lg font-bold tabular-nums text-gray-100 outline-none sm:text-2xl"
                  type="number"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <button onClick={onMax} className="text-[11px] font-bold lowercase text-xtoki-accent hover:brightness-110">
                  {t("mint.max")}
                </button>
                <span className="text-sm font-semibold text-gray-400">OKB</span>
              </div>

              {/* quick chips */}
              <div className="mt-2 flex gap-1.5">
                {QUICK.map((q) => (
                  <button
                    key={q}
                    onClick={() => setAmount(String(q))}
                    className="flex-1 rounded-sm border border-xtoki-border py-1 text-[11px] tabular-nums text-gray-300 hover:border-xtoki-accent/40 hover:bg-white/5"
                  >
                    {q}
                  </button>
                ))}
              </div>

              {/* live quote */}
              {preview && (
                <div className="mt-3 space-y-1.5 rounded-md border border-xtoki-border/60 bg-black/30 p-3 text-xs">
                  <div className="leading-relaxed">
                    <span className="font-semibold text-xtoki-accent">{t("mint.minting")}</span>{" "}
                    <b className="tabular-nums text-gray-100">{fmtTok(preview.tokiOut)} xToki</b>{" "}
                    <span className="text-gray-500">{t("mint.for")}</span>{" "}
                    <b className="tabular-nums text-gray-100">{okbIn} OKB</b>
                  </div>
                  <div className="text-gray-500">
                    {t("mint.priceImpact")}: <span className="tabular-nums text-gray-300">{preview.impact.toFixed(2)}%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500">
                      {t("mint.avg")} <span className="tabular-nums text-gray-300">{fmtP(preview.avg)}</span>
                    </span>
                    {preview.vsSpot > 0.01 && (
                      <span className="tabular-nums text-xtoki-accent2">
                        +{preview.vsSpot.toFixed(2)}% {t("mint.vsSpot")}
                      </span>
                    )}
                  </div>
                  <a href={UNISWAP_SWAP} target="_blank" rel="noreferrer" className="inline-block text-xtoki-accent hover:underline">
                    {t("mint.tradeUni")} →
                  </a>
                </div>
              )}

              {/* action */}
              <div className="mt-3">
                {isConnected ? (
                  <button className="btn-accent w-full" onClick={onMint} disabled={busy || okbWei <= 0n}>
                    {busy ? t("faucet.minting") : t("mint.action")}
                  </button>
                ) : (
                  <div className="flex justify-center">
                    <ConnectButton />
                  </div>
                )}
              </div>

              {isSuccess && <p className="mt-2 text-center text-sm text-xtoki-up">{t("faucet.success")}</p>}

              {/* footer：實際 call 嘅合約 */}
              <p className="mt-3 text-center text-[10px] leading-relaxed text-gray-600">
                {t("mint.callsVia")}
                <br />
                <a href={explorerAddress(TOKEN_ADDRESS) ?? "#"} target="_blank" rel="noreferrer" className="font-mono hover:text-xtoki-accent">
                  {shortAddr(TOKEN_ADDRESS)}
                </a>
              </p>
            </>
          ) : (
            <>
              {/* sell / bal */}
              <div className="flex items-center justify-between text-[11px] lowercase text-gray-500">
                <span>{t("mint.receive")}</span>
                <span>
                  {t("mint.bal")}: {isConnected ? fmtTok(Number(formatEther(xtBal))) : "—"} xToki
                </span>
              </div>

              {/* amount input（xToki） */}
              <div className="mt-1 flex items-center gap-2 rounded-md border border-xtoki-border bg-black/40 px-3 py-2.5">
                <input
                  className="min-w-0 flex-1 bg-transparent text-lg font-bold tabular-nums text-gray-100 outline-none sm:text-2xl"
                  type="number"
                  inputMode="decimal"
                  placeholder="0"
                  value={sellAmt}
                  onChange={(e) => setSellAmt(e.target.value)}
                />
                <button
                  onClick={() => setSellAmt(formatEther(xtBal))}
                  className="text-[11px] font-bold lowercase text-xtoki-accent hover:brightness-110"
                >
                  {t("mint.max")}
                </button>
                <span className="text-sm font-semibold text-gray-400">xToki</span>
              </div>

              {/* quick % chips */}
              <div className="mt-2 flex gap-1.5">
                {SELL_PCT.map((p) => (
                  <button
                    key={p}
                    onClick={() => setSellAmt(formatEther((xtBal * BigInt(p)) / 100n))}
                    disabled={xtBal === 0n}
                    className="flex-1 rounded-sm border border-xtoki-border py-1 text-[11px] tabular-nums text-gray-300 hover:border-xtoki-accent/40 hover:bg-white/5 disabled:opacity-40"
                  >
                    {p}%
                  </button>
                ))}
              </div>

              {/* est quote */}
              {sellPreview && (
                <div className="mt-3 space-y-1.5 rounded-md border border-xtoki-border/60 bg-black/30 p-3 text-xs">
                  <div className="leading-relaxed">
                    <span className="font-semibold text-xtoki-accent">{t("mint.sellEst")}</span>{" "}
                    <b className="tabular-nums text-gray-100">{sellPreview.est.toFixed(5)} OKB</b>{" "}
                    <span className="text-gray-500">({t("mint.beforeSlip")})</span>
                  </div>
                  <div className="text-gray-500">
                    {t("mint.avg")} <span className="tabular-nums text-gray-300">{fmtP(sellPreview.spot)}</span>
                  </div>
                  <div className="flex items-center justify-between text-gray-500">
                    <span>{t("mint.feeLine")}</span>
                    <span className="tabular-nums text-gray-400">≈ {sellPreview.fee.toFixed(5)} OKB</span>
                  </div>
                  <p className="leading-relaxed text-xtoki-down">{t("mint.sellThin")}</p>
                </div>
              )}

              {/* action */}
              <div className="mt-3">
                {!isConnected ? (
                  <div className="flex justify-center">
                    <ConnectButton />
                  </div>
                ) : tooMuch ? (
                  <button className="btn-accent w-full" disabled>
                    {t("mint.insufficient")}
                  </button>
                ) : needApprove ? (
                  <button className="btn-accent w-full" onClick={onApprove} disabled={busy}>
                    {busy ? t("mint.approving") : t("mint.approve")}
                  </button>
                ) : (
                  <button className="btn-accent w-full" onClick={onSell} disabled={!canSell}>
                    {busy ? t("mint.selling") : t("mint.sellAction")}
                  </button>
                )}
              </div>

              {isSuccess && <p className="mt-2 text-center text-sm text-xtoki-up">{t("mint.sellSuccess")}</p>}

              {/* footer：賣出經 v4 池 */}
              <p className="mt-3 text-center text-[10px] leading-relaxed text-gray-600">
                {t("mint.sellVia")}
                <br />
                <a href={explorerAddress(SWAP_ROUTER_ADDRESS) ?? "#"} target="_blank" rel="noreferrer" className="font-mono hover:text-xtoki-accent">
                  {shortAddr(SWAP_ROUTER_ADDRESS)}
                </a>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
