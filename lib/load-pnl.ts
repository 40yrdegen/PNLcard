import { HttpError } from "./http-error";
import { listingAskWei } from "./listing";
import { applyOnChainMintCosts } from "./mint-cost";
import { normalizeActivity } from "./normalize";
import { computePnl } from "./pnl";
import {
  ethTokenDecimals,
  fetchAccountActivity,
  fetchBestAsk,
  fetchCollection,
  fetchHoldings,
  fetchStats,
  OpenSeaError,
  scanCollectionActivity,
} from "./opensea";
import { MAX_WALLETS, shortAddress } from "./parse";
import type { PnlCard, RawEvent } from "./types";

const OPEN_SEA_CONCURRENCY = 2;

export async function loadPnl(input: {
  addresses: string[];
  slug: string;
  apiKey: string;
}): Promise<PnlCard> {
  const { slug, apiKey } = input;
  const addresses = dedupeAddresses(input.addresses).slice(0, MAX_WALLETS);
  const [collection, stats, accounts] = await Promise.all([
    fetchCollection(slug, apiKey),
    fetchStats(slug, apiKey),
    mapPool(addresses, OPEN_SEA_CONCURRENCY, async (address) => {
      try {
        const value = await fetchAccountActivity(address, slug, apiKey);
        return { ok: true as const, value };
      } catch (error) {
        return { ok: false as const, error };
      }
    }),
  ]);

  const events: RawEvent[] = [];
  let partial = false;
  let activityNote: string | null = null;
  let fromCollectionScan = false;
  const failedAuth: string[] = [];

  accounts.forEach((account, index) => {
    if (account.ok) {
      events.push(...account.value.events);
      partial = partial || account.value.partial;
      return;
    }
    if (account.error instanceof OpenSeaError && account.error.reason === "auth") {
      failedAuth.push(addresses[index]);
      return;
    }
    if (account.error instanceof HttpError) throw account.error;
    throw new OpenSeaError("Could not load marketplace history. Try again in a moment.", 502, "unavailable");
  });

  if (failedAuth.length > 0) {
    try {
      const scanned = await scanCollectionActivity(failedAuth, slug, apiKey, stats.salesCount, collection.supply);
      events.push(...scanned.events);
      partial = partial || scanned.partial;
      activityNote = scanned.note;
      fromCollectionScan = accounts.every((account) => !account.ok);
    } catch (error) {
      if (events.length > 0 && error instanceof OpenSeaError) {
        partial = true;
        activityNote = "Some wallets could not be loaded, so these totals can be missing trades.";
      } else if (error instanceof OpenSeaError && error.message.includes("too many sales")) {
        throw error;
      } else {
        throw new OpenSeaError(
          "OpenSea rejected the API key for account history, and scanning collection sales did not work either.",
          502,
          "auth",
        );
      }
    }
  }

  let floorWei = stats.floorWei;
  let floorSource: "stats" | "best_ask" | "unavailable" = stats.source === "stats" ? "stats" : "unavailable";
  if (floorWei == null) {
    const askBody = await fetchBestAsk(slug, apiKey);
    const ask = askBody ? listingAskWei(askBody, ethTokenDecimals(collection.currencies)) : null;
    if (ask != null) {
      floorWei = ask;
      floorSource = "best_ask";
    }
  }

  let holdings: { token: string; qty: bigint }[] | null = null;
  let holdingsPartial = false;
  let holdingsNote: string | null = null;
  let holdingsEstimated = false;

  if (collection.chains.length === 0) {
    holdingsEstimated = true;
    holdingsNote = "This collection listed no contracts, so holdings are reconstructed from activity.";
  } else {
    const loaded = await mapPool(addresses, OPEN_SEA_CONCURRENCY, async (address) => {
      try {
        return { ok: true as const, value: await fetchHoldings(address, slug, collection.chains, collection.contracts, apiKey) };
      } catch (error) {
        return { ok: false as const, error };
      }
    });
    const succeeded = loaded.filter((item) => item.ok);
    const failed = loaded.filter((item) => !item.ok);
    const unexpected = failed.find((item) => !(item.error instanceof OpenSeaError));
    if (unexpected && !(unexpected.error instanceof OpenSeaError)) throw unexpected.error;
    if (succeeded.length === 0 && failed.length > 0) {
      holdingsEstimated = true;
      holdingsNote = fromCollectionScan
        ? "The account NFT endpoint was unavailable, so holdings are inferred from sales and mints. Plain transfers can be missing."
        : "The account NFT endpoint was unavailable, so holdings are reconstructed from sales, mints, and transfers.";
    } else {
      holdings = mergeHoldings(succeeded.flatMap((item) => item.value.holdings));
      holdingsPartial = succeeded.some((item) => item.value.partial);
      if (holdingsPartial) holdingsNote = "The holdings list was cut short by the page limit.";
      if (failed.length > 0) {
        holdingsNote = [
          holdingsNote,
          `Holdings for ${failed.length} of the wallets could not be loaded, so the held count may be short.`,
        ]
          .filter(Boolean)
          .join(" ");
      }
    }
  }

  const normalized = normalizeActivity(
    stampChain(events, collection.contracts),
    addresses,
    collection.currencies,
    slug,
  );
  const mintCosts = await applyOnChainMintCosts(normalized.transfers, addresses);
  const result = computePnl({
    sales: normalized.sales,
    transfers: mintCosts.transfers,
    holdings,
    floorWei,
    partial: partial || holdingsPartial,
    holdingsNote: [activityNote, holdingsNote].filter(Boolean).join(" ") || null,
    holdingsEstimated,
    floorSource,
  });

  return {
    collection: {
      name: collection.name,
      slug,
      imageUrl: collection.imageUrl,
      openseaUrl: `https://opensea.io/collection/${slug}`,
      chains: collection.chains,
    },
    wallet: walletSummary(addresses),
    floor:
      floorWei == null || floorSource === "unavailable"
        ? null
        : {
            wei: floorWei.toString(),
            symbol: "ETH",
            source: floorSource,
          },
    bought: {
      count: result.boughtCount.toString(),
      spentWei: result.spentWei.toString(),
      avgWei: result.avgWei == null ? null : result.avgWei.toString(),
    },
    sold: {
      count: result.soldCount.toString(),
      receivedWei: result.receivedWei.toString(),
    },
    held: {
      count: result.heldCount.toString(),
      valueWei: result.heldValueWei == null ? null : result.heldValueWei.toString(),
    },
    realizedWei: result.realizedWei.toString(),
    unrealizedWei: result.unrealizedWei == null ? null : result.unrealizedWei.toString(),
    totalWei: result.totalWei == null ? null : result.totalWei.toString(),
    roiPct: result.roiPct,
    notes: [
      ...result.notes,
      ...mintCosts.notes,
      ...(normalized.internalMoves > 0
        ? ["Transfers and sales between the wallets on this card are internal moves, not buys or sells."]
        : []),
    ],
    cardNote: [result.cardNote, mintCosts.cardNote].filter(Boolean).join(" · ") || null,
    partial: result.partial,
  };
}

