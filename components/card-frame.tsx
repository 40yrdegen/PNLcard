"use client";

import { useState, type CSSProperties, type ReactNode, type Ref } from "react";
import { BRAND, COLOR, HANDLE, SITE_HOST } from "@/lib/brand";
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

/**
 * The shared 1200 x 675 card: frame, wordmark header and branded footer.
 * Every tool card renders inside this so they read as one product.
 */
export function CardFrame({
  cardRef,
  elementId,
  badge,
  footerNote,
  children,
}: {
  cardRef?: Ref<HTMLDivElement>;
  elementId?: string;
  /** Optional element on the right of the header, such as a pill or stamp. */
  badge?: ReactNode;
  footerNote: ReactNode;
  children: ReactNode;
}) {
  return (
    <div ref={cardRef} id={elementId} style={cardFrameStyle} className="relative overflow-hidden">
      <div className="relative flex h-full flex-col px-12 py-8">
        <header className="flex items-center justify-between">
          <Wordmark className="text-[22px]" />
          {badge}
        </header>

        {children}

        <CardFooter note={footerNote} />
      </div>
    </div>
  );
}

export function CardFooter({ note }: { note: ReactNode }) {
  return (
    <footer className="mt-6 flex items-end justify-between gap-8 border-t border-[#d6ff4a]/20 pt-4">
      <p className="max-w-[640px] text-[14px] leading-5 tracking-normal text-[#93a394]">{note}</p>
      <div className="shrink-0 text-right font-mono text-[13px] leading-5 tracking-normal text-[#93a394]">
        <p className="font-display text-[15px] font-semibold tracking-normal text-[#d6ff4a]">{BRAND}</p>
        <p>{HANDLE}</p>
        <p>{SITE_HOST}</p>
      </div>
    </footer>
  );
}

/** Collection thumbnail with a letter tile fallback, so a failed image never breaks the PNG export. */
export function CollectionMark({ name, imageUrl }: { name: string; imageUrl: string | null }) {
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

export function StatRow({ label, primary, secondary }: { label: string; primary: string; secondary?: string }) {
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

export function toneFor(value: bigint | null): string {
  if (value == null) return COLOR.muted;
  if (value > 0n) return COLOR.profit;
  if (value < 0n) return COLOR.loss;
  return COLOR.text;
}
