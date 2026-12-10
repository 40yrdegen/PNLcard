"use client";

import { useState, type CSSProperties, type Ref } from "react";
import { chainLine } from "@/lib/chains";
import {
  formatCount,
  formatEth,
  formatPct,
  formatSignedEth,
  formatUsdFromWei,
} from "@/lib/money";
import type { PnlCard } from "@/lib/types";

export const cardFrameStyle: CSSProperties = {
  width: 1200,
  height: 675,
  background:
    "radial-gradient(920px 460px at 0% 0%, rgba(232,201,138,0.2), rgba(232,201,138,0) 58%), linear-gradient(165deg, #171c26 0%, #0c0e13 48%, #14190f 100%)",
  boxShadow: "inset 0 0 0 1px rgba(232,201,138,0.34)",
  color: "#f4f1ea",
};

export function PnlCardView({
  card,
  cardRef,
  hideImage = false,
}: {
  card: PnlCard;
  cardRef?: Ref<HTMLDivElement>;
  hideImage?: boolean;
}) {
  const floor = card.floor ? `${formatEth(BigInt(card.floor.wei))} ETH` : "Unavailable";
  const usd = card.ethUsd;

  return (
    <div ref={cardRef} style={cardFrameStyle} className="relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(rgba(244,241,234,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(244,241,234,0.035) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage: "linear-gradient(180deg, rgba(0,0,0,0.55), transparent 72%)",
        }}
      />
      <div className="relative flex h-full flex-col px-11 py-9">
        <header className="flex items-start justify-between gap-8">
          <div className="flex min-w-0 items-center gap-5">
            <CollectionMark name={card.collection.name} imageUrl={hideImage ? null : card.collection.imageUrl} />
            <div className="min-w-0">
              <p className="font-mono text-[12px] tracking-[0.28em] text-[#e8c98a]">COLLECTION PNL</p>
              <h2 className="mt-2 max-w-[620px] truncate text-[42px] leading-none font-semibold tracking-[-0.03em]">
                {card.collection.name}
              </h2>
              <p className="mt-3 text-[16px] text-[#b7c0d0]">
                {chainLine(card.collection.chains)}
                <span className="px-2 text-[#5c6576]">/</span>
                Floor {floor}
              </p>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-mono text-[12px] tracking-[0.22em] text-[#8b93a7]">WALLET</p>
            <p className="mt-2 font-mono text-[26px] tracking-tight">{card.wallet.short}</p>
          </div>
        </header>

        <div className="mt-8 grid flex-1 grid-cols-3 gap-5">
          <Activity
            label="Bought"
            count={card.bought.count}
            eth={card.bought.spentWei}
            usd={usd}
            detail={card.bought.avgWei ? `avg ${formatEth(BigInt(card.bought.avgWei))} ETH` : "no priced buys"}
          />
          <Activity
            label="Sold"
            count={card.sold.count}
            eth={card.sold.receivedWei}
            usd={usd}
            detail="received"
          />
          <Activity
            label="Holding"
            count={card.held.count}
            eth={card.held.valueWei}
            usd={usd}
            detail={card.floor ? "at collection floor" : "floor unavailable"}
          />
        </div>

        <div className="my-5 h-px bg-[#e8c98a]/25" />

        <div className="grid grid-cols-[1fr_1fr_1.15fr] gap-5">
          <PnlFigure label="Realized" wei={card.realizedWei} usd={usd} />
          <PnlFigure label="Unrealized" wei={card.unrealizedWei} usd={usd} />
          <PnlFigure label="Total" wei={card.totalWei} usd={usd} roi={card.roiPct} emphasize />
        </div>

        <footer className="mt-5 flex items-end justify-between gap-6 text-[13px] text-[#8b93a7]">
          <p className="max-w-[780px] leading-5">
            {card.cardNote ?? "Marked at the collection floor. Not financial advice."}
          </p>
          <a
            href={card.collection.openseaUrl}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 font-mono text-[13px] tracking-wide text-[#e8c98a]"
          >
            opensea.io
          </a>
        </footer>
      </div>
    </div>
  );
}

