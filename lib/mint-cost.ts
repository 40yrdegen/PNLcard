import { chainEndpoint } from "./chains";
import type { TransferLeg } from "./types";

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const TRANSFER_SINGLE_TOPIC = "0xc3d58168c5ae7397731d063d5bbf3d657854427343f4c083240f7aacaa2d0f62";
// SeaDropMint(address indexed nftContract, address indexed minter, address indexed feeRecipient,
//             address payer, uint256 quantityMinted, uint256 unitMintPrice, uint256 feeBps, uint256 dropStageIndex)
// Relayed/gasless SeaDrop mints carry 0 native value on the outer tx; the real
// price only exists in this event, so without parsing it a paid mint reads as free.
const SEADROP_MINT_TOPIC = "0xe90cf9cc0a552cf52ea6ff74ece0f1c8ae8cc9ad630d3181f55ac43ca076b7d6";
const ZERO_TOPIC = `0x${"0".repeat(64)}`;
const ZERO_ADDRESS = `0x${"0".repeat(40)}`;

export type MintPriceKind = "native" | "weth" | "free" | "erc20-unknown" | "unavailable";

export type MintTxPrice = {
  perTokenWei: bigint | null;
  kind: MintPriceKind;
};

export type ChainLog = {
  address: string;
  topics: string[];
  data: string;
};

type CacheEntry = MintTxPrice;

const cache = new Map<string, CacheEntry>();
const CACHE_LIMIT = 500;

export function priceMintFromChainData(input: {
  valueWei: bigint;
  logs: ChainLog[];
  wallets: readonly string[];
  weth: readonly string[];
}): MintTxPrice {
  const wallets = new Set(input.wallets.map((wallet) => wallet.toLowerCase()));
  const weth = new Set(input.weth.map((token) => token.toLowerCase()));
  let minted = 0n;
  let wethPaid = 0n;
  let seaDropPaid = 0n;
  let otherErc20 = false;

  for (const log of input.logs) {
    const topics = log.topics.map((topic) => topic.toLowerCase());
    if (topics[0] === SEADROP_MINT_TOPIC && topics.length >= 3) {
      const minter = topicAddress(topics[2]);
      if (!wallets.has(minter)) continue;
      const quantity = wordAt(log.data, 1);
      const unitPrice = wordAt(log.data, 2);
      if (quantity != null && quantity > 0n && unitPrice != null) seaDropPaid += quantity * unitPrice;
      continue;
    }
    if (topics[0] === TRANSFER_TOPIC && topics.length >= 4 && topics[1] === ZERO_TOPIC) {
      const to = topicAddress(topics[2]);
      if (wallets.has(to)) minted += 1n;
      continue;
    }
    if (topics[0] === TRANSFER_SINGLE_TOPIC && topics.length >= 4 && topics[2] === ZERO_TOPIC) {
      const to = topicAddress(topics[3]);
      if (!wallets.has(to)) continue;
      const quantity = wordAt(log.data, 1);
      if (quantity != null && quantity > 0n) minted += quantity;
      continue;
    }
    if (topics[0] === TRANSFER_TOPIC && topics.length === 3) {
      const from = topicAddress(topics[1]);
      if (!wallets.has(from) || from === ZERO_ADDRESS) continue;
      const amount = wordAt(log.data, 0);
      if (amount == null || amount === 0n) continue;
      if (weth.has(log.address.toLowerCase())) wethPaid += amount;
      else otherErc20 = true;
    }
  }

  if (minted === 0n) return { perTokenWei: null, kind: "unavailable" };
  if (input.valueWei > 0n) return { perTokenWei: input.valueWei / minted, kind: "native" };
  if (seaDropPaid > 0n) return { perTokenWei: seaDropPaid / minted, kind: "native" };
  if (otherErc20) return { perTokenWei: null, kind: "erc20-unknown" };
  if (wethPaid > 0n) return { perTokenWei: wethPaid / minted, kind: "weth" };
  return { perTokenWei: 0n, kind: "free" };
}

