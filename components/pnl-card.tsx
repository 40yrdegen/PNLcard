"use client";

import type { Ref } from "react";
import { HANDLE, SITE_HOST } from "@/lib/brand";
import { chainLine } from "@/lib/chains";
import { formatCount, formatEth, formatPct, formatSignedEth } from "@/lib/money";
import type { PnlCard } from "@/lib/types";
import { Wordmark } from "@/components/wordmark";
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  CardFrame,
  CollectionMark,
  StatRow,
  cardFrameStyle,
  toneFor,
} from "@/components/card-frame";

export { CARD_HEIGHT, CARD_WIDTH, cardFrameStyle };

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
    <CardFrame
      cardRef={cardRef}
      elementId={elementId}
      footerNote={card.cardNote ?? "Marked at the collection floor. Not financial advice."}
    >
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
          <StatRow label="Mint / Bought" primary={formatCount(card.bought.count)} secondary={`${formatEth(BigInt(card.bought.spentWei))} ETH spent`} />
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
    </CardFrame>
  );
}

export function EmptyCard({
  loading,
  title,
  detail,
}: {
  loading: boolean;
  /** Overrides the idle headline, for example when a lookup is rate limited. */
  title?: string;
  detail?: string;
}) {
  const headline = title ?? (loading ? "Reading the market." : "One wallet. One collection.");
  const subline = detail ?? (loading ? "Sales, mints, holdings, and the floor." : "Profit in green. Loss in red.");
  return (
    <div style={cardFrameStyle} className="relative overflow-hidden">
      <div className="flex h-full flex-col justify-between px-12 py-10">
        <Wordmark className="text-[28px]" />
        <div>
          <p className="max-w-[760px] font-display text-[64px] leading-none font-medium tracking-normal">{headline}</p>
          <p className="mt-4 text-[18px] tracking-normal text-[#b7c4b4]">{subline}</p>
        </div>
        <p className="font-mono text-[14px] tracking-normal text-[#93a394]">
          {HANDLE} · {SITE_HOST}
        </p>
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
