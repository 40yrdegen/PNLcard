import { formatAmount, type Amount } from "./amount";
import { ethToUsd, groupByCollection, rankBag, readBagNft, type BagNft } from "./bag";
import { cached, SLUG_TTL_MS } from "./cache";
import { getEthUsd } from "./eth-price";
import { HttpError } from "./http-error";
import { fetchAccountNftsPage, OpenSeaError } from "./opensea";
import { cachedCollection, cachedFloorStats } from "./opensea-cached";
import { MAX_WALLETS } from "./parse";
import { mapPool } from "./pool";

const CHAIN = "robinhood";
/** OpenSea spend guards. */
const MAX_PAGES_PER_WALLET = 3; // 600 NFTs per wallet
const MAX_COLLECTIONS_PRICED = 20;
const CONCURRENCY = 3;

export type BagHolding = {
  slug: string;
  name: string;
  imageUrl: string | null;
  count: number;
  floor: { units: string; symbol: string };
  valueEthUnits: string;
};

export type BagCard = {
  holdings: BagHolding[];
  totalEthUnits: string;
  totalUsd: number | null;
  /** Collections with an ETH value. */
  collections: number;
  topBag: { name: string; valueEthUnits: string } | null;
  /** Stablecoin or other floors that could not be converted to ETH, listed apart. */
  separate: { units: string; symbol: string; label: string }[];
  notes: string[];
  updatedAt: number;
};

/**
 * Uncached cost: 1 to 3 NFT pages per wallet, 1 stats call per distinct collection
 * (deduped across wallets, capped at 20), and 1 collection call for each of the up to 6 shown.
 */
export async function loadBag(addresses: string[], apiKey: string, now = Date.now()): Promise<BagCard> {
  const wallets = [...new Set(addresses.map((address) => address.toLowerCase()))].slice(0, MAX_WALLETS);
  const notes: string[] = [];
  const pricePromise = getEthUsd();

  const loaded = await mapPool(wallets, CONCURRENCY, async (address) => {
    try {
      return { ok: true as const, value: await cached(`nfts:${CHAIN}:${address}`, SLUG_TTL_MS, () => walletNfts(address, apiKey)) };
    } catch (error) {
      if (error instanceof OpenSeaError && error.reason === "rate") throw error;
      return { ok: false as const, error };
    }
  });
  const failed = loaded.filter((item) => !item.ok).length;
  if (failed === wallets.length) {
    const first = loaded.find((item) => !item.ok);
    if (first && !first.ok && first.error instanceof HttpError) throw first.error;
    throw new OpenSeaError("Could not load these wallets from OpenSea. Try again in a moment.", 502, "unavailable");
  }
  if (failed > 0) notes.push(`${failed} of the wallets could not be loaded, so the bag may be short.`);
  if (loaded.some((item) => item.ok && item.value.partial)) {
    notes.push("A wallet holds more NFTs than one lookup reads, so some smaller holdings can be missing.");
  }

  const groups = groupByCollection(loaded.flatMap((item) => (item.ok ? item.value.nfts : [])));
  const toPrice = groups.slice(0, MAX_COLLECTIONS_PRICED);
  if (groups.length > toPrice.length) {
    notes.push(`Only the ${MAX_COLLECTIONS_PRICED} collections with the most items were priced. ${groups.length - toPrice.length} smaller ones were skipped.`);
  }

  const floorList = await mapPool(toPrice, CONCURRENCY, async (group) => {
    try {
      return (await cachedFloorStats(group.slug, apiKey)).floor;
    } catch (error) {
      if (error instanceof OpenSeaError && error.reason === "rate") throw error;
      return null;
    }
  });
  const floors = new Map<string, Amount | null>(toPrice.map((group, index) => [group.slug, floorList[index]]));
  const ethUsd = await pricePromise;
  const ranked = rankBag(toPrice, floors, ethUsd);

  const holdings = await mapPool(ranked.shown, CONCURRENCY, async (holding): Promise<BagHolding> => {
    let name = holding.slug;
    let imageUrl = holding.sampleImage;
    try {
      const collection = await cachedCollection(holding.slug, apiKey);
      name = collection.name;
      imageUrl = collection.imageUrl ?? imageUrl;
    } catch (error) {
      if (error instanceof OpenSeaError && error.reason === "rate") throw error;
    }
    return {
      slug: holding.slug,
      name,
      imageUrl,
      count: holding.count,
      floor: { units: holding.floor.units.toString(), symbol: holding.floor.symbol },
      valueEthUnits: holding.valueEth.toString(),
    };
  });

  if (ranked.priced.some((holding) => holding.floor.symbol !== "ETH")) {
    notes.push(`Stablecoin floors were converted to ETH at ${ethUsd?.toFixed(2)} USD per ETH.`);
  }
  if (ranked.separate.length > 0) {
    notes.push(
      ethUsd == null
        ? "Some floors are in a stablecoin and the ETH price was unavailable, so they are listed apart from the ETH total."
        : "Some floors are in a currency that can't be converted to ETH, so they are listed apart from the ETH total.",
    );
  }
  if (ranked.unpricedCollections > 0) {
    notes.push(`${ranked.unpricedCollections} collections had no floor and are left out of the total.`);
  }
  if (ethUsd == null) notes.push("The ETH price was unavailable, so USD is left off.");

  const top = holdings[0] ?? null;
  return {
    holdings,
    totalEthUnits: ranked.totalEth.toString(),
    totalUsd: ethToUsd(ranked.totalEth, ethUsd),
    collections: ranked.priced.length,
    topBag: top ? { name: top.name, valueEthUnits: top.valueEthUnits } : null,
    separate: ranked.separate.map((amount) => ({
      units: amount.units.toString(),
      symbol: amount.symbol,
      label: formatAmount(amount),
    })),
    notes,
    updatedAt: now,
  };
}

async function walletNfts(address: string, apiKey: string): Promise<{ nfts: BagNft[]; partial: boolean }> {
  const nfts: BagNft[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES_PER_WALLET; page += 1) {
    const result = await fetchAccountNftsPage(address, CHAIN, apiKey, cursor);
    for (const raw of result.nfts) {
      const nft = readBagNft(raw);
      if (nft) nfts.push(nft);
    }
    if (!result.next) return { nfts, partial: false };
    cursor = result.next;
  }
  return { nfts, partial: true };
}
