import { roiPercent } from "./money";
import type { SaleLeg, TransferLeg } from "./types";

export type HoldingInput = {
  token: string;
  qty: bigint;
};

export type ComputeInput = {
  sales: SaleLeg[];
  transfers: TransferLeg[];
  holdings: HoldingInput[] | null;
  floorWei: bigint | null;
  partial: boolean;
  holdingsNote: string | null;
  holdingsEstimated: boolean;
  floorSource: "stats" | "best_ask" | "unavailable";
};

export type ComputeResult = {
  boughtCount: bigint;
  spentWei: bigint;
  avgWei: bigint | null;
  soldCount: bigint;
  receivedWei: bigint;
  heldCount: bigint;
  heldValueWei: bigint | null;
  realizedWei: bigint;
  unrealizedWei: bigint | null;
  totalWei: bigint | null;
  roiPct: string | null;
  notes: string[];
  cardNote: string | null;
  partial: boolean;
};

type Lot = {
  qty: bigint;
  cost: bigint | null;
};

type Action = {
  ts: number;
  order: number;
  tx: string;
  token: string;
  kind: "acquire" | "dispose";
  qty: bigint;
  amount: bigint | null;
  source: "buy" | "sell" | "mint" | "transfer";
  mintZero: boolean;
};

export function computePnl(input: ComputeInput): ComputeResult {
  const sales = input.sales.map((sale) => ({ ...sale }));
  const bundledOrders = countSharedOrders(sales);
  const saleTokens = new Set(sales.map((sale) => `${sale.tx}:${sale.token}`));
  const transfers = input.transfers.filter((transfer) => !saleTokens.has(`${transfer.tx}:${transfer.token}`));

  const actions: Action[] = [];
  for (const sale of sales) {
    actions.push({
      ts: sale.ts,
      order: sale.side === "buy" ? 0 : 1,
      tx: sale.tx,
      token: sale.token,
      kind: sale.side === "buy" ? "acquire" : "dispose",
      qty: sale.qty,
      amount: sale.paymentWei,
      source: sale.side === "buy" ? "buy" : "sell",
      mintZero: false,
    });
  }
  for (const transfer of transfers) {
    const mintIn = transfer.mint && transfer.direction === "in";
    const mintUnknown = mintIn && transfer.mintCostUnknown === true;
    const mintZero = mintIn && !mintUnknown && transfer.mintCostWei == null;
    actions.push({
      ts: transfer.ts,
      order: transfer.direction === "in" ? 0 : 1,
      tx: transfer.tx,
      token: transfer.token,
      kind: transfer.direction === "in" ? "acquire" : "dispose",
      qty: transfer.qty,
      amount: mintIn ? (mintUnknown ? null : (transfer.mintCostWei ?? 0n)) : null,
      source: mintIn ? "mint" : "transfer",
      mintZero,
    });
  }
  actions.sort((a, b) => a.ts - b.ts || a.order - b.order || (a.tx < b.tx ? -1 : a.tx > b.tx ? 1 : 0));

  const inventory = new Map<string, Lot[]>();
  let boughtCount = 0n;
  let spentWei = 0n;
  let pricedBuyQty = 0n;
  let soldCount = 0n;
  let receivedWei = 0n;
  let capitalWei = 0n;
  let realizedWei = 0n;
  let mintZeroCount = 0n;
  let mintUnknownCount = 0n;
  let transferOutCount = 0n;
  let unpricedQty = 0n;
  let excludedProceedsWei = 0n;
  let weth = false;

  for (const sale of sales) {
    if (sale.weth) weth = true;
  }

  for (const action of actions) {
    if (action.source === "buy") {
      boughtCount += action.qty;
      if (action.amount == null) unpricedQty += action.qty;
      else {
        spentWei += action.amount;
        pricedBuyQty += action.qty;
        capitalWei += action.amount;
      }
    } else if (action.source === "sell") {
      soldCount += action.qty;
      if (action.amount == null) unpricedQty += action.qty;
      else receivedWei += action.amount;
    } else if (action.source === "mint") {
      // Mints count as acquisitions on the card ("Mint / Bought"): paid mints
      // add their chain-read cost to spend and the priced-average denominator;
      // free mints add to the count only.
      boughtCount += action.qty;
      if (action.mintZero) mintZeroCount += action.qty;
      else if (action.amount == null) mintUnknownCount += action.qty;
      else {
        spentWei += action.amount;
        pricedBuyQty += action.qty;
      }
      if (action.amount != null) capitalWei += action.amount;
    } else if (action.kind === "dispose") {
      transferOutCount += action.qty;
    }

    if (action.kind === "acquire") {
      const lots = inventory.get(action.token) ?? [];
      lots.push({
        qty: action.qty,
        cost: action.amount,
      });
      inventory.set(action.token, lots);
      continue;
    }

    let left = action.qty;
    let allocated = 0n;
    const lots = inventory.get(action.token) ?? [];
    while (left > 0n) {
      const lot = lots[0];
      if (!lot) {
        if (action.source === "sell" && action.amount != null) {
          excludedProceedsWei += action.amount - allocated;
        }
        break;
      }
      const take = left < lot.qty ? left : lot.qty;
      const finishing = take === left;
      const portion =
        action.amount == null
          ? null
          : finishing
            ? action.amount - allocated
            : (action.amount * take) / action.qty;
      if (portion != null) allocated += portion;
      const cost = lot.cost == null ? null : take === lot.qty ? lot.cost : (lot.cost * take) / lot.qty;
      if (lot.cost != null && cost != null) lot.cost -= cost;
      lot.qty -= take;
      if (lot.qty === 0n) lots.shift();
      left -= take;
      if (action.source === "sell" && portion != null && cost != null) {
        realizedWei += portion - cost;
      } else if (action.source === "sell" && portion != null && cost == null) {
        excludedProceedsWei += portion;
      }
    }
    inventory.set(action.token, lots);
  }

  const derived: HoldingInput[] = [];
  for (const [token, lots] of inventory) {
    const qty = lots.reduce((sum, lot) => sum + lot.qty, 0n);
    if (qty > 0n) derived.push({ token, qty });
  }
  const heldList = mergeHoldings(input.holdings ?? derived);

  let heldCount = 0n;
  for (const holding of heldList) heldCount += holding.qty;
  const heldValueWei = input.floorWei == null ? null : input.floorWei * heldCount;

  let unknownHeld = 0n;
  let unrealizedWei: bigint | null = input.floorWei == null ? null : 0n;
  if (input.floorWei != null && unrealizedWei != null) {
    const floor = input.floorWei;
    for (const holding of heldList) {
      let need = holding.qty;
      const lots = inventory.get(holding.token) ?? [];
      for (const lot of lots) {
        if (need === 0n) break;
        const take = need < lot.qty ? need : lot.qty;
        if (lot.cost == null) unknownHeld += take;
        else unrealizedWei += floor * take - (lot.cost * take) / lot.qty;
        need -= take;
      }
      if (need > 0n) unknownHeld += need;
    }
  }

  const totalWei = unrealizedWei == null ? null : realizedWei + unrealizedWei;
  const roiPct = totalWei == null ? null : roiPercent(totalWei, capitalWei);

  const notes: string[] = [];
  if (input.partial) {
    notes.push("OpenSea returned more activity than this request loaded. Totals can be missing trades.");
  }
  if (input.floorSource === "best_ask") {
    notes.push("Collection stats were unavailable, so the floor is the best OpenSea ask, including fees.");
  } else if (input.floorSource === "unavailable") {
    notes.push("The collection floor was unavailable, so unrealized PnL is blank.");
  }
  if (input.holdingsNote) notes.push(input.holdingsNote);
  if (mintZeroCount > 0n) {
    notes.push(
      `${countNoun(mintZeroCount)} had no mint price on OpenSea or on chain, so ${mintZeroCount === 1n ? "that cost is" : "those costs are"} 0.`,
    );
  }
  if (mintUnknownCount > 0n) {
    notes.push(
      `${countNoun(mintUnknownCount)} ${mintUnknownCount === 1n ? "was" : "were"} minted with a token other than ETH or WETH, so ${mintUnknownCount === 1n ? "its" : "their"} cost was left unknown.`,
    );
  }
  if (unknownHeld > 0n) {
    notes.push(
      `${countNoun(unknownHeld)} ${unknownHeld === 1n ? "has" : "have"} no known ETH cost (transfer in, unpriced payment, or missing history) and ${unknownHeld === 1n ? "is" : "are"} left out of unrealized PnL. Floor value still includes ${unknownHeld === 1n ? "it" : "them"}.`,
    );
  }
  if (transferOutCount > 0n) {
    notes.push(
      `${countNoun(transferOutCount)} ${transferOutCount === 1n ? "was" : "were"} transferred out with no sale. Proceeds are unknown, so that is not booked as a realized loss.`,
    );
  }
  if (unpricedQty > 0n) {
    notes.push(
      `${countNoun(unpricedQty)} ${unpricedQty === 1n ? "was" : "were"} paid in a token OpenSea did not price in ETH, so ${unpricedQty === 1n ? "that amount is" : "those amounts are"} left out of the ETH totals.`,
    );
  }
  if (excludedProceedsWei > 0n) {
    notes.push("Some sales had no ETH cost basis, so those proceeds are not included in realized PnL.");
  }
  if (bundledOrders > 0) {
    notes.push(
      bundledOrders === 1
        ? "One order filled several items in one transaction. Each item's reported payment is counted on its own."
        : `${bundledOrders} orders filled several items in one transaction. Each item's reported payment is counted on its own.`,
    );
  }
  if (weth) notes.push("WETH is counted 1:1 with ETH.");

  const caveats: string[] = [];
  if (input.partial) caveats.push("History incomplete");
  if (input.floorSource === "best_ask") caveats.push("Floor is the best ask");
  if (input.floorSource === "unavailable") caveats.push("Floor unavailable");
  if (input.holdingsEstimated) caveats.push("Holdings estimated");
  if (mintZeroCount > 0n) caveats.push("Mint price missing, cost 0");
  if (mintUnknownCount > 0n) caveats.push("Mint paid in another token");
  if (unknownHeld > 0n) caveats.push("Some holdings excluded from PnL");
  if (unpricedQty > 0n || excludedProceedsWei > 0n) caveats.push("Some payments not in ETH");
  if (bundledOrders > 0) caveats.push("Multi-item orders counted per item");
  if (weth) caveats.push("WETH = ETH");
  const cardNote = caveats.length > 0 ? caveats.join(" · ") : null;

  const avgWei = pricedBuyQty > 0n ? spentWei / pricedBuyQty : null;

  return {
    boughtCount,
    spentWei,
    avgWei,
    soldCount,
    receivedWei,
    heldCount,
    heldValueWei,
    realizedWei,
    unrealizedWei,
    totalWei,
    roiPct,
    notes,
    cardNote,
    partial: input.partial,
  };
}

function countSharedOrders(sales: SaleLeg[]): number {
  // Items that share one order in one transaction are counted per event.
  // OpenSea reports each fill's own payment (verified on chain against
  // Seaport OrderFulfilled logs), so splitting a shared payment across the
  // items would understate the real cost. This only counts the groups so
  // the card can say they existed.
  const groups = new Map<string, number>();
  for (const sale of sales) {
    if (!sale.orderHash || sale.paymentWei == null) continue;
    const key = `${sale.tx}|${sale.orderHash}|${sale.side}|${sale.symbol}`;
    groups.set(key, (groups.get(key) ?? 0) + 1);
  }
  let shared = 0;
  for (const count of groups.values()) if (count > 1) shared += 1;
  return shared;
}

function mergeHoldings(holdings: HoldingInput[]): HoldingInput[] {
  const merged = new Map<string, bigint>();
  for (const holding of holdings) {
    if (holding.qty <= 0n) continue;
    merged.set(holding.token, (merged.get(holding.token) ?? 0n) + holding.qty);
  }
  return [...merged.entries()].map(([token, qty]) => ({ token, qty }));
}

function countNoun(qty: bigint): string {
  return qty === 1n ? "1 NFT" : `${qty.toString()} NFTs`;
}
