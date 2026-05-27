"use client";

import { useState } from "react";
import { useReadContract } from "wagmi";
import { TOKEN_ADDRESS, tokiAbi } from "@/lib/contracts";
import { useI18n } from "@/lib/i18n";
import { usePrice } from "@/lib/price";

const MAX_SUPPLY = 21_000_000; // xToki 硬上限
const SCALE_R = 1e15; // 對應合約 Toki.SCALE_R
// sqrt bonding curve（concave）：p(n) = sqrt(n)·1e9/SCALE_R OKB per xToki
const priceAt = (supplyToki: number) => (Math.sqrt(Math.max(supplyToki, 0)) * 1e9) / SCALE_R;
const MAX_PRICE_OKB = priceAt(MAX_SUPPLY); // cap 現價（OKB）

const SAMPLES = 240; // sqrt 前期斜，密啲取樣先 smooth
const curve = Array.from({ length: SAMPLES + 1 }, (_, i) => {
  const n = (MAX_SUPPLY * i) / SAMPLES;
  return { n, p: priceAt(n) };
});

const teal = "rgb(45,212,191)";
// X 軸 = 價格（0→max，linear；OKB→USD 係比例縮放，位置唔變、淨係軸數值單位變）
// Y 軸 = 供應（0 喺底 → 21M 喺頂）
const X = (pOkb: number) => (Math.min(Math.max(pOkb, 0), MAX_PRICE_OKB) / MAX_PRICE_OKB) * 100;
const Y = (n: number) => 100 - (Math.min(Math.max(n, 0), MAX_SUPPLY) / MAX_SUPPLY) * 100;
const curvePath = "M " + curve.map((pt) => `${X(pt.p).toFixed(3)},${Y(pt.n).toFixed(3)}`).join(" L ");

const fmtSupply = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : n.toFixed(0);

/** Mint section 嘅 bonding curve 圖：Y=供應(0→21M)、X=價格(USD)、軸數值 + hover。 */
export function BondingCurveChart() {
  const { t } = useI18n();
  const { price: okbUsd } = usePrice(); // OKB/USD（Pyth Hermes），未到手 = null
  const { data: ts } = useReadContract({
    address: TOKEN_ADDRESS,
    abi: tokiAbi,
    functionName: "totalSupply",
    query: { refetchInterval: 5000 },
  });
  const supply = ts !== undefined ? Number(ts as bigint) / 1e18 : 0;

  // hover：滑鼠橫向 = 價格比例 fx；supply ∝ price² ⇒ activeSupply = fx²·MAX
  const [hoverFrac, setHoverFrac] = useState<number | null>(null);
  const activeSupply = hoverFrac === null ? supply : hoverFrac * hoverFrac * MAX_SUPPLY;
  const activePriceOkb = priceAt(activeSupply);
  const ax = X(activePriceOkb);
  const ay = Y(activeSupply);

  const usd = okbUsd != null && okbUsd > 0;
  const toDisp = (pOkb: number) => (usd ? pOkb * (okbUsd as number) : pOkb);
  const fmtPrice = (pOkb: number) => (usd ? `$${toDisp(pOkb).toFixed(5)}` : `${pOkb.toFixed(6)} OKB`);
  const fmtXTick = (pOkb: number, first: boolean) =>
    first ? (usd ? "$0" : "0") : usd ? `$${toDisp(pOkb).toFixed(4)}` : pOkb.toFixed(5);

  // 已 mint 區域：曲線下方、價格 0 → 當前
  const areaPts = curve
    .filter((pt) => pt.n <= activeSupply)
    .map((pt) => `${X(pt.p).toFixed(3)},${Y(pt.n).toFixed(3)}`);
  const areaPath =
    activeSupply > 0 ? `M 0,100 L ${areaPts.join(" L ")} L ${ax.toFixed(3)},${ay.toFixed(3)} L ${ax.toFixed(3)},100 Z` : "";

  const yTicks = [MAX_SUPPLY, MAX_SUPPLY / 2, 0]; // 供應：頂 → 底
  const xTicks = [0, MAX_PRICE_OKB / 2, MAX_PRICE_OKB]; // 價格：左 → 右

  function onMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = (e.clientX - rect.left) / rect.width;
    setHoverFrac(Math.min(Math.max(frac, 0), 1));
  }

  return (
    <div className="flex h-full flex-col rounded-md bg-black/30 p-3">
      <div className="mb-1 flex items-baseline justify-between">
        <span className="label">{t("faucet.curve")}</span>
        <span className="text-[11px] tabular-nums text-xtoki-accent">
          {fmtSupply(activeSupply)} xToki · {fmtPrice(activePriceOkb)}
        </span>
      </div>

      <div className="flex min-h-[150px] flex-1 gap-1">
        {/* Y 軸：供應 */}
        <div className="flex w-12 flex-col justify-between py-0.5 text-right text-[9px] tabular-nums text-gray-500">
          {yTicks.map((n, i) => (
            <span key={i}>{i === yTicks.length - 1 ? "0" : fmtSupply(n)}</span>
          ))}
        </div>

        <div className="flex flex-1 flex-col">
          <div
            className="relative flex-1 cursor-crosshair"
            onMouseMove={onMove}
            onMouseLeave={() => setHoverFrac(null)}
          >
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
              {[0, 50].map((y) => (
                <line key={y} x1="0" y1={y} x2="100" y2={y} stroke="rgba(255,255,255,0.06)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              ))}
              {areaPath && <path d={areaPath} fill="rgba(45,212,191,0.16)" />}
              {/* sqrt bonding curve（supply vs price，凸）：240 點 = smooth */}
              <path d={curvePath} fill="none" stroke={teal} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              {/* active 垂直線（價格位置） */}
              <line x1={ax} y1="0" x2={ax} y2="100" stroke="rgba(255,255,255,0.4)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
            </svg>

            {/* active 點：HTML overlay（SVG 拉伸會變橢圓）。座標 = viewBox 百分比。 */}
            <div
              className="pointer-events-none absolute z-10 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-black bg-xtoki-accent shadow"
              style={{ left: `${ax}%`, top: `${ay}%` }}
            />

            {hoverFrac !== null && (
              <div
                className="pointer-events-none absolute top-1 z-10 -translate-x-1/2 whitespace-nowrap rounded-sm border border-xtoki-border bg-black/90 px-1.5 py-0.5 text-[9px] tabular-nums text-gray-200"
                style={{ left: `${Math.min(Math.max(ax, 12), 88)}%` }}
              >
                {fmtSupply(activeSupply)} xToki · {fmtPrice(activePriceOkb)}
              </div>
            )}
          </div>

          {/* X 軸：價格（USD） */}
          <div className="mt-0.5 flex justify-between text-[9px] tabular-nums text-gray-500">
            {xTicks.map((p, i) => (
              <span key={i}>{fmtXTick(p, i === 0)}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
