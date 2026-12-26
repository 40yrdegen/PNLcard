import { isUsdStable, type Amount } from "./amount";
import { httpsUrl } from "./parse";

// Pure maths for the Whole-Wallet Bag card: grouping, pricing at floor, ranking.

export const MAX_SHOWN = 6;

export type BagNft = { slug: string; imageUrl: string | null; qty: number };

export type BagGroup = { slug: string; count: number; sampleImage: string | null };

export type PricedHolding = {
  slug: string;
  count: number;
  sampleImage: string | null;
  floor: Amount;
  /** count x floor, in ETH (18 decimals). */
  valueEth: bigint;
};

export type RankedBag = {
  shown: PricedHolding[];
  /** Every holding with an ETH value, highest first. */
  priced: PricedHolding[];
  totalEth: bigint;
  /** Floors in a currency we could not convert, summed per symbol. Never added to the ETH total. */
  separate: Amount[];
  /** Collections held with no floor at all. */
  unpricedCollections: number;
};

/** One row from the account NFT endpoint. */
export function readBagNft(raw: unknown): BagNft | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as {
    collection?: unknown;
    display_image_url?: unknown;
    image_url?: unknown;
    quantity?: unknown;
    is_disabled?: unknown;
  };
  if (typeof row.collection !== "string" || !row.collection.trim()) return null;
  if (row.is_disabled === true) return null;
  const qtyText = String(row.quantity ?? "1");
  const qty = /^\d+$/.test(qtyText) ? Number(qtyText) : 1;
  if (qty <= 0) return null;
  return {
    slug: row.collection.trim().toLowerCase(),
    imageUrl: httpsUrl(row.display_image_url) ?? httpsUrl(row.image_url),
    qty: Math.min(qty, 1_000_000),
  };
}

/** Group NFTs from every wallet by collection, most held first. */
export function groupByCollection(nfts: BagNft[]): BagGroup[] {
  const groups = new Map<string, BagGroup>();
  for (const nft of nfts) {
    const group = groups.get(nft.slug);
    if (group) {
      group.count += nft.qty;
      group.sampleImage ??= nft.imageUrl;
    } else {
      groups.set(nft.slug, { slug: nft.slug, count: nft.qty, sampleImage: nft.imageUrl });
    }
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug));
}

/**
 * A floor in ETH. ETH floors pass through. Dollar stablecoins convert at the ETH/USD
 * price when there is one. Anything else returns null and is never treated as ETH.
 */
export function floorInEth(floor: Amount, ethUsd: number | null): bigint | null {
  if (floor.symbol === "ETH") return floor.units;
  if (!isUsdStable(floor.symbol) || ethUsd == null || !Number.isFinite(ethUsd) || ethUsd <= 0) return null;
  const priceE8 = BigInt(Math.round(ethUsd * 1e8));
  if (priceE8 <= 0n) return null;
  return (floor.units * 10n ** 8n) / priceE8;
}

export function rankBag(
  groups: BagGroup[],
  floors: Map<string, Amount | null>,
  ethUsd: number | null,
  maxShown = MAX_SHOWN,
): RankedBag {
  const priced: PricedHolding[] = [];
  const separate = new Map<string, bigint>();
  let unpricedCollections = 0;
  for (const group of groups) {
    const floor = floors.get(group.slug) ?? null;
    if (!floor || floor.units <= 0n) {
      unpricedCollections += 1;
      continue;
    }
    const ethFloor = floorInEth(floor, ethUsd);
    if (ethFloor == null) {
      separate.set(floor.symbol, (separate.get(floor.symbol) ?? 0n) + floor.units * BigInt(group.count));
      continue;
    }
    priced.push({
      slug: group.slug,
      count: group.count,
      sampleImage: group.sampleImage,
      floor,
      valueEth: ethFloor * BigInt(group.count),
    });
  }
  priced.sort((a, b) => (b.valueEth > a.valueEth ? 1 : b.valueEth < a.valueEth ? -1 : a.slug.localeCompare(b.slug)));
  const totalEth = priced.reduce((sum, holding) => sum + holding.valueEth, 0n);
  return {
    shown: priced.slice(0, shownCount(priced.length, maxShown)),
    priced,
    totalEth,
    separate: [...separate.entries()].map(([symbol, units]) => ({ symbol, units })),
    unpricedCollections,
  };
}

/** A full 2 x 3 grid at 6 or more, otherwise up to a 2 x 2 grid. */
export function shownCount(available: number, maxShown = MAX_SHOWN): number {
  if (available >= maxShown) return maxShown;
  return Math.min(available, 4);
}

/** USD value of an ETH amount, or null without a price. */
export function ethToUsd(units: bigint, ethUsd: number | null): number | null {
  if (ethUsd == null || !Number.isFinite(ethUsd) || ethUsd <= 0) return null;
  return (Number(units / 10n ** 10n) / 1e8) * ethUsd;
}
