"use client";

import { useState, type CSSProperties, type Ref } from "react";
import { BRAND, COLOR, HANDLE, SITE_HOST } from "@/lib/brand";
import { chainLine } from "@/lib/chains";
import { formatCount, formatEth, formatPct, formatSignedEth } from "@/lib/money";
import type { PnlCard } from "@/lib/types";
import { Wordmark } from "@/components/wordmark";

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 675;

export const cardFrameStyle: CSSProperties = {
  width: CARD_WIDTH,
  height: CARD_HEIGHT,
  background: `radial-gradient(820px 420px at 100% 0%, rgba(214,255,74,0.14), transparent 55%), linear-gradient(165deg, #121a14 0%, ${COLOR.ink} 52%, #0c140f 100%)`,
  boxShadow: `inset 0 0 0 1px rgba(214,255,74,0.35)`,
  color: COLOR.text,
};

export function PnlCardView({
  card,
  cardRef,
  hideImage = false,
  elementId = "pnl-card",
}: {
  card: PnlCard;
  cardRef?: Ref<HTMLDivElement>;
  hideImage?: boolean;
  elementId?: string;
}) {
  const total = card.totalWei == null ? null : BigInt(card.totalWei);
  const tone = toneFor(total);
  const floorText = card.floor ? `${formatEth(BigInt(card.floor.wei))} ETH` : "Unavailable";
  const avgText = card.bought.avgWei ? `${formatEth(BigInt(card.bought.avgWei))} ETH` : "—";

  return (
    <div ref={cardRef} id={elementId} style={cardFrameStyle} className="relative overflow-hidden">
      <div className="relative flex h-full flex-col px-12 py-8">
        <header className="flex items-center justify-between">
          <Wordmark className="text-[22px]" />
          <div className="max-w-[460px] text-right">
            <p className="font-mono text-[18px] tracking-normal text-[#d6ff4a]">{card.wallet.short}</p>
            {card.wallet.count > 1 ? (
              <p className="mt-1 font-mono text-[12px] leading-5 tracking-normal text-[#93a394]">
                {card.wallet.shorts.join(" · ")}
              </p>
            ) : null}
          </div>
        </header>

        <div className="mt-6 flex items-center gap-5">
          <CollectionMark name={card.collection.name} imageUrl={hideImage ? null : card.collection.imageUrl} />
          <div className="min-w-0">
            <h2 className="font-display text-[40px] leading-none font-semibold tracking-normal">
              {card.collection.name}
            </h2>
            <p className="mt-2 text-[16px] tracking-normal text-[#b7c4b4]">{chainLine(card.collection.chains)}</p>
          </div>
        </div>

        <div className="mt-auto flex items-end justify-between gap-10 pt-6">
          <div className="min-w-0">
            <p className="font-mono text-[20px] tracking-[0.14em] text-[#d6ff4a]">TOTAL PNL</p>
            <p
              className="mt-3 font-display text-[112px] leading-none font-medium tracking-normal whitespace-nowrap"
              style={{ color: tone }}
            >
              {total == null ? "—" : formatSignedEth(total)}
              <span className="ml-4 text-[42px] font-medium tracking-normal">ETH</span>
            </p>
            <p className="mt-5 font-display text-[54px] leading-none font-medium tracking-normal whitespace-nowrap" style={{ color: tone }}>
              {formatPct(card.roiPct)}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <SplitLine label="Unrealised" wei={card.unrealizedWei} />
              <SplitLine label="Realised" wei={card.realizedWei} />
            </div>
          </div>

          <div className="w-[340px] shrink-0">
            <StatRow label="Bought" primary={formatCount(card.bought.count)} secondary={`${formatEth(BigInt(card.bought.spentWei))} ETH spent`} />
            <StatRow label="Sold" primary={formatCount(card.sold.count)} secondary={`${formatEth(BigInt(card.sold.receivedWei))} ETH received`} />
            <StatRow
              label="Held"
              primary={formatCount(card.held.count)}
              secondary={card.held.valueWei == null ? "value unavailable" : `${formatEth(BigInt(card.held.valueWei))} ETH at floor`}
            />
            <StatRow label="Floor" primary={floorText} />
            <StatRow label="Avg cost" primary={avgText} />
          </div>
        </div>

        <footer className="mt-6 flex items-end justify-between gap-8 border-t border-[#d6ff4a]/20 pt-4">
          <p className="max-w-[640px] text-[14px] leading-5 tracking-normal text-[#93a394]">
            {card.cardNote ?? "Marked at the collection floor. Not financial advice."}
          </p>
          <div className="shrink-0 text-right font-mono text-[13px] leading-5 tracking-normal text-[#93a394]">
            <p className="font-display text-[15px] font-semibold tracking-normal text-[#d6ff4a]">{BRAND}</p>
            <p>{HANDLE}</p>
            <p>{SITE_HOST}</p>
          </div>
        </footer>
      </div>
    </div>
  );
}

export function EmptyCard({ loading }: { loading: boolean }) {
  return (
    <div style={cardFrameStyle} className="relative overflow-hidden">
      <div className="flex h-full flex-col justify-between px-12 py-10">
        <Wordmark className="text-[28px]" />
        <div>
          <p className="max-w-[760px] font-display text-[64px] leading-none font-medium tracking-normal">
            {loading ? "Reading the market." : "One wallet. One collection."}
          </p>
          <p className="mt-4 text-[18px] tracking-normal text-[#b7c4b4]">
            {loading ? "Sales, mints, holdings, and the floor." : "Profit in green. Loss in red."}
          </p>
        </div>
        <p className="font-mono text-[14px] tracking-normal text-[#93a394]">
          {HANDLE} · {SITE_HOST}
        </p>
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
        className="flex h-[88px] w-[88px] shrink-0 items-center justify-center rounded-2xl bg-[#1a241c] font-display text-[36px] font-semibold tracking-normal text-[#d6ff4a]"
        style={{ boxShadow: "inset 0 0 0 1px rgba(214,255,74,0.45)" }}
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
      className="h-[88px] w-[88px] shrink-0 rounded-2xl object-cover"
      style={{ boxShadow: "0 0 0 1px rgba(214,255,74,0.55)" }}
    />
  );
}

function StatRow({ label, primary, secondary }: { label: string; primary: string; secondary?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-6 border-b border-[#d6ff4a]/15 py-2">
      <p className="font-mono text-[12px] tracking-[0.14em] text-[#93a394] uppercase">{label}</p>
      <div className="text-right">
        <p className="font-mono text-[18px] leading-none tracking-normal text-[#f4f7ef]">{primary}</p>
        {secondary ? <p className="mt-1 font-mono text-[13px] tracking-normal text-[#b7c4b4]">{secondary}</p> : null}
      </div>
    </div>
  );
}

function SplitLine({ label, wei }: { label: string; wei: string | null }) {
  const value = wei == null ? null : BigInt(wei);
  const tone = toneFor(value);
  return (
    <p className="flex items-baseline gap-4 whitespace-nowrap">
      <span className="w-[168px] font-display text-[22px] font-medium tracking-normal text-[#93a394]">{label}</span>
      <span className="font-display text-[32px] leading-none font-medium tracking-normal" style={{ color: tone }}>
        {value == null ? "—" : `${formatSignedEth(value)} ETH`}
      </span>
    </p>
  );
}

function toneFor(value: bigint | null): string {
  if (value == null) return COLOR.muted;
  if (value > 0n) return COLOR.profit;
  if (value < 0n) return COLOR.loss;
  return COLOR.text;
}
