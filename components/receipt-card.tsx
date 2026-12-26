"use client";

import type { Ref } from "react";
import { CardFrame, CollectionMark, StatRow, toneFor } from "@/components/card-frame";
import { trimZeros } from "@/lib/captions";
import { STAMP_COLOR, type Grade, type Stamp } from "@/lib/grade";
import { formatCount, formatEth, formatSignedEth } from "@/lib/money";
import { displayDay, targetLabel, type Playbook } from "@/lib/playbook-codec";

export type ReceiptResult = {
  sold: number;
  avgSellWei: bigint | null;
  held: number;
  floorWei: bigint | null;
};

export function ReceiptCardView({
  plan,
  result,
  grade,
  gradedOn,
  cardRef,
  hideImage = false,
}: {
  plan: Playbook;
  result: ReceiptResult;
  grade: Grade;
  gradedOn: string;
  cardRef?: Ref<HTMLDivElement>;
  hideImage?: boolean;
}) {
  const free = /^0+(\.0+)?$/.test(plan.price);
  const tone = toneFor(grade.totalWei);
  const footer = gradedOn
    ? `Playbook made ${displayDay(plan.made)}. Graded ${displayDay(gradedOn)}. Held pieces marked at floor.`
    : `Playbook made ${displayDay(plan.made)}. Held pieces marked at floor.`;

  return (
    <CardFrame
      cardRef={cardRef}
      elementId="receipt-card"
      badge={grade.stamp ? <StampBadge stamp={grade.stamp} /> : <PartialBadge />}
      footerNote={footer}
    >
      <div className="mt-4 flex items-center gap-5">
        <CollectionMark name={plan.name} imageUrl={hideImage ? null : (plan.img ?? null)} />
        <div className="min-w-0">
          <p className="font-mono text-[20px] tracking-[0.14em] text-[#d6ff4a]">PLAYBOOK vs RESULT</p>
          <h2 className="mt-2 truncate font-display text-[40px] leading-none font-semibold tracking-normal">{plan.name}</h2>
        </div>
      </div>

      <div className="mt-auto grid grid-cols-[320px_minmax(0,1fr)] items-end gap-12 pt-4">
        <div>
          <p className="mb-1 font-mono text-[14px] tracking-[0.18em] text-[#93a394]">PLAN</p>
          <StatRow label="Mint" primary={formatCount(BigInt(plan.count))} secondary={free ? "free mint" : `at ${plan.price} ETH`} />
          <StatRow label="Flip" primary={formatCount(BigInt(plan.flip))} />
          <StatRow label="Hold" primary={formatCount(BigInt(plan.hold))} />
          <StatRow
            label="Target"
            primary={targetLabel(plan.target)}
            secondary={grade.targetWei != null && plan.target.endsWith("x") ? `${eth(grade.targetWei)} ETH each` : undefined}
          />
        </div>

        <div className="min-w-0">
          <p className="font-mono text-[14px] tracking-[0.18em] text-[#93a394]">RESULT</p>
          <p
            className="mt-2 font-display text-[104px] leading-none font-medium tracking-normal whitespace-nowrap"
            style={{ color: tone }}
          >
            {grade.totalWei == null ? (
              "Partial"
            ) : (
              <>
                {formatSignedEth(grade.totalWei)}
                <span className="ml-4 text-[40px] font-medium tracking-normal">ETH</span>
              </>
            )}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-x-8">
            <StatRow label="Sold" primary={formatCount(BigInt(result.sold))} />
            <StatRow label="Avg sell" primary={result.sold > 0 && result.avgSellWei != null ? `${eth(result.avgSellWei)} ETH` : "None"} />
            <StatRow label="Held" primary={formatCount(BigInt(result.held))} />
            <StatRow label="Floor" primary={result.floorWei != null ? `${eth(result.floorWei)} ETH` : "No floor"} />
          </div>
        </div>
      </div>

      <p className="mt-4 truncate font-display text-[24px] leading-8 font-medium tracking-normal text-[#f4f7ef]">{grade.verdict}</p>
    </CardFrame>
  );
}

export function StampBadge({ stamp }: { stamp: Stamp }) {
  return (
    <span
      className="inline-block rounded-lg px-5 py-2 font-display text-[34px] leading-none font-semibold tracking-[0.06em] text-[#07140a]"
      style={{
        background: STAMP_COLOR[stamp],
        transform: "rotate(-4deg)",
        boxShadow: "inset 0 0 0 3px rgba(7,20,10,0.35)",
      }}
    >
      {stamp}
    </span>
  );
}

function PartialBadge() {
  return (
    <span className="rounded-full border border-[#93a394]/60 px-4 py-2 font-mono text-[14px] leading-none tracking-[0.14em] text-[#93a394]">
      PARTIAL
    </span>
  );
}

function eth(wei: bigint): string {
  return trimZeros(formatEth(wei, 4));
}
