import { COLOR } from "@/lib/brand";

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-display text-[1.15rem] leading-none font-semibold tracking-normal ${className}`}>
      <span style={{ color: COLOR.lime }}>40yr</span>
      <span style={{ color: COLOR.text }}>degen</span>
      <span style={{ color: COLOR.muted }}> PnL</span>
    </span>
  );
}
