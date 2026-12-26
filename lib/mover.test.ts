import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { amountFromDecimal, formatAmount, normalizeSymbol } from "./amount";
import { cached, clearCache } from "./cache";
import { moverCaption, hasDash } from "./captions";
import {
  DAY_SECONDS,
  depthLine,
  formatMove,
  listingDepth,
  pastDouble,
  pctChange,
  readListingPrice,
  readSale,
  saleChange,
  type Sale,
} from "./mover";
import { parseFloorStats } from "./opensea";

const ETH = 10n ** 18n;
const eth = (value: string) => amountFromDecimal(value, "ETH")!;
const NOW = 1_800_000_000;

function sale(hoursAgo: number, price: string, symbol = "ETH"): Sale {
  return { ts: NOW - Math.round(hoursAgo * 3600), unit: amountFromDecimal(price, symbol)! };
}

describe("amount", () => {
  it("treats WETH as ETH and keeps stablecoins apart", () => {
    assert.equal(normalizeSymbol("weth"), "ETH");
    assert.equal(normalizeSymbol(null), "ETH");
    assert.equal(normalizeSymbol("usdg"), "USDG");
  });

  it("formats ETH to 4 places and stablecoins to 2 with commas", () => {
    assert.equal(formatAmount(eth("0.0884")), "0.0884 ETH");
    assert.equal(formatAmount(eth("0.05")), "0.05 ETH");
    assert.equal(formatAmount(eth("0.0004")), "0.0004 ETH");
    assert.equal(formatAmount(amountFromDecimal("1234.5", "USDG")!), "1,234.50 USDG");
  });
});

describe("parseFloorStats", () => {
  it("keeps a stablecoin floor in its own unit", () => {
    const stats = parseFloorStats({ total: { floor_price: 12.5, floor_price_symbol: "USDG" } });
    assert.deepEqual(stats.floor, { units: 125n * ETH / 10n, symbol: "USDG" });
  });

  it("reads the ETH floor and one day sales", () => {
    const stats = parseFloorStats({
      total: { floor_price: 0.0884, floor_price_symbol: "ETH" },
      intervals: [{ interval: "one_day", sales: 19 }, { interval: "seven_day", sales: 183 }],
    });
    assert.equal(stats.floor?.units, 884n * ETH / 10_000n);
    assert.equal(stats.floor?.symbol, "ETH");
    assert.equal(stats.oneDaySales, 19);
  });

  it("returns no floor for zero or missing", () => {
    assert.equal(parseFloorStats({ total: { floor_price: 0 } }).floor, null);
    assert.equal(parseFloorStats({}).floor, null);
  });
});

describe("readListingPrice", () => {
  it("reads price.current in the listing currency", () => {
    const price = readListingPrice({ price: { current: { currency: "ETH", decimals: 18, value: "50000000000000000" } } });
    assert.deepEqual(price, eth("0.05"));
  });

  it("scales 6 decimal stablecoins to 18 and divides by quantity", () => {
    const price = readListingPrice({
      price: { current: { currency: "USDG", decimals: 6, value: "30000000" } },
      protocol_data: { parameters: { offer: [{ startAmount: "3" }] } },
    });
    assert.deepEqual(price, { units: 10n * ETH, symbol: "USDG" });
  });

  it("rejects listings without a price", () => {
    assert.equal(readListingPrice({}), null);
    assert.equal(readListingPrice({ price: { current: { value: "abc" } } }), null);
  });
});

describe("readSale", () => {
  it("reads the unit price per item", () => {
    const result = readSale({
      event_timestamp: NOW,
      quantity: 2,
      payment: { quantity: "200000000000000000", decimals: 18, symbol: "WETH" },
    });
    assert.deepEqual(result, { ts: NOW, unit: eth("0.1") });
  });

  it("skips sales with no payment", () => {
    assert.equal(readSale({ event_timestamp: NOW }), null);
  });
});

