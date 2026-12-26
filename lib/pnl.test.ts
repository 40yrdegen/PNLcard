import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { listingAskWei } from "./listing";
import { decimalToWei, formatEth, numberToWei } from "./money";
import { normalizeActivity } from "./normalize";
import { computePnl, type ComputeInput } from "./pnl";
import { parseAddress, parseAddressList, parseCollectionSlug, shortAddress } from "./parse";
import type { SaleLeg, TransferLeg } from "./types";

const TOKEN = "ethereum:0x1111111111111111111111111111111111111111:1";
const TOKEN_B = "ethereum:0x1111111111111111111111111111111111111111:2";
const WALLET = "0x2222222222222222222222222222222222222222";

function input(overrides: Partial<ComputeInput> = {}): ComputeInput {
  return {
    sales: [],
    transfers: [],
    holdings: [],
    floorWei: decimalToWei("0.2"),
    partial: false,
    holdingsNote: null,
    holdingsEstimated: false,
    floorSource: "stats",
    ...overrides,
  };
}

function buy(token: string, eth: string, extra: Partial<SaleLeg> = {}): SaleLeg {
  return {
    token,
    qty: 1n,
    side: "buy",
    paymentWei: decimalToWei(eth),
    orderHash: null,
    tx: "0xbuy",
    ts: 1,
    symbol: "ETH",
    weth: false,
    ...extra,
  };
}

function sell(token: string, eth: string, extra: Partial<SaleLeg> = {}): SaleLeg {
  return {
    token,
    qty: 1n,
    side: "sell",
    paymentWei: decimalToWei(eth),
    orderHash: null,
    tx: "0xsell",
    ts: 2,
    symbol: "ETH",
    weth: false,
    ...extra,
  };
}

describe("money", () => {
  it("converts a floor string without binary drift", () => {
    assert.equal(decimalToWei("0.1351"), 135100000000000000n);
    assert.equal(numberToWei(0.1351), 135100000000000000n);
    assert.equal(formatEth(25100000000000000n), "0.0251");
  });
});

describe("parse", () => {
  it("accepts a collection url, a bare slug, and a wallet", () => {
    assert.equal(parseCollectionSlug("https://opensea.io/collection/example-collection"), "example-collection");
    assert.equal(parseCollectionSlug("https://opensea.io/collection/example-collection/overview"), "example-collection");
    assert.equal(parseCollectionSlug("opensea.io/collection/example-collection"), "example-collection");
    assert.equal(parseCollectionSlug("Example-Collection"), "example-collection");
    assert.equal(parseCollectionSlug("https://example.com/collection/example-collection"), null);
    assert.equal(parseAddress(WALLET), WALLET);
    assert.equal(parseAddress("not-an-address"), null);
    assert.equal(shortAddress(WALLET), "0x2222…2222");
    const other = "0x3333333333333333333333333333333333333333";
    const listed = parseAddressList(`${WALLET}, ${WALLET.toLowerCase()}\n${other} not-an-address`);
    assert.deepEqual(listed.addresses, [WALLET, other]);
    assert.deepEqual(listed.invalid, ["not-an-address"]);
  });
});

