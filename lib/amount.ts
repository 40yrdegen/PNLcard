import { trimZeros } from "./captions";
import { decimalToWei, formatEth, numberToWei } from "./money";

/**
 * A price in some currency, scaled to 18 decimals whatever the token's own decimals.
 * symbol is "ETH" for ETH and WETH, otherwise the token symbol in upper case (for example "USDG").
 */
export type Amount = { units: bigint; symbol: string };

// Dollar stablecoins we treat as 1 USD when converting to ETH. Anything else is never converted.
const USD_STABLES = new Set(["USDG", "USDC", "USDT", "USDC.E", "DAI", "PYUSD", "USDE", "USDS", "FDUSD", "TUSD"]);

export function normalizeSymbol(symbol: string | null | undefined): string {
  const value = (symbol ?? "").trim().toUpperCase();
  if (!value || value === "ETH" || value === "WETH") return "ETH";
  return value;
}

export function isUsdStable(symbol: string): boolean {
  return USD_STABLES.has(symbol.toUpperCase());
}

/** Parse an OpenSea decimal (number or string). Null for anything negative or unreadable. */
export function amountFromDecimal(value: unknown, symbol: string | null | undefined): Amount | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  try {
    const units = typeof value === "number" ? numberToWei(value) : decimalToWei(value);
    if (units < 0n) return null;
    return { units, symbol: normalizeSymbol(symbol) };
  } catch {
    return null;
  }
}

/** "0.0884 ETH", "12.5 USDG". ETH keeps up to 4 places, stablecoins 2. */
export function formatAmount(amount: Amount, withSymbol = true): string {
  const text = formatUnits(amount.units, amount.symbol);
  return withSymbol ? `${text} ${amount.symbol}` : text;
}

export function formatUnits(units: bigint, symbol: string): string {
  if (symbol === "ETH") {
    // Tiny floors would round to 0.0000, so show more places below 0.001 ETH.
    const digits = units > 0n && units < 10n ** 15n ? 6 : 4;
    return trimZeros(formatEth(units, digits));
  }
  const [whole, fraction] = formatEth(units, 2).split(".");
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${fraction}`;
}

/** "$1,234". Whole dollars. */
export function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return "";
  return `$${Math.round(value).toLocaleString("en-US")}`;
}