export async function applyOnChainMintCosts(
  transfers: TransferLeg[],
  wallets: readonly string[],
): Promise<{ transfers: TransferLeg[]; notes: string[]; cardNote: string | null }> {
  const mints = transfers.filter((transfer) => transfer.mint && transfer.direction === "in" && transfer.tx);
  if (mints.length === 0) return { transfers, notes: [], cardNote: null };

  const groups = new Map<string, { chain: string; tx: string }>();
  for (const transfer of mints) {
    const chain = transfer.token.split(":")[0];
    if (!chain) continue;
    groups.set(`${chain}:${transfer.tx.toLowerCase()}`, { chain, tx: transfer.tx });
  }

  const prices = new Map<string, MintTxPrice>();
  const jobs = [...groups.entries()];
  let cursor = 0;
  async function worker() {
    while (cursor < jobs.length) {
      const index = cursor;
      cursor += 1;
      const [key, group] = jobs[index];
      prices.set(key, await lookupMintTx(group.chain, group.tx, wallets));
    }
  }
  const workers = Math.min(3, jobs.length);
  await Promise.all(Array.from({ length: workers }, () => worker()));

  let nativeOrWeth = 0n;
  let free = 0n;
  let unknown = 0n;
  const next = transfers.map((transfer) => {
    if (!transfer.mint || transfer.direction !== "in" || !transfer.tx) return transfer;
    const chain = transfer.token.split(":")[0];
    const price = prices.get(`${chain}:${transfer.tx.toLowerCase()}`);
    if (!price || price.kind === "unavailable") return transfer;
    if (price.kind === "erc20-unknown") {
      unknown += transfer.qty;
      return { ...transfer, mintCostWei: null, mintCostUnknown: true };
    }
    if (price.kind === "free") free += transfer.qty;
    else nativeOrWeth += transfer.qty;
    return {
      ...transfer,
      mintCostWei: (price.perTokenWei ?? 0n) * transfer.qty,
      mintCostUnknown: false,
    };
  });

  const notes: string[] = [];
  if (nativeOrWeth > 0n || free > 0n) {
    notes.push(
      "Mint cost is the ETH or WETH paid in the mint transaction, divided by how many tokens that wallet minted in the same transaction. Gas is not included.",
    );
  }
  if (free > 0n) notes.push("Free mints, with no ETH or WETH paid, use a cost of 0.");
  if (unknown > 0n) {
    notes.push("Some mints were paid in a token other than ETH or WETH, so that cost was left unknown.");
  }
  const cardNote =
    nativeOrWeth > 0n ? "Mint cost from chain, gas excluded" : free > 0n ? "Free mints cost 0" : null;
  return { transfers: next, notes, cardNote };
}

async function lookupMintTx(chain: string, txHash: string, wallets: readonly string[]): Promise<MintTxPrice> {
  const endpoint = chainEndpoint(chain);
  if (!endpoint || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) return { perTokenWei: null, kind: "unavailable" };
  const cacheKey = `${chain}:${txHash.toLowerCase()}:${[...wallets].map((wallet) => wallet.toLowerCase()).sort().join(",")}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const fromBlockscout = await readBlockscout(endpoint.chainId, txHash);
  const chainData = fromBlockscout ?? (await readRpc(endpoint.rpc, txHash));
  let price = chainData
    ? priceMintFromChainData({ ...chainData, wallets, weth: endpoint.weth })
    : { perTokenWei: null, kind: "unavailable" as const };
  // Blockscout's token-transfer list never includes mint-module events like
  // SeaDropMint, so a relayed paid mint looks free there. Re-check the raw RPC
  // receipt before trusting a free/unavailable verdict from Blockscout data.
  if (fromBlockscout && (price.kind === "free" || price.kind === "unavailable")) {
    const rpcData = await readRpc(endpoint.rpc, txHash);
    if (rpcData) {
      const rpcPrice = priceMintFromChainData({ ...rpcData, wallets, weth: endpoint.weth });
      if (rpcPrice.kind !== "unavailable") price = rpcPrice;
    }
  }
  remember(cacheKey, price);
  return price;
}

async function readBlockscout(chainId: number, txHash: string): Promise<{ valueWei: bigint; logs: ChainLog[] } | null> {
  const apiKey = process.env.BLOCKSCOUT_API_KEY?.trim();
  if (!apiKey) return null;
    const headers = { accept: "application/json", authorization: `Bearer ${apiKey}`, "user-agent": "pnlcard/1.0" };
  try {
    const [txResponse, transferResponse] = await Promise.all([
      fetch(`https://api.blockscout.com/${chainId}/api/v2/transactions/${txHash}`, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      }),
      fetch(`https://api.blockscout.com/${chainId}/api/v2/transactions/${txHash}/token-transfers?type=ERC-20,ERC-721,ERC-1155`, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      }),
    ]);
    if (!txResponse.ok || !transferResponse.ok) return null;
    const tx = (await txResponse.json()) as { value?: string };
    const transfers = (await transferResponse.json()) as { items?: unknown[] };
    if (!tx.value || !/^\d+$/.test(tx.value)) return null;
    return { valueWei: BigInt(tx.value), logs: blockscoutToLogs(transfers.items ?? []) };
  } catch {
    return null;
  }
}

