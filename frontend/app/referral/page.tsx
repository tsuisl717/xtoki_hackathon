"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useAccount, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { explorerAddress, GAME_ADDRESS, xTokiAbi, ZERO_ADDRESS } from "@/lib/contracts";
import { useReferees, useReferralInfo, useReferrer } from "@/lib/hooks";
import { fmtXToki, shortAddr } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { REF_KEY } from "@/components/ReferralCapture";

const ADDR_RE = /^0x[a-fA-F0-9]{40}$/;

export default function ReferralPage() {
  const { address, isConnected } = useAccount();
  const { t } = useI18n();

  const { data: boundReferrer, refetch: refetchReferrer } = useReferrer(address);
  const { count, earned, bps, refetch: refetchInfo } = useReferralInfo(address);
  const { referees } = useReferees(address);

  const { writeContract, data: hash, isPending, reset } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash });
  const busy = isPending || confirming;

  const [pendingRef, setPendingRef] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);

  const bound = !!boundReferrer && boundReferrer !== ZERO_ADDRESS;

  useEffect(() => {
    if (address) setLink(`${window.location.origin}/?ref=${address}`);
  }, [address]);

  useEffect(() => {
    try {
      const p = localStorage.getItem(REF_KEY);
      setPendingRef(p && ADDR_RE.test(p) ? p : null);
    } catch {
      setPendingRef(null);
    }
  }, []);

  useEffect(() => {
    if (!isSuccess) return;
    refetchReferrer();
    refetchInfo();
    try {
      localStorage.removeItem(REF_KEY);
    } catch {
      /* ignore */
    }
    setPendingRef(null);
    setManual("");
    reset();
  }, [isSuccess, refetchReferrer, refetchInfo, reset]);

  function bind(ref: string) {
    setErr(null);
    const r = ref.trim();
    if (!ADDR_RE.test(r)) return setErr(t("ref.invalidAddr"));
    if (address && r.toLowerCase() === address.toLowerCase()) return setErr(t("ref.selfError"));
    writeContract({
      address: GAME_ADDRESS,
      abi: xTokiAbi,
      functionName: "setReferrer",
      args: [r as `0x${string}`],
    });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  }

  const pct = bps / 100;

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-1 text-2xl font-extrabold">{t("ref.title")}</h1>
      <p className="mb-6 text-sm text-gray-500">{t("ref.intro", { pct })}</p>

      {!isConnected ? (
        <div className="card flex flex-col items-center gap-4 py-16">
          <p className="text-gray-400">{t("ref.connectFirst")}</p>
          <ConnectButton />
        </div>
      ) : (
        <div className="space-y-6">
          {/* 你的推薦連結 */}
          <div className="card space-y-3 p-6">
            <div className="label">{t("ref.yourLink")}</div>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={link}
                onFocus={(e) => e.currentTarget.select()}
                className="input flex-1 truncate !py-2 !text-sm"
              />
              <button className="btn-accent !py-2" onClick={copy}>
                {copied ? t("ref.copied") : t("ref.copy")}
              </button>
            </div>

            {/* 統計 */}
            <div className="mt-2 grid grid-cols-3 gap-3">
              <Stat label={t("ref.statCount")} value={String(count)} />
              <Stat label={t("ref.statEarned")} value={`${fmtXToki(earned)}`} accent />
              <Stat label={t("ref.statRate")} value={t("ref.rateValue", { pct })} />
            </div>

            {/* 已推薦的玩家地址 */}
            {referees.length > 0 && (
              <div>
                <div className="label mb-1.5">{t("ref.refereeList")}</div>
                <div className="flex flex-wrap gap-1.5">
                  {referees.map((r) => (
                    <AddrLink
                      key={r}
                      addr={r}
                      className="rounded-sm border border-xtoki-border bg-black/30 px-2 py-1 font-mono text-xs text-gray-300 transition hover:border-xtoki-accent/50 hover:text-xtoki-accent"
                    >
                      {shortAddr(r)} ↗
                    </AddrLink>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 你的推薦人 */}
          <div className="card space-y-4 p-6">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-400">{t("ref.yourReferrer")}</span>
              {bound ? (
                <AddrLink
                  addr={boundReferrer as string}
                  className="font-mono text-sm font-bold text-gray-100 transition hover:text-xtoki-accent hover:underline"
                >
                  {shortAddr(boundReferrer as string)} ↗
                </AddrLink>
              ) : (
                <span className="font-mono text-sm font-bold text-gray-500">{t("ref.none")}</span>
              )}
            </div>

            {!bound && (
              <>
                {pendingRef && (
                  <div className="rounded-md border border-xtoki-accent/40 bg-xtoki-accent/10 p-3">
                    <div className="text-xs text-gray-400">{t("ref.pendingInvite")}</div>
                    <AddrLink
                      addr={pendingRef}
                      className="mt-1 block break-all font-mono text-sm text-gray-100 transition hover:text-xtoki-accent hover:underline"
                    >
                      {pendingRef}
                    </AddrLink>
                    <button className="btn-accent mt-3 w-full" onClick={() => bind(pendingRef)} disabled={busy}>
                      {busy ? t("ref.confirming") : t("ref.confirm")}
                    </button>
                  </div>
                )}

                <div>
                  <label className="mb-2 block text-xs text-gray-500">{t("ref.enterPrompt")}</label>
                  <div className="flex items-center gap-2">
                    <input
                      className="input flex-1 !py-2 !text-sm"
                      placeholder="0x…"
                      value={manual}
                      onChange={(e) => setManual(e.target.value)}
                    />
                    <button className="btn-ghost !py-2" onClick={() => bind(manual)} disabled={busy || !manual}>
                      {busy ? t("ref.confirming") : t("ref.bindBtn")}
                    </button>
                  </div>
                  {err && <p className="mt-2 text-xs text-xtoki-down">{err}</p>}
                </div>
              </>
            )}

            {bound && isSuccess && <p className="text-sm text-xtoki-up">{t("ref.bindSuccess")}</p>}
          </div>

          <div className="space-y-1 text-xs text-gray-600">
            <p>{t("ref.note")}</p>
            <p>{t("ref.claimHint")}</p>
          </div>
        </div>
      )}
    </div>
  );
}

/** 地址 → Etherscan 新分頁連結（冇瀏覽器嘅鏈就純文字）*/
function AddrLink({ addr, className, children }: { addr: string; className?: string; children: ReactNode }) {
  const href = explorerAddress(addr);
  if (!href) return <span className={className}>{children}</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer" title={addr} className={className}>
      {children}
    </a>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-md bg-black/30 p-3 text-center">
      <div className="label">{label}</div>
      <div className={`mt-1 text-lg font-bold ${accent ? "text-xtoki-accent" : "text-gray-100"}`}>{value}</div>
    </div>
  );
}
