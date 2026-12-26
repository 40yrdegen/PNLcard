import { cached } from "./cache";

const TTL_MS = 5 * 60_000;

/**
 * ETH/USD sources, tried in order. Binance geo-blocks US regions (where Vercel
 * functions run by default), so Coinbase's public spot price comes first.
 */
const SOURCES: Array<{ url: string; read: (body: unknown) => unknown }> = [
  {
    url: "https://api.coinbase.com/v2/prices/ETH-USD/spot",
    read: (body) => (body as { data?: { amount?: unknown } })?.data?.amount,
  },
  {
    url: "https://api.binance.com/api/v3/ticker/price?symbol=ETHUSDT",
    read: (body) => (body as { price?: unknown })?.price,
  },
];

/** One shared ETH/USD price for every visitor, cached 5 minutes. Null when no source is reachable. */
export async function getEthUsd(): Promise<number | null> {
  try {
    return await cached("eth-usd", TTL_MS, fetchPrice);
  } catch {
    return null;
  }
}

async function fetchPrice(): Promise<number> {
  for (const source of SOURCES) {
    try {
      const response = await fetch(source.url, { cache: "no-store", signal: AbortSignal.timeout(5_000) });
      if (!response.ok) continue;
      const price = Number(source.read(await response.json()));
      if (Number.isFinite(price) && price > 0) return price;
    } catch {
      // try the next source
    }
  }
  throw new Error("no ETH price source reachable");
}
