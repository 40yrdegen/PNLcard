import { amountFromDecimal, type Amount } from "./amount";
import { HttpError } from "./http-error";
import { currencyFromUnknown } from "./normalize";
import { decimalToWei, numberToWei } from "./money";
import { httpsUrl } from "./parse";
import { retryAfterMs } from "./retry-after";
import type { EthCurrency, RawEvent } from "./types";

const BASE = "https://api.opensea.io";
const ZERO = "0x0000000000000000000000000000000000000000";

export type OpenSeaReason = "auth" | "not_found" | "rate" | "unavailable";

export class OpenSeaError extends HttpError {
  readonly reason: OpenSeaReason;
  /** For reason "rate": how long OpenSea asked us to wait, when it said. */
  readonly retryAfterSeconds: number | null;

  constructor(message: string, status: number, reason: OpenSeaReason, retryAfterSeconds: number | null = null) {
    super(message, status);
    this.name = "OpenSeaError";
    this.reason = reason;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

// Longest single wait we will sit through inside one request when OpenSea says 429.
// Anything longer goes back to the user as a wait message.
const MAX_RATE_WAIT_MS = 5_000;

export type CollectionInfo = {
  name: string;
  slug: string;
  imageUrl: string | null;
  chains: string[];
  contracts: Set<string>;
  supply: number | null;
  currencies: EthCurrency[];
};

export type ActivityPage = {
  events: RawEvent[];
  partial: boolean;
};

export type StatsInfo = {
  floorWei: bigint | null;
  salesCount: number | null;
  source: "stats" | null;
};

/** The server's OpenSea key, read in one place so routes never repeat the env name. */
export function getOpenSeaKey(): string | null {
  const key = process.env.OPENSEA_API_KEY?.trim();
  return key ? key : null;
}

export const MISSING_KEY_MESSAGE = "The OpenSea API key is not set on the server.";

export async function fetchCollection(slug: string, apiKey: string): Promise<CollectionInfo> {
  const path = `/api/v2/collections/${encodeURIComponent(slug)}`;
  const body = await osGetWithPublicFallback(path, apiKey);
  return parseCollection(body, slug);
}

export async function fetchStats(slug: string, apiKey: string): Promise<StatsInfo> {
  const path = `/api/v2/collections/${encodeURIComponent(slug)}/stats`;
  try {
    const body = await osGetWithPublicFallback(path, apiKey);
    return parseStats(body);
  } catch (error) {
    // A rate limit is passed up so the user sees a wait, not a card with a missing floor.
    if (error instanceof OpenSeaError && (error.reason === "not_found" || error.reason === "rate")) throw error;
    return { floorWei: null, salesCount: null, source: null };
  }
}

export async function fetchAccountActivity(
  address: string,
  slug: string,
  apiKey: string,
): Promise<ActivityPage> {
  const events: RawEvent[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 20; page += 1) {
    const params = new URLSearchParams();
    params.append("event_type", "sale");
    params.append("event_type", "mint");
    params.append("event_type", "transfer");
    params.set("collection", slug);
    params.set("limit", "100");
    if (cursor) params.set("next", cursor);
    const body = await osGet(
      `/api/v2/events/accounts/${encodeURIComponent(address.toLowerCase())}?${params.toString()}`,
      apiKey,
    );
    const parsed = readEvents(body);
    events.push(...parsed.items);
    if (!parsed.next) return { events, partial: false };
    cursor = parsed.next;
  }
  return { events, partial: true };
}

// The global /api/v2/events route ignores account and collection filters, so it is not a fallback.
export async function scanCollectionActivity(
  addresses: string[],
  slug: string,
  apiKey: string,
  salesCount: number | null,
  supply: number | null,
): Promise<ActivityPage & { note: string }> {
  const maxEvents = 8_000;
  if (salesCount != null && salesCount > maxEvents) {
    throw new OpenSeaError(
      "OpenSea rejected account history, and this collection has too many sales to scan instead.",
      502,
      "unavailable",
    );
  }
  const wallets = new Set(addresses.map((address) => address.toLowerCase()));
  const sales = await scanKind(slug, "sale", apiKey, wallets, 40);
  const skipMints = supply != null && supply > maxEvents;
  const mints = skipMints
    ? { events: [] as RawEvent[], partial: false }
    : await scanKind(slug, "mint", apiKey, wallets, 40);
  const notes = [
    "Account history was unavailable, so buys and sells were taken from a scan of collection sales.",
  ];
  if (skipMints) notes.push("Mints were not scanned because the collection is large.");
  if (sales.partial || mints.partial) notes.push("That scan hit its page limit.");
  return {
    events: [...sales.events, ...mints.events],
    partial: sales.partial || mints.partial || skipMints,
    note: notes.join(" "),
  };
}

export async function fetchHoldings(
  address: string,
  slug: string,
  chains: string[],
  contracts: Set<string>,
  apiKey: string,
): Promise<{ holdings: { token: string; qty: bigint }[]; partial: boolean }> {
  const pages = await Promise.all(
    chains.map((chain) => fetchChainHoldings(address, slug, chain, contracts, apiKey)),
  );
  const holdings = pages.flatMap((page) => page.holdings);
  return {
    holdings,
    partial: pages.some((page) => page.partial),
  };
}

export async function fetchBestAsk(
  slug: string,
  apiKey: string,
): Promise<Record<string, unknown> | null> {
  const path = `/api/v2/listings/collection/${encodeURIComponent(slug)}/best`;
  try {
    return await osGetWithPublicFallback(path, apiKey);
  } catch {
    return null;
  }
}

export type FloorStats = {
  /** Floor in whatever currency OpenSea quotes it in. Null when there is no floor. */
  floor: Amount | null;
  oneDaySales: number | null;
};

/**
 * Collection stats with the floor in its own currency. fetchStats (used by the PnL card)
 * only accepts ETH floors; this keeps stablecoin floors so the card can show the right unit.
 * GET /api/v2/collections/{slug}/stats
 */
export async function fetchFloorStats(slug: string, apiKey: string): Promise<FloorStats> {
  const path = `/api/v2/collections/${encodeURIComponent(slug)}/stats`;
  try {
    return parseFloorStats(await osGetWithPublicFallback(path, apiKey));
  } catch (error) {
    if (error instanceof OpenSeaError && (error.reason === "not_found" || error.reason === "rate")) throw error;
    return { floor: null, oneDaySales: null };
  }
}

export function parseFloorStats(body: Record<string, unknown>): FloorStats {
  const total =
    body.total && typeof body.total === "object" ? (body.total as Record<string, unknown>) : {};
  let oneDaySales: number | null = null;
  if (Array.isArray(body.intervals)) {
    for (const item of body.intervals) {
      if (!item || typeof item !== "object") continue;
      const row = item as { interval?: unknown; sales?: unknown };
      if (row.interval === "one_day" && typeof row.sales === "number" && row.sales >= 0) oneDaySales = row.sales;
    }
  }
  const symbol = typeof total.floor_price_symbol === "string" ? total.floor_price_symbol : null;
  const floor = amountFromDecimal(total.floor_price, symbol);
  return { floor: floor && floor.units > 0n ? floor : null, oneDaySales };
}

/**
 * One page of a collection's active listings, cheapest first.
 * GET /api/v2/listings/collection/{slug}/best
 */
export async function fetchBestListingsPage(
  slug: string,
  apiKey: string,
  cursor: string | null,
): Promise<{ listings: unknown[]; next: string | null }> {
  const params = new URLSearchParams({ limit: "100" });
  if (cursor) params.set("next", cursor);
  const body = await osGetWithPublicFallback(
    `/api/v2/listings/collection/${encodeURIComponent(slug)}/best?${params.toString()}`,
    apiKey,
  );
  const listings = Array.isArray(body.listings) ? body.listings : [];
  const next = typeof body.next === "string" && body.next.length > 0 ? body.next : null;
  return { listings, next };
}

/**
 * Collection sale events since a unix time, newest first, up to maxPages of 200.
 * GET /api/v2/events/collection/{slug}?event_type=sale&after=...
 */
export async function fetchCollectionSales(
  slug: string,
  apiKey: string,
  afterUnix: number,
  maxPages: number,
): Promise<ActivityPage> {
  const events: RawEvent[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < maxPages; page += 1) {
    const params = new URLSearchParams({ event_type: "sale", limit: "200", after: String(Math.floor(afterUnix)) });
    if (cursor) params.set("next", cursor);
    const body = await osGet(`/api/v2/events/collection/${encodeURIComponent(slug)}?${params.toString()}`, apiKey);
    const parsed = readEvents(body);
    events.push(...parsed.items);
    if (!parsed.next) return { events, partial: false };
    cursor = parsed.next;
  }
  return { events, partial: true };
}

/**
 * One page of the NFTs a wallet holds on one chain, every collection.
 * GET /api/v2/chain/{chain}/account/{address}/nfts
 */
export async function fetchAccountNftsPage(
  address: string,
  chain: string,
  apiKey: string,
  cursor: string | null,
): Promise<{ nfts: unknown[]; next: string | null }> {
  const params = new URLSearchParams({ limit: "200" });
  if (cursor) params.set("next", cursor);
  const body = await osGet(
    `/api/v2/chain/${encodeURIComponent(chain)}/account/${encodeURIComponent(address.toLowerCase())}/nfts?${params.toString()}`,
    apiKey,
  );
  const nfts = Array.isArray(body.nfts) ? body.nfts : [];
  const next = typeof body.next === "string" && body.next.length > 0 ? body.next : null;
  return { nfts, next };
}

async function fetchChainHoldings(
  address: string,
  slug: string,
  chain: string,
  contracts: Set<string>,
  apiKey: string,
): Promise<{ holdings: { token: string; qty: bigint }[]; partial: boolean }> {
  const holdings: { token: string; qty: bigint }[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 20; page += 1) {
    const params = new URLSearchParams();
    params.set("collection", slug);
    params.set("limit", "100");
    if (cursor) params.set("next", cursor);
    const body = await osGet(
      `/api/v2/chain/${encodeURIComponent(chain)}/account/${encodeURIComponent(address.toLowerCase())}/nfts?${params.toString()}`,
      apiKey,
    );
    const nfts = Array.isArray(body.nfts) ? body.nfts : [];
    for (const nft of nfts) {
      const holding = readHolding(nft, chain, slug, contracts);
      if (holding) holdings.push(holding);
    }
    const next = typeof body.next === "string" && body.next.length > 0 ? body.next : null;
    if (!next) return { holdings, partial: false };
    cursor = next;
  }
  return { holdings, partial: true };
}

async function scanKind(
  slug: string,
  eventType: "sale" | "mint",
  apiKey: string,
  wallets: Set<string>,
  maxPages: number,
): Promise<ActivityPage> {
  const events: RawEvent[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < maxPages; page += 1) {
    const params = new URLSearchParams();
    params.set("event_type", eventType);
    params.set("limit", "200");
    if (cursor) params.set("next", cursor);
    const body = await osGet(
      `/api/v2/events/collection/${encodeURIComponent(slug)}?${params.toString()}`,
      apiKey,
    );
    const parsed = readEvents(body);
    for (const event of parsed.items) {
      if (involvesWallet(event, wallets)) events.push(event);
    }
    if (!parsed.next) return { events, partial: false };
    cursor = parsed.next;
  }
  return { events, partial: true };
}

async function osGetWithPublicFallback(path: string, apiKey: string): Promise<Record<string, unknown>> {
  try {
    return await osGet(path, apiKey);
  } catch (error) {
    if (error instanceof OpenSeaError && error.reason === "auth") {
      return osGet(path, null);
    }
    throw error;
  }
}

async function osGet(path: string, apiKey: string | null): Promise<Record<string, unknown>> {
  let lastStatus = 502;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    let delayMs = 200 * attempt;
    try {
      const headers: Record<string, string> = { accept: "application/json" };
      if (apiKey) headers["x-api-key"] = apiKey;
      const response = await fetch(`${BASE}${path}`, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(25_000),
      });
      const body: unknown = await response.json().catch(() => null);
      if (response.ok && body && typeof body === "object") {
        return body as Record<string, unknown>;
      }
      lastStatus = response.status;
      if (response.status === 429) {
        // Back off for as long as OpenSea asks. If that is longer than we can hold
        // the request open, stop now and tell the user how long to wait.
        const waitMs = retryAfterMs(response.headers);
        if (attempt >= 3 || (waitMs != null && waitMs > MAX_RATE_WAIT_MS)) {
          throw failure(429, waitMs == null ? null : Math.ceil(waitMs / 1000));
        }
        delayMs = waitMs ?? 1_000 * attempt;
      } else {
        const retryable = response.status === 401 || response.status === 403 || response.status >= 500;
        const allowed = response.status === 401 || response.status === 403 ? 2 : 3;
        if (!retryable || attempt >= allowed) {
          throw failure(response.status);
        }
      }
    } catch (error) {
      if (error instanceof OpenSeaError) throw error;
      if (attempt >= 3) {
        throw new OpenSeaError("Could not reach OpenSea. Try again in a moment.", 502, "unavailable");
      }
    }
    await sleep(delayMs);
  }
  throw failure(lastStatus);
}

