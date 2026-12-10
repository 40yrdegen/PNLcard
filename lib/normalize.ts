import { decimalToWei, numberToWei, toWei18 } from "./money";
import type { EthCurrency, RawEvent, RawPayment, SaleLeg, TransferLeg } from "./types";

const ZERO = "0x0000000000000000000000000000000000000000";

export function normalizeActivity(
  events: RawEvent[],
  wallet: string,
  currencies: EthCurrency[],
  slug: string,
): { sales: SaleLeg[]; transfers: TransferLeg[] } {
  const owner = wallet.toLowerCase();
  const sales: SaleLeg[] = [];
  const transfers: TransferLeg[] = [];
  const seen = new Set<string>();

  for (const event of events) {
    const key = dedupeKey(event);
    if (seen.has(key)) continue;
    seen.add(key);

    const collection = event.nft?.collection?.toLowerCase();
    if (collection && collection !== slug) continue;

    const token = tokenKey(event);
    const qty = parseQty(event.quantity);
    if (!token || qty <= 0n) continue;

    if (event.event_type === "sale") {
      const buyer = lower(event.buyer);
      const seller = lower(event.seller);
      if (buyer === owner && seller === owner) continue;
      const side = buyer === owner ? "buy" : seller === owner ? "sell" : null;
      if (!side) continue;
      const payment = pricePayment(event.payment, currencies);
      sales.push({
        token,
        qty,
        side,
        paymentWei: payment.wei,
        orderHash: event.order_hash || null,
        tx: event.transaction ?? "",
        ts: event.event_timestamp ?? 0,
        symbol: payment.symbol,
        weth: payment.weth,
      });
      continue;
    }

    if (event.event_type === "transfer" || event.event_type === "mint") {
      const from = lower(event.from_address);
      const to = lower(event.to_address);
      const mint =
        event.event_type === "mint" ||
        event.transfer_type === "mint" ||
        from === ZERO;
      const toWallet = to === owner;
      const fromWallet = from === owner;
      let direction: "in" | "out" | null = null;
      if (mint && toWallet) direction = "in";
      else if (toWallet && !fromWallet) direction = "in";
      else if (fromWallet && !toWallet) direction = "out";
      if (!direction) continue;
      const payment = mint ? pricePayment(event.payment, currencies) : null;
      transfers.push({
        token,
        qty,
        direction,
        mint,
        mintCostWei: mint ? payment?.wei ?? null : null,
        tx: event.transaction ?? "",
        ts: event.event_timestamp ?? 0,
      });
    }
  }

  return { sales, transfers };
}

function pricePayment(
  payment: RawPayment | null | undefined,
  currencies: EthCurrency[],
): { wei: bigint | null; symbol: string; weth: boolean } {
  if (!payment || payment.quantity == null) {
    return { wei: null, symbol: "", weth: false };
  }
  const quantity = String(payment.quantity);
  if (!/^\d+$/.test(quantity)) return { wei: null, symbol: "", weth: false };

  const symbol = (payment.symbol ?? "").toUpperCase();
  const address = (payment.token_address ?? "").toLowerCase();
  const matched =
    currencies.find((currency) => currency.address === address) ??
    currencies.find((currency) => currency.symbol === symbol);
  const weth = symbol === "WETH" || matched?.symbol === "WETH";
  const ethLike = symbol === "ETH" || weth || address === ZERO || matched?.ethPerTokenWei === 10n ** 18n;

  const decimals =
    payment.decimals ??
    matched?.decimals ??
    (symbol === "ETH" || symbol === "WETH" || address === ZERO ? 18 : null);
  if (decimals == null) return { wei: null, symbol, weth };

  let tokenWei: bigint;
  try {
    tokenWei = toWei18(BigInt(quantity), decimals);
  } catch {
    return { wei: null, symbol, weth };
  }

  if (ethLike && (symbol === "ETH" || symbol === "WETH" || address === ZERO || matched?.ethPerTokenWei === 10n ** 18n)) {
    return { wei: tokenWei, symbol: symbol || "ETH", weth };
  }

  if (!matched) return { wei: null, symbol, weth };
  return {
    wei: (tokenWei * matched.ethPerTokenWei) / 10n ** 18n,
    symbol,
    weth,
  };
}

function tokenKey(event: RawEvent): string | null {
  const contract = event.nft?.contract?.toLowerCase();
  const identifier = event.nft?.identifier;
  if (!contract || identifier == null || identifier === "") return null;
  const chain = (event.chain ?? "").toLowerCase();
  return `${chain}:${contract}:${String(identifier)}`;
}

function parseQty(value: number | string | undefined): bigint {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return BigInt(value);
  if (typeof value === "string" && /^\d+$/.test(value)) return BigInt(value);
  return 0n;
}

function lower(value: string | undefined): string {
  return (value ?? "").toLowerCase();
}

function dedupeKey(event: RawEvent): string {
  return [
    event.event_type,
    event.transaction,
    event.order_hash,
    event.transfer_type,
    event.chain,
    event.nft?.contract,
    event.nft?.identifier,
    event.buyer,
    event.seller,
    event.from_address,
    event.to_address,
    event.quantity,
    event.payment?.quantity,
  ].join("|");
}

export function currencyFromUnknown(value: unknown): EthCurrency | null {
  if (!value || typeof value !== "object") return null;
  const row = value as {
    address?: string;
    symbol?: string;
    decimals?: number;
    eth_price?: string | number;
  };
  if (!row.address || !row.symbol) return null;
  let ethPerTokenWei: bigint;
  try {
    ethPerTokenWei =
      typeof row.eth_price === "number" ? numberToWei(row.eth_price) : decimalToWei(String(row.eth_price ?? ""));
  } catch {
    return null;
  }
  if (ethPerTokenWei <= 0n) return null;
  const decimals = Number.isInteger(row.decimals) ? Number(row.decimals) : 18;
  return {
    address: row.address.toLowerCase(),
    symbol: row.symbol.toUpperCase(),
    decimals,
    ethPerTokenWei,
  };
}
