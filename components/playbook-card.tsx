"use client";

import type { Ref } from "react";
import { CardFrame, CollectionMark } from "@/components/card-frame";
import { formatCount } from "@/lib/money";
import { displayDay } from "@/lib/playbook-codec";

export type PlaybookCardData = {
  name: string;
  imageUrl: string | null;
  /** Decimal ETH. "0" shows as FREE MINT. */
  price: string;
  supply?: number;
  limit?: number;
  count: number;
  flip: number;
  hold: number;
  targetLabel: string;
  note?: string;
  made: string;
};

export function PlaybookCardView({
  data,
  cardRef,
  hideImage = false,
}: {
  data: PlaybookCardData;
  cardRef?: Ref<HTMLDivElement>;
  hideImage?: boolean;
}) {
  const free = /^0+(\.0+)?$/.test(data.price);
  const tiles: { label: string; value: string }[] = [];
  if (data.supply != null) tiles.push({ label: "Supply", value: formatCount(BigInt(data.supply)) });
  if (data.limit != null) tiles.push({ label: "Wallet limit", value: formatCount(BigInt(data.limit)) });
  tiles.push({ label: "Minting", value: formatCount(BigInt(data.count)) });
  tiles.push({ label: "Target", value: data.targetLabel });

  return (
    <CardFrame
      cardRef={cardRef}
      elementId="playbook-card"
      badge={<Pill>MY MINT PLAYBOOK</Pill>}
      footerNote={data.made ? `Plan made ${displayDay(data.made)}. The receipt comes after the mint.` : "The receipt comes after the mint."}
    >
      <div className="mt-6 flex items-center gap-5">
        <CollectionMark name={data.name} imageUrl={hideImage ? null : data.imageUrl} />
        <div className="min-w-0">
          <h2 className="truncate font-display text-[40px] leading-none font-semibold tracking-normal">{data.name}</h2>
          <p className="mt-2 text-[16px] tracking-normal text-[#b7c4b4]">Mint playbook</p>
        </div>
      </div>

      <div className="mt-auto min-w-0 pt-4">
        <p className="font-mono text-[20px] tracking-[0.14em] text-[#d6ff4a]">MINT PRICE</p>
        <p className="mt-3 font-display text-[112px] leading-none font-medium tracking-normal whitespace-nowrap">
          {free ? (
            "FREE MINT"
          ) : (
            <>
              {data.price}
              <span className="ml-4 text-[42px] font-medium tracking-normal">ETH</span>
            </>
          )}
        </p>
        <p className="mt-5 font-display text-[34px] leading-none font-medium tracking-normal whitespace-nowrap">
          Mint {data.count} · Flip {data.flip} · Hold {data.hold}
        </p>
        {data.note ? (
          <p className="mt-3 max-w-[1000px] truncate text-[20px] leading-7 tracking-normal text-[#b7c4b4]">
            &ldquo;{data.note}&rdquo;
          </p>
        ) : null}
      </div>

      <div className="mt-6 grid gap-4" style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}>
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-xl border border-[#d6ff4a]/20 bg-[#101612]/80 px-4 py-3">
            <p className="font-mono text-[12px] tracking-[0.14em] text-[#93a394] uppercase">{tile.label}</p>
            <p className="mt-1 truncate font-mono text-[26px] leading-8 tracking-normal text-[#f4f7ef]">{tile.value}</p>
          </div>
        ))}
      </div>
    </CardFrame>
  );
}

/** Lime pill with dark text, top right of the card. */
export function Pill({ children }: { children: string }) {
  return (
    <span className="rounded-full bg-[#d6ff4a] px-4 py-2 font-mono text-[14px] leading-none font-semibold tracking-[0.14em] text-[#07140a]">
      {children}
    </span>
  );
}