export function EmptyCard({ loading }: { loading: boolean }) {
  return (
    <div style={cardFrameStyle} className="relative overflow-hidden">
      <div className="flex h-full flex-col justify-between px-12 py-11">
        <p className="font-mono text-[12px] tracking-[0.28em] text-[#e8c98a]">PNLCARD</p>
        <div>
          <p className="max-w-[760px] text-[56px] leading-[0.95] font-semibold tracking-[-0.04em]">
            {loading ? "Reading the market." : "One wallet. One collection."}
          </p>
          <p className="mt-5 max-w-[560px] text-[18px] leading-7 text-[#b7c0d0]">
            {loading
              ? "Sales, mints, transfers, and the current floor."
              : "A 1200×675 card for what that wallet bought, sold, and still holds."}
          </p>
        </div>
        <p className="font-mono text-[13px] tracking-[0.16em] text-[#8b93a7]">OPENSEA · ETH</p>
      </div>
    </div>
  );
}

function CollectionMark({ name, imageUrl }: { name: string; imageUrl: string | null }) {
  const [failed, setFailed] = useState(false);
  const letter = name.trim().charAt(0).toUpperCase() || "•";
  if (!imageUrl || failed) {
    return (
      <div
        className="flex h-[104px] w-[104px] shrink-0 items-center justify-center rounded-2xl bg-[#222838] text-[40px] font-semibold text-[#e8c98a]"
        style={{ boxShadow: "inset 0 0 0 1px rgba(232,201,138,0.4)" }}
      >
        {letter}
      </div>
    );
  }
  return (
    // The bitmap has to stay a plain image so the PNG export can draw it.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={imageUrl}
      alt=""
      crossOrigin="anonymous"
      onError={() => setFailed(true)}
      className="h-[104px] w-[104px] shrink-0 rounded-2xl object-cover"
      style={{ boxShadow: "0 0 0 1px rgba(232,201,138,0.5)" }}
    />
  );
}

function Activity({
  label,
  count,
  eth,
  usd,
  detail,
}: {
  label: string;
  count: string;
  eth: string | null;
  usd: number | null;
  detail: string;
}) {
  const wei = eth == null ? null : BigInt(eth);
  return (
    <section className="rounded-2xl bg-[#090b10]/45 px-5 py-4" style={{ boxShadow: "inset 0 0 0 1px rgba(244,241,234,0.06)" }}>
      <p className="font-mono text-[12px] tracking-[0.2em] text-[#8b93a7] uppercase">{label}</p>
      <p className="mt-3 font-mono text-[40px] leading-none tracking-tight">{formatCount(count)}</p>
      <p className="mt-3 font-mono text-[20px] text-[#f4f1ea]">
        {wei == null ? "—" : `${formatEth(wei)} ETH`}
      </p>
      <p className="mt-1 text-[14px] text-[#b7c0d0]">
        {wei != null && usd != null ? formatUsdFromWei(wei, usd).replace(/^[+−]/, "") : detail}
      </p>
      <p className="mt-2 text-[13px] text-[#8b93a7]">{wei != null && usd != null ? detail : ""}</p>
    </section>
  );
}

function PnlFigure({
  label,
  wei,
  usd,
  roi,
  emphasize = false,
}: {
  label: string;
  wei: string | null;
  usd: number | null;
  roi?: string | null;
  emphasize?: boolean;
}) {
  const value = wei == null ? null : BigInt(wei);
  const color = value == null ? "#8b93a7" : value > 0n ? "#3ee0a2" : value < 0n ? "#ff6d86" : "#f4f1ea";
  return (
    <section className={emphasize ? "pl-5" : undefined} style={emphasize ? { boxShadow: "inset 1px 0 0 rgba(232,201,138,0.35)" } : undefined}>
      <p className="font-mono text-[12px] tracking-[0.2em] text-[#8b93a7] uppercase">{label}</p>
      <p className="mt-2 font-mono text-[34px] leading-none tracking-tight" style={{ color }}>
        {value == null ? "—" : formatSignedEth(value)}
      </p>
      <p className="mt-2 font-mono text-[15px] text-[#b7c0d0]">
        ETH
        {value != null && usd != null ? <span className="text-[#8b93a7]"> · {formatUsdFromWei(value, usd)}</span> : null}
        {emphasize ? <span style={{ color }}> · {formatPct(roi ?? null)}</span> : null}
      </p>
    </section>
  );
}