function walletSummary(addresses: string[]): PnlCard["wallet"] {
  const shorts = addresses.map(shortAddress);
  return {
    address: addresses.join(","),
    short: addresses.length === 1 ? shorts[0] : `${addresses.length} wallets`,
    count: addresses.length,
    shorts,
  };
}

function dedupeAddresses(addresses: string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const address of addresses) {
    const key = address.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(address);
  }
  return unique;
}

function mergeHoldings(holdings: { token: string; qty: bigint }[]): { token: string; qty: bigint }[] {
  const merged = new Map<string, bigint>();
  for (const holding of holdings) {
    merged.set(holding.token, (merged.get(holding.token) ?? 0n) + holding.qty);
  }
  return [...merged.entries()].map(([token, qty]) => ({ token, qty }));
}

async function mapPool<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await task(items[index]);
    }
  }
  const workers = Math.min(Math.max(limit, 1), items.length);
  await Promise.all(Array.from({ length: workers }, () => worker()));
  return results;
}

function stampChain(events: RawEvent[], contracts: Set<string>): RawEvent[] {
  const chainByAddress = new Map<string, string>();
  for (const contract of contracts) {
    const splitAt = contract.indexOf(":");
    if (splitAt === -1) continue;
    const chain = contract.slice(0, splitAt);
    const address = contract.slice(splitAt + 1);
    if (chain && address && !chainByAddress.has(address)) chainByAddress.set(address, chain);
  }
  return events.map((event) => {
    if (event.chain) return event;
    const address = event.nft?.contract?.toLowerCase();
    const chain = address ? chainByAddress.get(address) : undefined;
    return chain ? { ...event, chain } : event;
  });
}
