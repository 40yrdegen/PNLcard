"use client";

import type { Ref } from "react";
import { CardFrame, CollectionMark } from "@/components/card-frame";
import { Pill } from "@/components/playbook-card";
import { formatUnits } from "@/lib/amount";
import { COLOR } from "@/lib/brand";
import type { MoverCard } from "@/lib/load-mover";
import { formatMove } from "@/lib/mover";

export function MoverCardView({
  card,
  day,
  cardRef,
  hideImage = false,
}: {
  card: MoverCard;
  /** "27 Dec 2026", the visitor's today. */
  day: string;
  cardRef?: Ref<HTMLDivElement>;
  hideImage?: boolean;
}) {
  const floor = card.floor;
  const pct = card.change ? Number(card.change.pct) : null;
  const tone = pct == null ? COLOR.muted : pct > 0 ? COLOR.profit : pct < 0 ? COLOR.loss : COLOR.text;
  const note = [
    day ? `Floor from OpenSea on ${day}.` : "Floor from OpenSea.",
    card.change ? "24h move compares the lowest early sale in the last 24h with the floor." : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <CardFrame cardRef={cardRef} elementId="mover-card" badge={<Pill>FLOOR MOVER</Pill>} footerNote={note}>
      <div className="mt-6 flex items-center gap-5">
        <CollectionMark name={card.collection.name} imageUrl={hideImage ? null : card.collection.imageUrl} />
        <div className="min-w-0">
          <h2 className="truncate font-display text-[40px] leading-none font-semibold tracking-normal">
            {card.collection.name}
          </h2>
          <p className="mt-2 text-[16px] tracking-normal text-[#b7c4b4]">
            {floor?.source === "best_listing" ? "Floor from the cheapest listing" : "Collection floor"}
          </p>
        </div>
      </div>

      <div className="mt-auto flex items-end justify-between gap-10 pt-4">
        <div className="min-w-0">
          <p className="font-mono text-[20px] tracking-[0.14em] text-[#d6ff4a]">FLOOR</p>
          <p className="mt-3 font-display text-[112px] leading-none font-medium tracking-normal whitespace-nowrap">
            {floor ? (
              <>
                {formatUnits(BigInt(floor.units), floor.symbol)}
                <span className="ml-4 text-[42px] font-medium tracking-normal">{floor.symbol}</span>
              </>
            ) : (
              "No floor"
            )}
          </p>
        </div>
        <div className="shrink-0 pb-2 text-right">
          <p className="font-mono text-[14px] tracking-[0.14em] text-[#93a394]">24H MOVE</p>
          {card.change ? (
            <>
              <p className="mt-2 font-display text-[64px] leading-none font-medium tracking-normal" style={{ color: tone }}>
                {formatMove(card.change.pct)}
              </p>
              <p className="mt-2 font-mono text-[14px] tracking-normal text-[#93a394]">
                based on {card.change.sales} sales
              </p>
            </>
          ) : (
            <p className="mt-3 max-w-[300px] font-display text-[28px] leading-8 font-medium tracking-normal text-[#93a394]">
              {card.changeNote ?? "Not enough sales in 24h"}
            </p>
          )}
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-[#d6ff4a]/20 bg-[#101612]/80 px-5 py-4">
        <p className="font-mono text-[12px] tracking-[0.14em] text-[#93a394] uppercase">Listings to 2x floor</p>
        <p className="mt-1 truncate font-display text-[30px] leading-9 font-medium tracking-normal text-[#f4f7ef]">
          {card.depth ? card.depth.line : "Listings unavailable"}
        </p>
      </div>
    </CardFrame>
  );
}
