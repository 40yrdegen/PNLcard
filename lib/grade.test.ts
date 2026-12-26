import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gradePlaybook, type ResultInput } from "./grade";
import { decimalToWei } from "./money";

const eth = (value: string) => decimalToWei(value);

// Mint 3 at 0.01, flip 2, hold 1, target 2x (0.02 per piece).
const PLAN = { price: "0.01", target: "2x", flip: 2, hold: 1 };

function result(overrides: Partial<ResultInput>): ResultInput {
  return { sold: 0, avgSellWei: null, held: 0, floorWei: null, ...overrides };
}

describe("grade stamps", () => {
  it("NAILED IT when in profit and sold at or above target", () => {
    const grade = gradePlaybook(PLAN, result({ sold: 2, avgSellWei: eth("0.02"), held: 1, floorWei: eth("0.005") }));
    assert.equal(grade.stamp, "NAILED IT");
    assert.equal(grade.reason, "nailed_sold");
    assert.equal(grade.totalWei, eth("0.04") + eth("0.005") - eth("0.03"));
  });

  it("NAILED IT when holding what the plan said with the floor at or above target", () => {
    const grade = gradePlaybook(PLAN, result({ sold: 0, held: 3, floorWei: eth("0.025") }));
    assert.equal(grade.stamp, "NAILED IT");
    assert.equal(grade.reason, "nailed_held");
  });

  it("PAPER HANDED when in profit but sold below target", () => {
    const grade = gradePlaybook(PLAN, result({ sold: 2, avgSellWei: eth("0.015"), held: 1, floorWei: eth("0.03") }));
    assert.equal(grade.stamp, "PAPER HANDED");
    assert.equal(grade.reason, "sold_below");
  });

  it("PAPER HANDED when in profit but sold pieces the plan said to hold", () => {
    const grade = gradePlaybook(PLAN, result({ sold: 3, avgSellWei: eth("0.05") }));
    assert.equal(grade.stamp, "PAPER HANDED");
    assert.equal(grade.reason, "sold_holds");
  });

  it("PAPER HANDED when in profit but the exit has not reached target", () => {
    const grade = gradePlaybook(PLAN, result({ held: 3, floorWei: eth("0.015") }));
    assert.equal(grade.stamp, "PAPER HANDED");
    assert.equal(grade.reason, "not_yet");
  });

  it("PAPER HANDED for an exactly flat result", () => {
    const grade = gradePlaybook(PLAN, result({ sold: 1, avgSellWei: eth("0.01"), held: 2, floorWei: eth("0.01") }));
    assert.equal(grade.totalWei, 0n);
    assert.equal(grade.stamp, "PAPER HANDED");
    assert.equal(grade.reason, "flat");
  });

  it("REKT when realised plus held at floor is below zero", () => {
    const grade = gradePlaybook(PLAN, result({ sold: 2, avgSellWei: eth("0.02"), held: 1, floorWei: eth("0") }));
    assert.equal(grade.totalWei, eth("0.04") - eth("0.03"));
    assert.equal(grade.stamp, "NAILED IT");
    const rekt = gradePlaybook(PLAN, result({ sold: 2, avgSellWei: eth("0.005"), held: 1, floorWei: eth("0.002") }));
    assert.equal(rekt.stamp, "REKT");
    assert.equal(rekt.reason, "rekt");
    assert.ok(rekt.totalWei != null && rekt.totalWei < 0n);
  });

  it("REKT wins over a target hit when the total is negative", () => {
    const grade = gradePlaybook(
      { price: "0.1", target: "0.05", flip: 1, hold: 0 },
      result({ sold: 1, avgSellWei: eth("0.06") }),
    );
    assert.equal(grade.stamp, "REKT");
  });

  it("partial with no stamp when held pieces have no floor", () => {
    const grade = gradePlaybook(PLAN, result({ sold: 2, avgSellWei: eth("0.03"), held: 1, floorWei: null }));
    assert.equal(grade.stamp, null);
    assert.equal(grade.partial, true);
    assert.equal(grade.reason, "partial_floor");
    assert.equal(grade.totalWei, null);
  });

  it("a missing floor does not matter once nothing is held", () => {
    const grade = gradePlaybook(PLAN, result({ sold: 2, avgSellWei: eth("0.03"), held: 0, floorWei: null }));
    assert.equal(grade.partial, false);
    assert.equal(grade.stamp, "NAILED IT");
  });

  it("partial when sold pieces have no sell price", () => {
    const grade = gradePlaybook(PLAN, result({ sold: 1, avgSellWei: null, held: 0 }));
    assert.equal(grade.stamp, null);
    assert.equal(grade.reason, "partial_price");
  });

  it("no stamp when nothing was entered", () => {
    const grade = gradePlaybook(PLAN, result({}));
    assert.equal(grade.stamp, null);
    assert.equal(grade.reason, "empty");
  });

  it("grades a free mint against an ETH target", () => {
    const plan = { price: "0", target: "0.02", flip: 1, hold: 1 };
    assert.equal(gradePlaybook(plan, result({ sold: 1, avgSellWei: eth("0.02"), held: 1, floorWei: eth("0.01") })).stamp, "NAILED IT");
    assert.equal(gradePlaybook(plan, result({ sold: 1, avgSellWei: eth("0.01"), held: 1, floorWei: eth("0.01") })).stamp, "PAPER HANDED");
    assert.equal(gradePlaybook(plan, result({ held: 2, floorWei: 0n })).reason, "flat");
  });

  it("uses no dashes in verdict lines", () => {
    const cases: ResultInput[] = [
      result({ sold: 2, avgSellWei: eth("0.02"), held: 1, floorWei: eth("0.005") }),
      result({ held: 3, floorWei: eth("0.025") }),
      result({ sold: 2, avgSellWei: eth("0.015"), held: 1, floorWei: eth("0.03") }),
      result({ sold: 3, avgSellWei: eth("0.05") }),
      result({ held: 3, floorWei: eth("0.015") }),
      result({ sold: 1, avgSellWei: eth("0.01"), held: 2, floorWei: eth("0.01") }),
      result({ sold: 2, avgSellWei: eth("0.005"), held: 1, floorWei: eth("0.002") }),
      result({ sold: 2, avgSellWei: eth("0.03"), held: 1 }),
    ];
    for (const input of cases) {
      assert.doesNotMatch(gradePlaybook(PLAN, input).verdict, /[–—]/);
    }
  });
});
