import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { captionEth, hasDash, playbookCaption, pnlCaption, receiptCaption, xIntentUrl } from "./captions";
import { decimalToWei } from "./money";

describe("captions", () => {
  it("writes the PnL caption from the card total", () => {
    assert.equal(
      pnlCaption("Vaultlings", decimalToWei("0.42").toString()),
      "My Vaultlings PnL: +0.42 ETH. Made with the 40yrdegen PnL card.",
    );
    assert.equal(
      pnlCaption("Blox Brokers", (-decimalToWei("1.23456")).toString()),
      "My Blox Brokers PnL: -1.2346 ETH. Made with the 40yrdegen PnL card.",
    );
    assert.equal(pnlCaption("Ohmies", null), "My Ohmies PnL card. Made with the 40yrdegen PnL card.");
  });

  it("formats caption amounts", () => {
    assert.equal(captionEth(0n), "0.00");
    assert.equal(captionEth(decimalToWei("2")), "+2.00");
    assert.equal(captionEth(decimalToWei("0.0105")), "+0.0105");
  });

  it("never uses an em or en dash", () => {
    const captions = [
      pnlCaption("Sknots", "-5"),
      playbookCaption({ name: "Ohmies", count: 3, flip: 2, hold: 1, targetLabel: "2x" }),
      receiptCaption("Vaultlings", "NAILED IT"),
      receiptCaption("Vaultlings", null),
    ];
    for (const caption of captions) assert.equal(hasDash(caption), false, caption);
    assert.equal(hasDash("a — b"), true);
  });

  it("builds the X intent link", () => {
    const url = new URL(xIntentUrl("Hello there", "https://example.com/?a=1&b=2"));
    assert.equal(url.origin + url.pathname, "https://x.com/intent/post");
    assert.equal(url.searchParams.get("text"), "Hello there");
    assert.equal(url.searchParams.get("url"), "https://example.com/?a=1&b=2");
  });
});
