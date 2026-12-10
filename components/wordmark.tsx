import { COLOR } from "@/lib/brand";

export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-[22%] font-display leading-none font-extrabold tracking-[-0.07em]"
      style={{
        width: size,
        height: size,
        background: COLOR.lime,
        color: COLOR.ink,
        fontSize: Math.round(size * 0.46),
      }}
    >
      40
    </span>
  );
}

export function Wordmark({ mark = 28, className = "" }: { mark?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-[1.15rem] leading-none font-extrabold tracking-[-0.04em] ${className}`}>
      <BrandMark size={mark} />
      <span>
        <span style={{ color: COLOR.lime }}>40yr</span>
        <span style={{ color: COLOR.text }}>degen</span>
        <span style={{ color: COLOR.muted }}> PnL</span>
      </span>
    </span>
  );
}
