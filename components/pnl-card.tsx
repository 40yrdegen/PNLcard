"use client";

import { useState, type CSSProperties, type Ref } from "react";
import { BRAND, COLOR, HANDLE, SITE_HOST } from "@/lib/brand";
import { chainLine } from "@/lib/chains";
import {
  formatCount,
  formatEth,
  formatPct,
  formatSignedEth,
  formatUsdFromWei,
} from "@/lib/money";
import type { PnlCard } from "@/lib/types";
import { BrandMark } from "@/components/wordmark";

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
}: {
  card: PnlCard;
  cardRef?: Ref<HTMLDivElement>;
  hideImage?: boolean;
}) {
  const floor = card.floor ? `${formatEth(BigInt(card.floor.wei))} ETH` : "Unavailable";
  const usd = card.ethUsd;
  const total = card.totalWei == null ? null : BigInt(card.totalWei);
  const tone = toneFor(total);

  return (
    <div ref={cardRef} id="pnl-card" style={cardFrameStyle} className="relative overflow-hidden">
      <div className="relative flex h-full flex-col px-10 py-8">
        <div className="flex min-h-0 flex-1 gap-8">
          <div className="flex w-[340px] shrink-0 flex-col">
            <div className="flex items-center gap-4">
              <CollectionMark name={card.collection.name} imageUrl={hideImage ? null : card.collection.imageUrl} />
              <div className="min-w-0">
                <h2 className="font-display text-[30px] leading-[0.95] font-extrabold tracking-[-0.04em]">
                  {card.collection.name}
                </h2>
                <p className="mt-2 text-[15px] text-[#b7c4b4]">
                  {chainLine(card.collection.chains)}
                </p>
                <p className="mt-1 font-mono text-[14px] text-[#d6ff4a]">Floor {floor}</p>
              </div>
            </div>
            <p className="mt-5 font-mono text-[22px] tracking-tight">{card.wallet.short}</p>
            <div className="mt-auto grid gap-3">
              <Stat
                label="Bought"
                count={card.bought.count}
                eth={card.bought.spentWei}
                detail={card.bought.avgWei ? `avg ${formatEth(BigInt(card.bought.avgWei))}` : "no priced buys"}
              />
              <Stat label="Sold" count={card.sold.count} eth={card.sold.receivedWei} detail="received" />
              <Stat
                label="Holding"
                count={card.held.count}
                eth={card.held.valueWei}
                detail={card.floor ? "at floor" : "floor unavailable"}
              />
            </div>
          </div>

          <div className="flex min-w-0 flex-1 flex-col justify-center">
            <p className="font-mono text-[13px] tracking-[0.28em] text-[#d6ff4a]">TOTAL PNL</p>
            <p className="mt-2 font-display text-[104px] leading-[0.88] font-extrabold tracking-[-0.05em]" style={{ color: tone }}>
              {total == null ? "—" : formatSignedEth(total)}
            </p>
            <p className="mt-3 font-mono text-[22px] text-[#c5d0c2]">ETH</p>
            <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-2">
              <p className="font-display text-[52px] leading-none font-extrabold tracking-[-0.04em]" style={{ color: tone }}>
                {formatPct(card.roiPct)}
              </p>
              <p className="pb-1 font-mono text-[28px]" style={{ color: tone }}>
                {total != null && usd != null ? formatUsdFromWei(total, usd) : "ROI"}
              </p>
            </div>
            <div className="mt-8 grid grid-cols-2 gap-6">
              <SmallPnl label="Realized" wei={card.realizedWei} usd={usd} />
              <SmallPnl label="Unrealized" wei={card.unrealizedWei} usd={usd} />
            </div>
          </div>
        </div>

        <footer className="mt-5 flex items-end justify-between gap-6">
          <p className="max-w-[620px] text-[14px] leading-5 text-[#93a394]">
            {card.cardNote ?? "Marked at the collection floor. Not financial advice."}
          </p>
          <div className="shrink-0 text-right font-mono text-[13px] leading-5 text-[#93a394]">
            <p className="font-display text-[15px] font-extrabold tracking-[-0.03em] text-[#d6ff4a]">{BRAND}</p>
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
        <div className="flex items-center gap-3">
          <BrandMark size={36} />
          <p className="font-display text-[28px] font-extrabold tracking-[-0.04em]">
            <span className="text-[#d6ff4a]">40yr</span>degen <span className="text-[#93a394]">PnL</span>
          </p>
        </div>
        <div>
          <p className="max-w-[760px] font-display text-[64px] leading-[0.92] font-extrabold tracking-[-0.05em]">
            {loading ? "Reading the market." : "One wallet. One collection."}
          </p>
          <p className="mt-4 text-[18px] text-[#b7c4b4]">
            {loading ? "Sales, mints, holdings, and the floor." : "Profit in green. Loss in red."}
          </p>
        </div>
        <p className="font-mono text-[14px] text-[#93a394]">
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
        className="flex h-[92px] w-[92px] shrink-0 items-center justify-center rounded-2xl bg-[#1a241c] font-display text-[40px] font-extrabold text-[#d6ff4a]"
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
      className="h-[92px] w-[92px] shrink-0 rounded-2xl object-cover"
      style={{ boxShadow: "0 0 0 1px rgba(214,255,74,0.55)" }}
    />
  );
}

function Stat({
  label,
  count,
  eth,
  detail,
}: {
  label: string;
  count: string;
  eth: string | null;
  detail: string;
}) {
  const wei = eth == null ? null : BigInt(eth);
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-[#d6ff4a]/15 pt-2">
      <p className="font-mono text-[11px] tracking-[0.18em] text-[#93a394] uppercase">{label}</p>
      <p className="text-right font-mono text-[15px]">
        {formatCount(count)}
        <span className="text-[#b7c4b4]"> · {wei == null ? "—" : `${formatEth(wei)} ETH`}</span>
        <span className="mt-0.5 block text-[12px] text-[#93a394]">{detail}</span>
      </p>
    </div>
  );
}

function SmallPnl({ label, wei, usd }: { label: string; wei: string | null; usd: number | null }) {
  const value = wei == null ? null : BigInt(wei);
  const tone = toneFor(value);
  return (
    <div>
      <p className="font-mono text-[11px] tracking-[0.18em] text-[#93a394] uppercase">{label}</p>
      <p className="mt-1 font-mono text-[26px] leading-none" style={{ color: tone }}>
        {value == null ? "—" : formatSignedEth(value)}
      </p>
      <p className="mt-1 font-mono text-[13px] text-[#93a394]">
        {value != null && usd != null ? formatUsdFromWei(value, usd) : "ETH"}
      </p>
    </div>
  );
}

function toneFor(value: bigint | null): string {
  if (value == null) return COLOR.muted;
  if (value > 0n) return COLOR.profit;
  if (value < 0n) return COLOR.loss;
  return COLOR.text;
}
