import { formatAmount, normalizeSymbol, type Amount } from "./amount";
import { toWei18 } from "./money";
import type { RawEvent } from "./types";

// Pure maths for the Thin-Floor Mover card. No network here, so it can be unit tested.

export const DAY_SECONDS = 24 * 60 * 60;
/** Fewer sales than this in 24h and the card says so instead of showing a move. */
export const MIN_SALES_FOR_CHANGE = 3;
export const MAX_LISTING_PAGES = 5;

export type Sale = { ts: number; unit: Amount };

export type Depth = {
  /** Listings priced at or below the target. */
  count: number;
  /** 2x the floor. */
  target: Amount;
  /** reached: a listing above 2x was seen. ran_out: every listing is under 2x. capped: page cap hit first. */
  status: "reached" | "ran_out" | "capped";
};

export type Change = {
  /** Signed percent with two decimals, for example "12.50" or "-3.10". */
  pct: string;
  baseline: Amount;
  sales: number;
};

/**
 * Unit price of one OpenSea listing from price.current. A listing for several
 * items (ERC1155) is divided by the offered quantity.
 */
export function readListingPrice(listing: unknown): Amount | null {
  if (!listing || typeof listing !== "object") return null;
  const row = listing as {
    price?: { current?: { currency?: unknown; decimals?: unknown; value?: unknown } };
    protocol_data?: { parameters?: { offer?: unknown } };
  };
  const current = row.price?.current;
  if (!current) return null;
  const value = String(current.value ?? "");
  if (!/^\d+$/.test(value)) return null;
  const decimals = Number(current.decimals ?? 18);
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) return null;
  const total = toWei18(BigInt(value), decimals);
  const qty = offeredQuantity(row.protocol_data?.parameters?.offer);
  const units = total / BigInt(qty);
  if (units <= 0n) return null;
  return { units, symbol: normalizeSymbol(typeof current.currency === "string" ? current.currency : null) };
}

function offeredQuantity(offer: unknown): number {
  if (!Array.isArray(offer) || offer.length === 0) return 1;
  const first = offer[0] as { startAmount?: unknown } | null;
  const amount = String(first?.startAmount ?? "1");
  if (!/^\d+$/.test(amount)) return 1;
  const qty = Number(amount);
  return qty >= 1 && qty <= 1_000_000 ? qty : 1;
}

/** Unit price and time of one sale event. Null when the payment is missing or unreadable. */
export function readSale(event: RawEvent): Sale | null {
  const payment = event.payment;
  const ts = Number(event.event_timestamp);
  if (!payment || !Number.isFinite(ts)) return null;
  const quantity = String(payment.quantity ?? "");
  if (!/^\d+$/.test(quantity)) return null;
  const decimals = Number(payment.decimals ?? 18);
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) return null;
  const itemQty = /^\d+$/.test(String(event.quantity ?? "1")) ? BigInt(String(event.quantity ?? "1")) : 1n;
  const units = toWei18(BigInt(quantity), decimals) / (itemQty > 0n ? itemQty : 1n);
  if (units <= 0n) return null;
  return { ts, unit: { units, symbol: normalizeSymbol(payment.symbol) } };
}

/** True once the cheapest-first listing pages have gone past 2x the floor. */
export function pastDouble(prices: Amount[], floor: Amount): boolean {
  const target = floor.units * 2n;
  return prices.some((price) => price.symbol === floor.symbol && price.units > target);
}

/**
 * How many listings sit at or below 2x the floor. Listings in another currency
 * than the floor are skipped, since they can't be compared without a price feed.
 */
export function listingDepth(prices: Amount[], floor: Amount, complete: boolean): Depth {
  const target = { units: floor.units * 2n, symbol: floor.symbol };
  const comparable = prices.filter((price) => price.symbol === floor.symbol);
  const count = comparable.filter((price) => price.units <= target.units).length;
  const reached = comparable.some((price) => price.units > target.units);
  return { count, target, status: reached ? "reached" : complete ? "ran_out" : "capped" };
}

/** "4 sales to 0.1768 ETH", or what happened when listings ran out first. */
export function depthLine(depth: Depth): string {
  const target = formatAmount(depth.target);
  const sales = `${depth.count} ${depth.count === 1 ? "sale" : "sales"}`;
  if (depth.status === "reached") return `${sales} to ${target}`;
  if (depth.status === "capped") return `${depth.count}+ sales to ${target}`;
  if (depth.count === 0) return `No listings up to ${target}`;
  return `Listings run out before ${target}. Only ${depth.count} listed`;
}

/**
 * 24h move from sales: the lowest sale early in the window against the current floor.
 * "Early" is the oldest third of the window's sales, so a quiet morning still has a baseline.
 * Returns null when there are too few sales to say anything honest.
 */
export function saleChange(
  sales: Sale[],
  floor: Amount,
  nowSeconds: number,
  minSales = MIN_SALES_FOR_CHANGE,
): Change | null {
  const since = nowSeconds - DAY_SECONDS;
  const inWindow = sales
    .filter((sale) => sale.ts >= since && sale.ts <= nowSeconds + 60 && sale.unit.symbol === floor.symbol)
    .sort((a, b) => a.ts - b.ts);
  if (inWindow.length < minSales) return null;
  const early = inWindow.slice(0, Math.max(1, Math.ceil(inWindow.length / 3)));
  let baseline = early[0].unit.units;
  for (const sale of early) if (sale.unit.units < baseline) baseline = sale.unit.units;
  if (baseline <= 0n) return null;
  return {
    pct: pctChange(baseline, floor.units),
    baseline: { units: baseline, symbol: floor.symbol },
    sales: inWindow.length,
  };
}

/** Signed percent change with two decimals, rounded half away from zero. */
export function pctChange(from: bigint, to: bigint): string {
  if (from <= 0n) throw new Error("baseline must be positive");
  const diff = to - from;
  const negative = diff < 0n;
  const absolute = negative ? -diff : diff;
  const hundredths = (absolute * 10000n + from / 2n) / from;
  const text = `${hundredths / 100n}.${(hundredths % 100n).toString().padStart(2, "0")}`;
  return negative && hundredths > 0n ? `-${text}` : text;
}

/** "+12.5%", "-3.1%", "0.0%". One decimal for the card. */
export function formatMove(pct: string): string {
  const value = Number(pct);
  if (!Number.isFinite(value)) return "";
  const rounded = Math.round(Math.abs(value) * 10) / 10;
  if (rounded === 0) return "0.0%";
  return `${value > 0 ? "+" : "-"}${rounded.toFixed(1)}%`;
}
