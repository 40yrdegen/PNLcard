import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { priceMintFromChainData, type ChainLog } from "./mint-cost";
import { computePnl } from "./pnl";
import type { TransferLeg } from "./types";

const WALLET = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";
const WETH = "0x0bd7d308f8e1639fab988df18a8011f41eacad73";
const USDC = "0x3333333333333333333333333333333333333333";
const NFT = "0x78e4b27c3a000000000000000000000000000000";
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

function topic(address: string): string {
  return `0x${address.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;
}

function nftMint(to: string, id: number): ChainLog {
  return {
    address: NFT,
    topics: [TRANSFER, topic("0x0"), topic(to), topic(`0x${id.toString(16)}`)],
    data: "0x",
  };
}

function erc20(token: string, from: string, amount: bigint): ChainLog {
  return {
    address: token,
    topics: [TRANSFER, topic(from), topic(OTHER)],
    data: `0x${amount.toString(16).padStart(64, "0")}`,
  };
}

describe("mint transaction cost", () => {
  it("splits native value across every token minted to the wallet", () => {
    const price = priceMintFromChainData({
      valueWei: 500_000_000_000_000n,
      logs: [nftMint(WALLET, 1), nftMint(WALLET, 2), nftMint(OTHER, 3)],
      wallets: [WALLET],
      weth: [WETH],
    });
    assert.equal(price.kind, "native");
    assert.equal(price.perTokenWei, 250_000_000_000_000n);
  });

  it("costs a free mint at zero", () => {
    const price = priceMintFromChainData({
      valueWei: 0n,
      logs: [nftMint(WALLET, 1)],
      wallets: [WALLET],
      weth: [WETH],
    });
    assert.deepEqual(price, { kind: "free", perTokenWei: 0n });
  });

  it("prices a WETH payment 1:1 and splits it", () => {
    const price = priceMintFromChainData({
      valueWei: 0n,
      logs: [nftMint(WALLET, 1), nftMint(WALLET, 2), erc20(WETH, WALLET, 200_000_000_000_000n)],
      wallets: [WALLET],
      weth: [WETH],
    });
    assert.equal(price.kind, "weth");
    assert.equal(price.perTokenWei, 100_000_000_000_000n);
  });

  it("leaves a non-WETH token payment unknown", () => {
    const price = priceMintFromChainData({
      valueWei: 0n,
      logs: [nftMint(WALLET, 1), erc20(USDC, WALLET, 10_000_000n)],
      wallets: [WALLET],
      weth: [WETH],
    });
    assert.deepEqual(price, { kind: "erc20-unknown", perTokenWei: null });
  });

  it("does not book an unknown mint payment as zero", () => {
    const mint: TransferLeg = {
      token: "ethereum:0xabc:1",
      qty: 1n,
      direction: "in",
      mint: true,
      mintCostWei: null,
      mintCostUnknown: true,
      tx: "0xmint",
      ts: 1,
    };
    const result = computePnl({
      sales: [],
      transfers: [mint],
      holdings: [{ token: mint.token, qty: 1n }],
      floorWei: 200_000_000_000_000_000n,
      floorSource: "stats",
      partial: false,
      holdingsNote: null,
      holdingsEstimated: false,
    });
    assert.equal(result.unrealizedWei, 0n);
    assert.equal(result.roiPct, null);
    assert.match(result.cardNote ?? "", /another token/);
    assert.match(result.notes.join(" "), /other than ETH or WETH/);
  });
});
