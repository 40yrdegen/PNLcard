import { cached } from "./cache";

const TTL_MS = 5 * 60_000;
const TICKER = "https://api.binance.com/api/v3/ticker/price?symbol=ETHUSDT";

/** One shared ETH/USD price for every visitor, cached 5 minutes. Null when Binance is unreachable. */
export async function getEthUsd(): Promise<number | null> {
  try {
    return await cached("eth-usd", TTL_MS, fetchTicker);
  } catch {
    return null;
  }
}

async function fetchTicker(): Promise<number> {
  const response = await fetch(TICKER, { cache: "no-store", signal: AbortSignal.timeout(5_000) });
  if (!response.ok) throw new Error(`ticker ${response.status}`);
  const body = (await response.json()) as { price?: unknown };
  const price = Number(body.price);
  if (!Number.isFinite(price) || price <= 0) throw new Error("bad ticker");
  return price;
}
