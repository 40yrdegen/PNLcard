import type { Amount } from "./amount";
import { cached, SLUG_TTL_MS } from "./cache";
import {
  DAY_SECONDS,
  MAX_LISTING_PAGES,
  depthLine,
  listingDepth,
  pastDouble,
  readListingPrice,
  readSale,
  saleChange,
  type Sale,
} from "./mover";
import { fetchBestListingsPage, fetchCollectionSales, OpenSeaError } from "./opensea";
import { cachedCollection, cachedFloorStats } from "./opensea-cached";

const MAX_SALE_PAGES = 3;

export type MoverCard = {
  collection: { name: string; slug: string; imageUrl: string | null; openseaUrl: string };
  /** units are 18 decimal fixed point in the floor's own currency. */
  floor: { units: string; symbol: string; source: "stats" | "best_listing" } | null;
  change: { pct: string; baselineUnits: string; sales: number } | null;
  /** Shown when change is null, for example "Not enough sales in 24h". */
  changeNote: string | null;
  depth: { count: number; targetUnits: string; status: "reached" | "ran_out" | "capped"; line: string } | null;
  notes: string[];
  updatedAt: number;
};

/**
 * Uncached cost: collection 1, stats 1, sales 1 (up to 3, skipped when stats show no
 * sales in 24h), listings 1 (up to 5). About 4 calls for a thin floor collection.
 */
export async function loadMover(slug: string, apiKey: string, now = Date.now()): Promise<MoverCard> {
  const [collection, stats] = await Promise.all([cachedCollection(slug, apiKey), cachedFloorStats(slug, apiKey)]);
  const notes: string[] = [];

  let listingScan: { prices: Amount[]; complete: boolean } | null = null;
  try {
    listingScan = await cached(`listings:${slug}`, SLUG_TTL_MS, () => scanListings(slug, apiKey, stats.floor));
  } catch (error) {
    if (error instanceof OpenSeaError && error.reason === "rate") throw error;
    notes.push("Listings could not be loaded, so the depth line is missing.");
  }

  let floor = stats.floor;
  let source: "stats" | "best_listing" = "stats";
  if (!floor && listingScan && listingScan.prices.length > 0) {
    floor = listingScan.prices.reduce((low, price) => (price.units < low.units ? price : low), listingScan.prices[0]);
    source = "best_listing";
    notes.push("OpenSea stats had no floor, so the floor is the cheapest listing.");
  }

  let change: MoverCard["change"] = null;
  let changeNote: string | null = null;
  if (floor) {
    let sales: Sale[] = [];
    let salesOk = true;
    if (stats.oneDaySales !== 0) {
      try {
        const scan = await cached(`sales24:${slug}`, SLUG_TTL_MS, () =>
          fetchCollectionSales(slug, apiKey, Math.floor(now / 1000) - DAY_SECONDS, MAX_SALE_PAGES),
        );
        sales = scan.events.map(readSale).filter((sale): sale is Sale => sale != null);
        if (scan.partial) notes.push("This collection had more sales than one lookup reads, so the 24h move uses the latest ones.");
      } catch (error) {
        if (error instanceof OpenSeaError && error.reason === "rate") throw error;
        salesOk = false;
      }
    }
    const result = salesOk ? saleChange(sales, floor, Math.floor(now / 1000)) : null;
    if (result) {
      change = { pct: result.pct, baselineUnits: result.baseline.units.toString(), sales: result.sales };
    } else {
      changeNote = salesOk ? "Not enough sales in 24h" : "24h sales unavailable";
    }
  }

  let depth: MoverCard["depth"] = null;
  if (floor && listingScan) {
    const result = listingDepth(listingScan.prices, floor, listingScan.complete);
    depth = {
      count: result.count,
      targetUnits: result.target.units.toString(),
      status: result.status,
      line: depthLine(result),
    };
    if (listingScan.prices.some((price) => price.symbol !== floor.symbol)) {
      notes.push(`Listings priced in a currency other than ${floor.symbol} are left out of the depth line.`);
    }
  }

  return {
    collection: {
      name: collection.name,
      slug,
      imageUrl: collection.imageUrl,
      openseaUrl: `https://opensea.io/collection/${slug}`,
    },
    floor: floor ? { units: floor.units.toString(), symbol: floor.symbol, source } : null,
    change,
    changeNote,
    depth,
    notes,
    updatedAt: now,
  };
}

/** Cheapest first listing pages, stopping once past 2x the floor or at the page cap. */
async function scanListings(
  slug: string,
  apiKey: string,
  floorHint: Amount | null,
): Promise<{ prices: Amount[]; complete: boolean }> {
  const prices: Amount[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_LISTING_PAGES; page += 1) {
    const result = await fetchBestListingsPage(slug, apiKey, cursor);
    for (const listing of result.listings) {
      const price = readListingPrice(listing);
      if (price) prices.push(price);
    }
    const floor = floorHint ?? cheapest(prices);
    if (!result.next) return { prices, complete: true };
    if (floor && pastDouble(prices, floor)) return { prices, complete: false };
    cursor = result.next;
  }
  return { prices, complete: false };
}

function cheapest(prices: Amount[]): Amount | null {
  if (prices.length === 0) return null;
  return prices.reduce((low, price) => (price.units < low.units ? price : low), prices[0]);
}
