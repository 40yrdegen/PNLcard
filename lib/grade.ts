import { COLOR } from "./brand";
import { trimZeros } from "./captions";
import { decimalToWei, formatEth } from "./money";
import { targetLabel, targetWei, type Playbook } from "./playbook-codec";

// Stamp rules for a playbook receipt:
//   REKT          total result (realised plus held at floor, minus mint cost) is below zero.
//   PAPER HANDED  in profit but the plan was not followed (sold below target, or sold pieces
//                 the plan said to hold, or the exit has not matched the plan). Flat is paper handed.
//   NAILED IT     in profit and the exit matched the plan: sold at or above target, or held
//                 what the plan said to hold while the floor is at or above target.
//   no stamp      held pieces with no floor, or sold pieces with no sell price: partial.

export type Stamp = "NAILED IT" | "PAPER HANDED" | "REKT";

export type GradeReason =
  | "nailed_sold"
  | "nailed_held"
  | "sold_below"
  | "sold_holds"
  | "not_yet"
  | "flat"
  | "rekt"
  | "partial_floor"
  | "partial_price"
  | "empty";

export type ResultInput = {
  sold: number;
  /** Average sell price per piece. Needed when anything was sold. */
  avgSellWei: bigint | null;
  held: number;
  floorWei: bigint | null;
};

export type Grade = {
  stamp: Stamp | null;
  partial: boolean;
  reason: GradeReason;
  verdict: string;
  costWei: bigint;
  proceedsWei: bigint | null;
  heldValueWei: bigint | null;
  totalWei: bigint | null;
  targetWei: bigint | null;
};

export function gradePlaybook(plan: Pick<Playbook, "price" | "target" | "flip" | "hold">, result: ResultInput): Grade {
  const sold = Math.max(0, Math.trunc(result.sold));
  const held = Math.max(0, Math.trunc(result.held));
  const priceWei = decimalToWei(plan.price);
  const costWei = priceWei * BigInt(sold + held);
  const target = targetWei(plan);
  const label = targetLabel(plan.target);
  const base = { costWei, targetWei: target };

  if (sold + held === 0) {
    return {
      ...base,
      stamp: null,
      partial: true,
      reason: "empty",
      verdict: "Enter what you sold or still hold to grade this playbook.",
      proceedsWei: null,
      heldValueWei: null,
      totalWei: null,
    };
  }

  const proceedsWei = sold === 0 ? 0n : result.avgSellWei == null ? null : result.avgSellWei * BigInt(sold);
  const heldValueWei = held === 0 ? 0n : result.floorWei == null ? null : result.floorWei * BigInt(held);

  if (proceedsWei == null) {
    return {
      ...base,
      stamp: null,
      partial: true,
      reason: "partial_price",
      verdict: "Add the average sell price to grade the pieces sold.",
      proceedsWei,
      heldValueWei,
      totalWei: null,
    };
  }
  if (heldValueWei == null) {
    return {
      ...base,
      stamp: null,
      partial: true,
      reason: "partial_floor",
      verdict: "Held pieces have no floor price, so this result is partial.",
      proceedsWei,
      heldValueWei,
      totalWei: null,
    };
  }

  const totalWei = proceedsWei + heldValueWei - costWei;
  const done = { ...base, partial: false, proceedsWei, heldValueWei, totalWei };

  if (totalWei < 0n) {
    return {
      ...done,
      stamp: "REKT",
      reason: "rekt",
      verdict: `Down ${eth(-totalWei)} ETH on the mint, with held pieces at floor.`,
    };
  }
  if (totalWei === 0n) {
    return { ...done, stamp: "PAPER HANDED", reason: "flat", verdict: "Broke even. A flat result counts as paper handed." };
  }

  const avg = result.avgSellWei;
  if (sold > 0 && avg != null && target != null && avg < target) {
    return { ...done, stamp: "PAPER HANDED", reason: "sold_below", verdict: `In profit, but sold below the ${label} target.` };
  }
  if (sold > plan.flip) {
    return { ...done, stamp: "PAPER HANDED", reason: "sold_holds", verdict: "In profit, but sold pieces the plan said to hold." };
  }
  if (sold > 0 && avg != null && target != null && avg >= target) {
    return {
      ...done,
      stamp: "NAILED IT",
      reason: "nailed_sold",
      verdict: `Sold ${sold} at ${eth(avg)} ETH average, at or above the ${label} target.`,
    };
  }
  if (plan.hold > 0 && held >= plan.hold && result.floorWei != null && target != null && result.floorWei >= target) {
    return {
      ...done,
      stamp: "NAILED IT",
      reason: "nailed_held",
      verdict: `Held ${held} with the floor at or above the ${label} target.`,
    };
  }
  return {
    ...done,
    stamp: "PAPER HANDED",
    reason: "not_yet",
    verdict: `In profit, but the exit has not matched the ${label} target.`,
  };
}

/** Amber is only for the PAPER HANDED stamp. Every stamp carries dark text. */
export const STAMP_AMBER = "#FFB020";

export const STAMP_COLOR: Record<Stamp, string> = {
  "NAILED IT": COLOR.lime,
  "PAPER HANDED": STAMP_AMBER,
  REKT: COLOR.loss,
};

function eth(wei: bigint): string {
  return trimZeros(formatEth(wei, 4));
}
