import { fetchEthUsd } from "./eth-price";
import { HttpError } from "./http-error";
import { listingAskWei } from "./listing";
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
import { shortAddress } from "./parse";
import type { PnlCard, RawEvent } from "./types";

export async function loadPnl(input: {
  address: string;
  slug: string;
  apiKey: string;
}): Promise<PnlCard> {
  const { address, slug, apiKey } = input;
  const [collection, stats, ethSpot, account] = await Promise.all([
    fetchCollection(slug, apiKey),
    fetchStats(slug, apiKey),
    fetchEthUsd(),
    fetchAccountActivity(address, slug, apiKey).then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    ),
  ]);

  let events = account.ok ? account.value.events : [];
  let partial = account.ok ? account.value.partial : false;
  let activityNote: string | null = null;
  let fromCollectionScan = false;

  if (!account.ok) {
    if (account.error instanceof OpenSeaError && account.error.reason === "auth") {
      try {
        const scanned = await scanCollectionActivity(
          address,
          slug,
          apiKey,
          stats.salesCount,
          collection.supply,
        );
        events = scanned.events;
        partial = scanned.partial;
        activityNote = scanned.note;
        fromCollectionScan = true;
      } catch (error) {
        if (error instanceof OpenSeaError && error.message.includes("too many sales")) throw error;
        throw new OpenSeaError(
          "OpenSea rejected the API key for account history, and scanning collection sales did not work either.",
          502,
          "auth",
        );
      }
    } else if (account.error instanceof HttpError) {
      throw account.error;
    } else {
      throw new OpenSeaError("Could not load marketplace history. Try again in a moment.", 502, "unavailable");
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
    try {
      const loaded = await fetchHoldings(address, slug, collection.chains, collection.contracts, apiKey);
      holdings = loaded.holdings;
      holdingsPartial = loaded.partial;
      if (holdingsPartial) holdingsNote = "The holdings list was cut short by the page limit.";
    } catch (error) {
      if (
        error instanceof OpenSeaError &&
        (error.reason === "auth" || error.reason === "unavailable" || error.reason === "rate")
      ) {
        holdingsEstimated = true;
        holdingsNote = fromCollectionScan
          ? "The account NFT endpoint was unavailable, so holdings are inferred from sales and mints. Plain transfers can be missing."
          : "The account NFT endpoint was unavailable, so holdings are reconstructed from this wallet's sales, mints, and transfers.";
      } else {
        throw error;
      }
    }
  }

  const normalized = normalizeActivity(
    stampChain(events, collection.contracts),
    address,
    collection.currencies,
    slug,
  );
  const result = computePnl({
    sales: normalized.sales,
    transfers: normalized.transfers,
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
    wallet: {
      address,
      short: shortAddress(address),
    },
    floor:
      floorWei == null || floorSource === "unavailable"
        ? null
        : {
            wei: floorWei.toString(),
            symbol: "ETH",
            source: floorSource,
          },
    ethUsd: ethSpot ?? collection.ethUsdHint,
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
    notes: result.notes,
    cardNote: result.cardNote,
    partial: result.partial,
  };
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