describe("pnl", () => {
  it("prices a held buy against the floor", () => {
    const result = computePnl(
      input({
        floorWei: decimalToWei("0.1351"),
        sales: [buy(TOKEN, "0.11", { symbol: "WETH", weth: true, tx: "0xsame" })],
        transfers: [
          {
            token: TOKEN,
            qty: 1n,
            direction: "in",
            mint: false,
            mintCostWei: null,
            tx: "0xsame",
            ts: 1,
          },
        ],
        holdings: [{ token: TOKEN, qty: 1n }],
      }),
    );
    assert.equal(result.boughtCount, 1n);
    assert.equal(result.spentWei, decimalToWei("0.11"));
    assert.equal(result.avgWei, decimalToWei("0.11"));
    assert.equal(result.soldCount, 0n);
    assert.equal(result.heldCount, 1n);
    assert.equal(result.heldValueWei, decimalToWei("0.1351"));
    assert.equal(result.realizedWei, 0n);
    assert.equal(result.unrealizedWei, 25100000000000000n);
    assert.equal(result.totalWei, 25100000000000000n);
    assert.equal(result.roiPct, "22.82");
    assert.match(result.cardNote ?? "", /WETH = ETH/);
    assert.equal(result.notes.some((note) => note.includes("no known ETH cost")), false);
  });

  it("realizes a profitable sale and a losing sale", () => {
    const profit = computePnl(
      input({
        sales: [buy(TOKEN, "1", { ts: 1 }), sell(TOKEN, "1.5", { ts: 2 })],
        floorWei: decimalToWei("2"),
      }),
    );
    assert.equal(profit.realizedWei, decimalToWei("0.5"));
    assert.equal(profit.unrealizedWei, 0n);
    assert.equal(profit.roiPct, "50.00");
    assert.equal(profit.heldCount, 0n);

    const loss = computePnl(
      input({
        sales: [buy(TOKEN, "2", { ts: 1 }), sell(TOKEN, "1", { ts: 2 })],
      }),
    );
    assert.equal(loss.realizedWei, decimalToWei("-1"));
    assert.equal(loss.roiPct, "-50.00");
  });

  it("uses FIFO when only part of a position is sold", () => {
    const result = computePnl(
      input({
        floorWei: decimalToWei("1.5"),
        sales: [
          buy(TOKEN, "2", { qty: 2n, ts: 1, tx: "0xa" }),
          sell(TOKEN, "3", { qty: 1n, ts: 2, tx: "0xb" }),
        ],
        holdings: [{ token: TOKEN, qty: 1n }],
      }),
    );
    assert.equal(result.realizedWei, decimalToWei("2"));
    assert.equal(result.unrealizedWei, decimalToWei("0.5"));
    assert.equal(result.totalWei, decimalToWei("2.5"));
    assert.equal(result.roiPct, "125.00");
  });

  it("prices a mint with no known price at zero and says so", () => {
    const mint: TransferLeg = {
      token: TOKEN,
      qty: 1n,
      direction: "in",
      mint: true,
      mintCostWei: null,
      tx: "0xmint",
      ts: 1,
    };
    const result = computePnl(
      input({
        transfers: [mint],
        holdings: [{ token: TOKEN, qty: 1n }],
        floorWei: decimalToWei("0.2"),
      }),
    );
    // Mints count in the Mint / Bought tile since d5734dc, even when unpriced.
    assert.equal(result.boughtCount, 1n);
    assert.equal(result.unrealizedWei, decimalToWei("0.2"));
    assert.equal(result.roiPct, null);
    assert.match(result.notes.join(" "), /no mint price/);
  });

  it("keeps a transfer-in out of unrealized pnl", () => {
    const result = computePnl(
      input({
        transfers: [
          {
            token: TOKEN,
            qty: 1n,
            direction: "in",
            mint: false,
            mintCostWei: null,
            tx: "0xin",
            ts: 1,
          },
        ],
        holdings: [{ token: TOKEN, qty: 1n }],
        floorWei: decimalToWei("0.2"),
      }),
    );
    assert.equal(result.unrealizedWei, 0n);
    assert.equal(result.totalWei, 0n);
    assert.equal(result.heldValueWei, decimalToWei("0.2"));
    assert.match(result.notes.join(" "), /no known ETH cost/);
  });

  it("counts each item's payment in a shared order separately", () => {
    const result = computePnl(
      input({
        sales: [
          buy(TOKEN, "1", { orderHash: "0xorder", tx: "0xbundle" }),
          buy(TOKEN_B, "1", { orderHash: "0xorder", tx: "0xbundle" }),
        ],
        holdings: [
          { token: TOKEN, qty: 1n },
          { token: TOKEN_B, qty: 1n },
        ],
        floorWei: decimalToWei("0.4"),
      }),
    );
    assert.equal(result.boughtCount, 2n);
    assert.equal(result.spentWei, decimalToWei("2"));
    assert.match(result.notes.join(" "), /counted on its own/i);
  });

  it("keeps same-priced buys in separate transactions as separate payments", () => {
    const result = computePnl(
      input({
        sales: [
          buy(TOKEN, "0.0009", { orderHash: "0xorder", tx: "0xtx1" }),
          buy(TOKEN_B, "0.0009", { orderHash: "0xorder", tx: "0xtx2" }),
        ],
        holdings: [
          { token: TOKEN, qty: 1n },
          { token: TOKEN_B, qty: 1n },
        ],
        floorWei: decimalToWei("0.0034"),
      }),
    );
    assert.equal(result.boughtCount, 2n);
    assert.equal(result.spentWei, decimalToWei("0.0018"));
    assert.doesNotMatch(result.notes.join(" "), /bundle/i);
  });
});