function failure(status: number, retryAfterSeconds: number | null = null): OpenSeaError {
  if (status === 401 || status === 403) {
    return new OpenSeaError("OpenSea rejected the API key for this request.", 502, "auth");
  }
  if (status === 404) {
    return new OpenSeaError("No OpenSea collection matches that slug.", 404, "not_found");
  }
  if (status === 429) {
    return new OpenSeaError("OpenSea is rate limiting lookups right now.", 503, "rate", retryAfterSeconds);
  }
  if (status === 400) {
    return new OpenSeaError("OpenSea rejected that collection or wallet.", 400, "unavailable");
  }
  return new OpenSeaError("OpenSea didn't return this data. Try again in a moment.", 502, "unavailable");
}

function parseCollection(body: Record<string, unknown>, slug: string): CollectionInfo {
  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : slug;
  const chains: string[] = [];
  const contracts = new Set<string>();
  if (Array.isArray(body.contracts)) {
    for (const item of body.contracts) {
      if (!item || typeof item !== "object") continue;
      const chain = String((item as { chain?: unknown }).chain ?? "").toLowerCase();
      const address = String((item as { address?: unknown }).address ?? "").toLowerCase();
      if (!chain || !/^0x[a-f0-9]{40}$/.test(address)) continue;
      contracts.add(`${chain}:${address}`);
      if (!chains.includes(chain)) chains.push(chain);
    }
  }
  const currencies: EthCurrency[] = [];
  const pricing = body.pricing_currencies;
  if (pricing && typeof pricing === "object") {
    for (const value of Object.values(pricing as Record<string, unknown>)) {
      const currency = currencyFromUnknown(value);
      if (currency) currencies.push(currency);
    }
  }
  const supply = typeof body.total_supply === "number" && body.total_supply >= 0 ? body.total_supply : null;
  return {
    name,
    slug,
    imageUrl: httpsUrl(body.image_url),
    chains,
    contracts,
    supply,
    currencies,
  };
}