async function readRpc(rpc: string, txHash: string): Promise<{ valueWei: bigint; logs: ChainLog[] } | null> {
  try {
    const [tx, receipt] = await Promise.all([
      rpcCall(rpc, "eth_getTransactionByHash", [txHash]),
      rpcCall(rpc, "eth_getTransactionReceipt", [txHash]),
    ]);
    if (!tx || typeof tx !== "object" || !receipt || typeof receipt !== "object") return null;
    const value = (tx as { value?: string }).value;
    const logs = (receipt as { logs?: ChainLog[] }).logs;
    if (!value || !Array.isArray(logs)) return null;
    return { valueWei: BigInt(value), logs };
  } catch {
    return null;
  }
}

async function rpcCall(rpc: string, method: string, params: unknown[]): Promise<unknown> {
  const response = await fetch(rpc, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", "user-agent": "pnlcard/1.0" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { result?: unknown; error?: unknown };
  if (body.error) return null;
  return body.result ?? null;
}

function blockscoutToLogs(items: unknown[]): ChainLog[] {
  const logs: ChainLog[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const row = item as {
      from?: { hash?: string };
      to?: { hash?: string };
      token?: { address?: string; type?: string };
      total?: { value?: string };
    };
    const token = row.token?.address;
    const from = row.from?.hash;
    const to = row.to?.hash;
    if (!token || !from || !to) continue;
    const type = (row.token?.type ?? "").toUpperCase();
    if (type.includes("721")) {
      logs.push({
        address: token,
        topics: [TRANSFER_TOPIC, padTopic(from), padTopic(to), padTopic("0x1")],
        data: "0x",
      });
      continue;
    }
    if (type.includes("20")) {
      const value = row.total?.value && /^\d+$/.test(row.total.value) ? BigInt(row.total.value) : 0n;
      logs.push({
        address: token,
        topics: [TRANSFER_TOPIC, padTopic(from), padTopic(to)],
        data: `0x${value.toString(16).padStart(64, "0")}`,
      });
    }
  }
  return logs;
}

function padTopic(address: string): string {
  return `0x${address.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;
}

function topicAddress(topic: string): string {
  return `0x${topic.slice(-40).toLowerCase()}`;
}

function wordAt(data: string, index: number): bigint | null {
  const hex = data.startsWith("0x") ? data.slice(2) : data;
  const start = index * 64;
  const word = hex.slice(start, start + 64);
  if (word.length !== 64) return null;
  try {
    return BigInt(`0x${word}`);
  } catch {
    return null;
  }
}

function remember(key: string, price: MintTxPrice) {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, price);
  if (cache.size <= CACHE_LIMIT) return;
  const oldest = cache.keys().next().value;
  if (oldest) cache.delete(oldest);
}