describe("listingDepth", () => {
  const floor = eth("0.025");

  it("counts listings at or below 2x the floor", () => {
    const prices = ["0.025", "0.03", "0.04", "0.05", "0.051"].map(eth);
    const depth = listingDepth(prices, floor, false);
    assert.equal(depth.count, 4);
    assert.equal(depth.status, "reached");
    assert.equal(depthLine(depth), "4 sales to 0.05 ETH");
  });

  it("says so when listings run out before 2x", () => {
    const depth = listingDepth(["0.025", "0.03"].map(eth), floor, true);
    assert.equal(depth.status, "ran_out");
    assert.equal(depthLine(depth), "Listings run out before 0.05 ETH. Only 2 listed");
  });

  it("marks a capped scan with a plus", () => {
    const depth = listingDepth(["0.025", "0.03"].map(eth), floor, false);
    assert.equal(depthLine(depth), "2+ sales to 0.05 ETH");
  });

  it("ignores listings in another currency", () => {
    const prices = [eth("0.025"), amountFromDecimal("0.01", "USDG")!];
    assert.equal(listingDepth(prices, floor, true).count, 1);
    assert.equal(pastDouble([amountFromDecimal("99", "USDG")!], floor), false);
    assert.equal(pastDouble([eth("0.06")], floor), true);
  });

  it("uses singular for one sale", () => {
    assert.equal(depthLine(listingDepth([eth("0.025"), eth("0.2")], floor, false)), "1 sale to 0.05 ETH");
  });
});

describe("saleChange", () => {
  const floor = eth("0.12");

  it("compares the lowest early sale with the floor", () => {
    const sales = [sale(23, "0.11"), sale(22, "0.10"), sale(20, "0.13"), sale(10, "0.115"), sale(5, "0.12"), sale(1, "0.125")];
    const change = saleChange(sales, floor, NOW);
    assert.ok(change);
    // Oldest third is the 23h and 22h sales, lowest 0.10. (0.12 - 0.10) / 0.10 = +20%.
    assert.equal(change.pct, "20.00");
    assert.equal(change.baseline.units, eth("0.10").units);
    assert.equal(change.sales, 6);
  });

  it("returns null with too few sales", () => {
    assert.equal(saleChange([sale(3, "0.1"), sale(2, "0.1")], floor, NOW), null);
  });

  it("ignores sales outside the window and in other currencies", () => {
    const sales = [sale(30, "0.01"), sale(20, "0.15"), sale(10, "0.15"), sale(5, "5", "USDG"), sale(2, "0.15")];
    const change = saleChange(sales, floor, NOW);
    assert.ok(change);
    assert.equal(change.sales, 3);
    assert.equal(change.pct, "-20.00");
  });

  it("window is exactly 24h", () => {
    const edge = { ts: NOW - DAY_SECONDS, unit: eth("0.06") };
    const change = saleChange([edge, sale(5, "0.1"), sale(1, "0.1")], floor, NOW);
    assert.equal(change?.pct, "100.00");
  });
});

describe("pctChange and formatMove", () => {
  it("rounds and signs", () => {
    assert.equal(pctChange(3n, 4n), "33.33");
    assert.equal(pctChange(4n, 3n), "-25.00");
    assert.equal(pctChange(100n, 100n), "0.00");
    assert.equal(formatMove("33.33"), "+33.3%");
    assert.equal(formatMove("-25.00"), "-25.0%");
    assert.equal(formatMove("0.01"), "0.0%");
  });
});

describe("mover caption", () => {
  it("has no dashes and spells the collection as given", () => {
    const text = moverCaption({ name: "Vaultlings", floor: "0.0884 ETH", move: "-3.1%", depthLine: "4 sales to 0.1768 ETH" });
    assert.equal(
      text,
      "Vaultlings floor: 0.0884 ETH, -3.1% in 24h based on sales. 4 sales to 0.1768 ETH. Made with the 40yrdegen PnL card.",
    );
    assert.equal(hasDash(text), false);
  });
});

describe("cache", () => {
  it("shares one load across concurrent misses and expires", async () => {
    clearCache();
    let calls = 0;
    let clock = 1_000;
    const load = async () => {
      calls += 1;
      return calls;
    };
    const [a, b] = await Promise.all([cached("k", 100, load, () => clock), cached("k", 100, load, () => clock)]);
    assert.equal(a, 1);
    assert.equal(b, 1);
    assert.equal(await cached("k", 100, load, () => clock), 1);
    clock += 101;
    assert.equal(await cached("k", 100, load, () => clock), 2);
    assert.equal(calls, 2);
  });

  it("does not store failures", async () => {
    clearCache();
    await assert.rejects(cached("bad", 1000, async () => Promise.reject(new Error("no"))));
    assert.equal(await cached("bad", 1000, async () => "ok"), "ok");
  });
});
