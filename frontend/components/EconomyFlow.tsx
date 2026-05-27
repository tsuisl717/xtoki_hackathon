"use client";

import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";

type TagKind = "treasury" | "burn" | "ref" | "pol";

const TAG_CLS: Record<TagKind, string> = {
  treasury: "bg-xtoki-accent/15 text-xtoki-accent",
  burn: "bg-xtoki-down/15 text-xtoki-down",
  ref: "bg-xtoki-accent2/15 text-xtoki-accent2",
  pol: "bg-xtoki-up/15 text-xtoki-up",
};

function Tag({ kind, children }: { kind: TagKind; children: ReactNode }) {
  return (
    <span className={`mr-1.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${TAG_CLS[kind]}`}>
      {children}
    </span>
  );
}

function SourceCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col rounded-md border border-xtoki-border bg-black/30 p-3">
      <div className="text-sm font-bold text-gray-100">{title}</div>
      <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-gray-400">{children}</ul>
    </div>
  );
}

/** 經濟模型 flow chart：mint / 對戰 / swap 三條 0.3% + 通縮，全部滙入金庫穩價。放喺 mint section 下面。 */
export function EconomyFlow() {
  const { t } = useI18n();
  return (
    <section className="card p-6">
      <div className="label mb-1">{t("econ.title")}</div>
      <p className="mb-4 text-xs text-gray-500">{t("econ.subtitle")}</p>

      {/* 三個來源 */}
      <div className="grid gap-3 sm:grid-cols-3">
        <SourceCard title={t("econ.mintT")}>
          <li>
            <Tag kind="treasury">{t("econ.tagTreasury")}</Tag>
            {t("econ.mintFee")}
          </li>
          <li>
            <Tag kind="pol">{t("econ.tagPol")}</Tag>
            {t("econ.mintPol")}
          </li>
        </SourceCard>

        <SourceCard title={t("econ.battleT")}>
          <li>{t("econ.battleWin")}</li>
          <li>
            <Tag kind="burn">{t("econ.tagBurn")}</Tag>
            {t("econ.battleBurn")}
          </li>
          <li>
            <Tag kind="ref">{t("econ.tagRef")}</Tag>
            {t("econ.battleRef")}
          </li>
        </SourceCard>

        <SourceCard title={t("econ.swapT")}>
          <li>
            <Tag kind="treasury">{t("econ.tagTreasury")}</Tag>
            {t("econ.swapFee")}
          </li>
        </SourceCard>
      </div>

      {/* 滙流箭咀 */}
      <div className="my-2 flex items-center justify-center gap-2 text-[11px] text-gray-500">
        <span className="h-px w-8 bg-xtoki-border" />
        {t("econ.flowTo")}
        <span className="h-px w-8 bg-xtoki-border" />
      </div>

      {/* 金庫 */}
      <div className="rounded-md border border-xtoki-accent/30 bg-xtoki-accent/5 p-4">
        <div className="text-sm font-bold text-xtoki-accent">{t("econ.treasuryT")}</div>
        <p className="mt-1 text-xs text-gray-300">{t("econ.treasuryAcc")}</p>
        <p className="mt-1 text-xs leading-relaxed text-gray-400">{t("econ.treasuryOps")}</p>
      </div>

      <p className="mt-3 text-center text-[11px] text-xtoki-down/80">{t("econ.burnNote")}</p>
    </section>
  );
}