function parseStats(body: Record<string, unknown>): StatsInfo {
  const total =
    body.total && typeof body.total === "object" ? (body.total as Record<string, unknown>) : {};
  const salesCount = typeof total.sales === "number" && total.sales >= 0 ? total.sales : null;
  const symbol = typeof total.floor_price_symbol === "string" ? total.floor_price_symbol.toUpperCase() : null;
  const price = total.floor_price;
  if ((typeof price !== "number" && typeof price !== "string") || (symbol != null && symbol !== "ETH" && symbol !== "WETH")) {
    return { floorWei: null, salesCount, source: null };
  }
  try {
    const floorWei = typeof price === "number" ? numberToWei(price) : decimalToWei(price);
    if (floorWei < 0n) return { floorWei: null, salesCount, source: null };
    return { floorWei, salesCount, source: "stats" };
  } catch {
    return { floorWei: null, salesCount, source: null };
  }
}

function readEvents(body: Record<string, unknown>): { items: RawEvent[]; next: string | null } {
  const items = Array.isArray(body.asset_events) ? (body.asset_events as RawEvent[]) : [];
  const next = typeof body.next === "string" && body.next.length > 0 ? body.next : null;
  return { items, next };
}

function readHolding(
  nft: unknown,
  chain: string,
  slug: string,
  contracts: Set<string>,
): { token: string; qty: bigint } | null {
  if (!nft || typeof nft !== "object") return null;
  const row = nft as {
    identifier?: string | number;
    contract?: string;
    collection?: string;
    quantity?: number | string;
    quantity_string?: string;
  };
  if (row.collection && row.collection.toLowerCase() !== slug) return null;
  const contract = (row.contract ?? "").toLowerCase();
  if (!contract) return null;
  if (contracts.size > 0 && !contracts.has(`${chain}:${contract}`)) return null;
  const identifier = row.identifier == null ? "" : String(row.identifier);
  if (!identifier) return null;
  const qty = parseNftQty(row.quantity_string ?? row.quantity);
  if (qty <= 0n) return null;
  return { token: `${chain}:${contract}:${identifier}`, qty };
}

function parseNftQty(value: number | string | undefined): bigint {
  if (value == null) return 1n;
  if (typeof value === "string" && /^\d+$/.test(value)) return BigInt(value);
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) return BigInt(value);
  return 1n;
}

function involvesWallet(event: RawEvent, wallets: Set<string>): boolean {
  return [event.buyer, event.seller, event.from_address, event.to_address].some(
    (value) => typeof value === "string" && wallets.has(value.toLowerCase()),
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function ethTokenDecimals(currencies: EthCurrency[]): Map<string, number> {
  const tokens = new Map<string, number>([[ZERO, 18]]);
  for (const currency of currencies) {
    if (
      currency.symbol === "ETH" ||
      currency.symbol === "WETH" ||
      currency.ethPerTokenWei === 10n ** 18n
    ) {
      tokens.set(currency.address, currency.decimals);
    }
  }
  return tokens;
}
