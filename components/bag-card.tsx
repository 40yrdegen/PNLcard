"use client";

import { useState, type Ref } from "react";
import { CardFrame } from "@/components/card-frame";
import { Pill } from "@/components/playbook-card";
import { formatAmount, formatUnits, formatUsd } from "@/lib/amount";
import type { BagCard, BagHolding } from "@/lib/load-bag";

const THUMB = 148;

export function BagCardView({
  card,
  day,
  cardRef,
  hideImage = false,
}: {
  card: BagCard;
  day: string;
  cardRef?: Ref<HTMLDivElement>;
  hideImage?: boolean;
}) {
  const columns = card.holdings.length > 4 ? 3 : 2;
  const note = `${day ? `Floors from OpenSea on ${day}. ` : ""}Value at floor, not a sale price.`;
  const total = formatUnits(BigInt(card.totalEthUnits), "ETH");

  return (
    <CardFrame cardRef={cardRef} elementId="bag-card" badge={<Pill>MY ROBINHOOD BAG</Pill>} footerNote={note}>
      <div className="mt-6 flex min-h-0 flex-1 items-stretch justify-between gap-10">
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="font-mono text-[20px] tracking-[0.14em] text-[#d6ff4a]">TOTAL AT FLOOR</p>
          <p className="mt-3 font-display text-[104px] leading-none font-medium tracking-normal whitespace-nowrap text-[#d6ff4a]">
            {total}
            <span className="ml-4 text-[40px] font-medium tracking-normal">ETH</span>
          </p>
          {card.totalUsd != null ? (
            <p className="mt-3 font-mono text-[24px] tracking-normal text-[#b7c4b4]">about {formatUsd(card.totalUsd)}</p>
          ) : null}
          {card.separate.length > 0 ? (
            <p className="mt-2 truncate font-mono text-[16px] tracking-normal text-[#93a394]">
              Plus {card.separate.map((item) => item.label).join(", ")} at floor, not in the ETH total
            </p>
          ) : null}

          <div className="mt-auto grid grid-cols-[auto_minmax(0,1fr)] gap-4">
            <div className="rounded-xl border border-[#d6ff4a]/20 bg-[#101612]/80 px-4 py-3">
              <p className="font-mono text-[12px] tracking-[0.14em] text-[#93a394] uppercase">Collections</p>
              <p className="mt-1 font-mono text-[26px] leading-8 tracking-normal text-[#f4f7ef]">{card.collections}</p>
            </div>
            <div className="min-w-0 rounded-xl border border-[#d6ff4a]/20 bg-[#101612]/80 px-4 py-3">
              <p className="font-mono text-[12px] tracking-[0.14em] text-[#93a394] uppercase">Top bag</p>
              <p className="mt-1 truncate font-mono text-[26px] leading-8 tracking-normal text-[#f4f7ef]">
                {card.topBag
                  ? `${card.topBag.name} · ${formatUnits(BigInt(card.topBag.valueEthUnits), "ETH")} ETH`
                  : "None yet"}
              </p>
            </div>
          </div>
        </div>

        <div
          className="grid shrink-0 content-start gap-x-4 gap-y-3"
          style={{ gridTemplateColumns: `repeat(${columns}, ${THUMB}px)` }}
        >
          {card.holdings.map((holding) => (
            <HoldingTile key={holding.slug} holding={holding} hideImage={hideImage} />
          ))}
        </div>
      </div>
    </CardFrame>
  );
}

function HoldingTile({ holding, hideImage }: { holding: BagHolding; hideImage: boolean }) {
  const floor = formatAmount({ units: BigInt(holding.floor.units), symbol: holding.floor.symbol });
  return (
    <div className="min-w-0">
      <Thumb name={holding.name} imageUrl={hideImage ? null : holding.imageUrl} />
      <p className="mt-2 truncate text-[16px] leading-5 font-semibold tracking-normal text-[#f4f7ef]">{holding.name}</p>
      <p className="truncate font-mono text-[13px] leading-5 tracking-normal text-[#93a394]">
        {holding.count} × {floor}
      </p>
    </div>
  );
}

/** Thumbnail with a letter tile fallback, so a failed image never breaks the PNG export. */
function Thumb({ name, imageUrl }: { name: string; imageUrl: string | null }) {
  const [failed, setFailed] = useState(false);
  const letter = name.trim().charAt(0).toUpperCase() || "•";
  if (!imageUrl || failed) {
    return (
      <div
        className="flex items-center justify-center rounded-2xl bg-[#1a241c] font-display text-[56px] font-semibold tracking-normal text-[#d6ff4a]"
        style={{ width: THUMB, height: THUMB, boxShadow: "inset 0 0 0 1px rgba(214,255,74,0.45)" }}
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
      className="rounded-2xl object-cover"
      style={{ width: THUMB, height: THUMB, boxShadow: "0 0 0 1px rgba(214,255,74,0.55)" }}
    />
  );
}