describe("normalize", () => {
  it("treats WETH as ETH and ignores an unpriced token", () => {
    const { sales } = normalizeActivity(
      [
        {
          event_type: "sale",
          event_timestamp: 10,
          transaction: "0x1",
          chain: "ethereum",
          buyer: WALLET,
          seller: "0x3333333333333333333333333333333333333333",
          quantity: 1,
          payment: {
            quantity: "110000000000000000",
            token_address: "0x0bd7d308f8e1639fab988df18a8011f41eacad73",
            decimals: 18,
            symbol: "WETH",
          },
          nft: { identifier: "7", contract: "0x1111111111111111111111111111111111111111", collection: "example-collection" },
        },
        {
          event_type: "sale",
          event_timestamp: 11,
          transaction: "0x2",
          chain: "ethereum",
          buyer: WALLET,
          seller: "0x3333333333333333333333333333333333333333",
          quantity: 1,
          payment: {
            quantity: "25000000",
            token_address: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48",
            decimals: 6,
            symbol: "USDC",
          },
          nft: { identifier: "8", contract: "0x1111111111111111111111111111111111111111", collection: "example-collection" },
        },
      ],
      WALLET,
      [
        {
          address: "0x0bd7d308f8e1639fab988df18a8011f41eacad73",
          symbol: "WETH",
          decimals: 18,
          ethPerTokenWei: decimalToWei("1"),
        },
      ],
      "example-collection",
    );
    assert.equal(sales[0]?.paymentWei, decimalToWei("0.11"));
    assert.equal(sales[0]?.weth, true);
    assert.equal(sales[1]?.paymentWei, null);
  });

  it("ignores sales and transfers between the listed wallets", () => {
    const other = "0x3333333333333333333333333333333333333333";
    const outside = "0x4444444444444444444444444444444444444444";
    const nft = { identifier: "7", contract: "0x1111111111111111111111111111111111111111", collection: "example-collection" };
    const { sales, transfers, internalMoves } = normalizeActivity(
      [
        {
          event_type: "sale",
          event_timestamp: 1,
          transaction: "0xinternal",
          chain: "ethereum",
          buyer: WALLET,
          seller: other,
          quantity: 1,
          payment: { quantity: "100000000000000000", decimals: 18, symbol: "ETH", token_address: "0x0000000000000000000000000000000000000000" },
          nft,
        },
        {
          event_type: "transfer",
          event_timestamp: 1,
          transaction: "0xinternal",
          chain: "ethereum",
          transfer_type: "transfer",
          from_address: other,
          to_address: WALLET,
          quantity: 1,
          nft,
        },
        {
          event_type: "sale",
          event_timestamp: 2,
          transaction: "0xexternal",
          chain: "ethereum",
          buyer: WALLET,
          seller: outside,
          quantity: 1,
          payment: { quantity: "200000000000000000", decimals: 18, symbol: "ETH", token_address: "0x0000000000000000000000000000000000000000" },
          nft: { ...nft, identifier: "8" },
        },
      ],
      [WALLET, other],
      [],
      "example-collection",
    );
    assert.equal(internalMoves, 2);
    assert.equal(sales.length, 1);
    assert.equal(sales[0]?.side, "buy");
    assert.equal(sales[0]?.paymentWei, decimalToWei("0.2"));
    assert.equal(transfers.length, 0);
  });
});

describe("listing floor fallback", () => {
  it("sums native consideration into the buyer price", () => {
    const wei = listingAskWei(
      {
        listings: [
          {
            protocol_data: {
              parameters: {
                consideration: [
                  { itemType: 0, token: "0x0000000000000000000000000000000000000000", startAmount: "120239000000000000" },
                  { itemType: 0, token: "0x0000000000000000000000000000000000000000", startAmount: "1351000000000000" },
                  { itemType: 0, token: "0x0000000000000000000000000000000000000000", startAmount: "13510000000000000" },
                ],
              },
            },
          },
        ],
      },
      new Map([["0x0000000000000000000000000000000000000000", 18]]),
    );
    assert.equal(wei, decimalToWei("0.1351"));
  });
});
