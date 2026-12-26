import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { amountFromDecimal, type Amount } from "./amount";
import { ethToUsd, floorInEth, groupByCollection, rankBag, readBagNft, shownCount, type BagGroup } from "./bag";
import { bagCaption, hasDash } from "./captions";

const ETH = 10n ** 18n;
const eth = (value: string) => amountFromDecimal(value, "ETH")!;

function group(slug: string, count: number): BagGroup {
  return { slug, count, sampleImage: null };
}

describe("readBagNft", () => {
  it("reads slug, image and quantity", () => {
    assert.deepEqual(
      readBagNft({ collection: "Vaultlings", display_image_url: "https://i.seadn.io/a.png", quantity: "2" }),
      { slug: "vaultlings", imageUrl: "https://i.seadn.io/a.png", qty: 2 },
    );
  });

  it("defaults quantity to 1 and drops rows with no collection or disabled", () => {
    assert.equal(readBagNft({ collection: "ohmies" })?.qty, 1);
    assert.equal(readBagNft({ identifier: "1" }), null);
    assert.equal(readBagNft({ collection: "x", is_disabled: true }), null);
    assert.equal(readBagNft({ collection: "x", image_url: "javascript:alert(1)" })?.imageUrl, null);
  });
});

describe("groupByCollection", () => {
  it("merges the same collection across wallets, most held first", () => {
    const groups = groupByCollection([
      { slug: "sknots", imageUrl: null, qty: 1 },
      { slug: "vaultlings", imageUrl: "https://a/1.png", qty: 1 },
      { slug: "vaultlings", imageUrl: "https://a/2.png", qty: 2 },
      { slug: "ohmies", imageUrl: null, qty: 1 },
    ]);
    assert.deepEqual(groups, [
      { slug: "vaultlings", count: 3, sampleImage: "https://a/1.png" },
      { slug: "ohmies", count: 1, sampleImage: null },
      { slug: "sknots", count: 1, sampleImage: null },
    ]);
  });
});

describe("floorInEth", () => {
  it("passes ETH through", () => {
    assert.equal(floorInEth(eth("0.05"), null), eth("0.05").units);
  });

  it("converts a dollar stablecoin at the ETH price", () => {
    // 3000 USDG at 1500 USD per ETH is 2 ETH.
    assert.equal(floorInEth(amountFromDecimal("3000", "USDG")!, 1500), 2n * ETH);
  });

  it("never treats a stablecoin as ETH without a price, or converts an unknown token", () => {
    assert.equal(floorInEth(amountFromDecimal("30", "USDG")!, null), null);
    assert.equal(floorInEth(amountFromDecimal("30", "HOOD")!, 1500), null);
  });
});

describe("rankBag", () => {
  const floors = new Map<string, Amount | null>([
    ["vaultlings", eth("0.09")],
    ["ohmies", eth("0.5")],
    ["sknots", eth("0.01")],
    ["blox-brokers", amountFromDecimal("150", "USDG")!],
    ["spam", null],
  ]);
  const groups = [group("vaultlings", 3), group("ohmies", 1), group("sknots", 10), group("blox-brokers", 2), group("spam", 40)];

  it("ranks by floor value and totals every priced holding", () => {
    const bag = rankBag(groups, floors, 1500);
    // vaultlings 0.27, ohmies 0.5, sknots 0.1, blox brokers 300 USDG = 0.2 ETH.
    assert.deepEqual(
      bag.priced.map((holding) => holding.slug),
      ["ohmies", "vaultlings", "blox-brokers", "sknots"],
    );
    assert.equal(bag.totalEth, eth("1.07").units);
    assert.equal(bag.unpricedCollections, 1);
    assert.deepEqual(bag.separate, []);
    assert.equal(bag.shown.length, 4);
    assert.equal(bag.shown[0].valueEth, eth("0.5").units);
  });

  it("lists stablecoin floors apart when there is no ETH price", () => {
    const bag = rankBag(groups, floors, null);
    assert.equal(bag.totalEth, eth("0.87").units);
    assert.deepEqual(bag.separate, [{ symbol: "USDG", units: 300n * ETH }]);
    assert.equal(bag.priced.length, 3);
  });

  it("handles an empty bag", () => {
    const bag = rankBag([], new Map(), 1500);
    assert.equal(bag.totalEth, 0n);
    assert.equal(bag.shown.length, 0);
  });
});

describe("shownCount", () => {
  it("fills a 2 x 3 grid at 6 or more, else up to 2 x 2", () => {
    assert.equal(shownCount(9), 6);
    assert.equal(shownCount(6), 6);
    assert.equal(shownCount(5), 4);
    assert.equal(shownCount(4), 4);
    assert.equal(shownCount(2), 2);
    assert.equal(shownCount(0), 0);
  });
});

describe("ethToUsd", () => {
  it("multiplies by the price and gives null without one", () => {
    assert.equal(ethToUsd(2n * ETH, 1577.07), 3154.14);
    assert.equal(ethToUsd(ETH, null), null);
  });
});

describe("bag caption", () => {
  it("has no dashes", () => {
    const text = bagCaption({ total: "1.07 ETH", collections: 4, topBag: "Ohmies" });
    assert.equal(text, "My Robinhood bag: 1.07 ETH at floor across 4 collections. Top bag: Ohmies. Made with the 40yrdegen PnL card.");
    assert.equal(hasDash(text), false);
  });
});
