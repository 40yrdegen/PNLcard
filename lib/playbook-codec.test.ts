import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  decodePlaybook,
  displayDay,
  encodePlaybook,
  gradePath,
  parseTarget,
  playbookFromHash,
  targetWei,
  validatePlaybook,
  type Playbook,
} from "./playbook-codec";
import { decimalToWei } from "./money";

const PLAN: Playbook = {
  v: 1,
  name: "Vaultlings",
  slug: "vaultlings",
  price: "0.01",
  supply: 3333,
  limit: 3,
  count: 3,
  flip: 2,
  hold: 1,
  target: "2x",
  note: "Flip 2 at 2x, hold 1",
  made: "2026-12-27",
};

describe("playbook codec", () => {
  it("round trips a plan through the link", () => {
    const encoded = encodePlaybook(PLAN);
    assert.match(encoded, /^[A-Za-z0-9_-]+$/);
    assert.ok(encoded.length < 500);
    const decoded = decodePlaybook(encoded);
    assert.deepEqual(decoded, { ok: true, plan: PLAN });
  });

  it("round trips unicode names and notes", () => {
    const plan: Playbook = { ...PLAN, name: "Ohmies 鳥 ✨", note: "Señor flip, hold the 🐸", slug: undefined };
    delete plan.slug;
    const decoded = decodePlaybook(encodePlaybook(plan));
    assert.equal(decoded.ok, true);
    if (decoded.ok) {
      assert.equal(decoded.plan.name, "Ohmies 鳥 ✨");
      assert.equal(decoded.plan.note, "Señor flip, hold the 🐸");
    }
  });

  it("reads the plan from a #p= hash", () => {
    const path = gradePath(PLAN);
    assert.ok(path.startsWith("/playbook/grade#p="));
    const decoded = playbookFromHash(path.slice(path.indexOf("#")));
    assert.equal(decoded.ok, true);
  });

  it("handles a missing or damaged hash", () => {
    assert.deepEqual(playbookFromHash(""), { ok: false, reason: "missing" });
    assert.deepEqual(playbookFromHash("#p="), { ok: false, reason: "missing" });
    assert.deepEqual(playbookFromHash("#other=1"), { ok: false, reason: "missing" });
    assert.deepEqual(decodePlaybook("not base64!"), { ok: false, reason: "damaged" });
    assert.deepEqual(decodePlaybook("abc"), { ok: false, reason: "damaged" });
    const truncated = encodePlaybook(PLAN).slice(0, 20);
    assert.equal(decodePlaybook(truncated).ok, false);
  });

  it("rejects an unknown version and invalid fields inside a valid encoding", () => {
    const wrap = (value: unknown) =>
      Buffer.from(JSON.stringify(value)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    assert.deepEqual(decodePlaybook(wrap({ ...PLAN, v: 2 })), { ok: false, reason: "version" });
    assert.deepEqual(decodePlaybook(wrap({ ...PLAN, count: -1 })), { ok: false, reason: "damaged" });
    assert.deepEqual(decodePlaybook(wrap([1, 2])), { ok: false, reason: "version" });
  });

  it("validates form input", () => {
    const good = validatePlaybook({
      name: "  Blox   Brokers ",
      slug: "https://opensea.io/collection/blox-brokers",
      price: "0.010",
      supply: "3,333",
      limit: "",
      count: "3",
      flip: "2",
      hold: "1",
      target: "2X",
      note: "",
      made: "2026-12-27",
    });
    assert.equal(good.ok, true);
    if (good.ok) {
      assert.equal(good.plan.name, "Blox Brokers");
      assert.equal(good.plan.slug, "blox-brokers");
      assert.equal(good.plan.price, "0.01");
      assert.equal(good.plan.supply, 3333);
      assert.equal(good.plan.limit, undefined);
      assert.equal(good.plan.target, "2x");
    }

    const bad = validatePlaybook({ name: "", price: "abc", count: "0", flip: "2", hold: "2", target: "moon", made: "2026-12-27" });
    assert.equal(bad.ok, false);
    if (!bad.ok) {
      const fields = bad.issues.map((issue) => issue.field);
      assert.ok(fields.includes("name"));
      assert.ok(fields.includes("price"));
      assert.ok(fields.includes("count"));
      assert.ok(fields.includes("target"));
    }

    const tooMany = validatePlaybook({ ...PLAN, flip: 3, hold: 1 });
    assert.equal(tooMany.ok, false);

    const freeMultiple = validatePlaybook({ ...PLAN, price: "0", target: "2x" });
    assert.equal(freeMultiple.ok, false);

    const longNote = validatePlaybook({ ...PLAN, note: "x".repeat(91) });
    assert.equal(longNote.ok, false);
  });

  it("works out the target per piece", () => {
    assert.deepEqual(parseTarget("0.05 ETH"), { kind: "eth", value: "0.05" });
    assert.deepEqual(parseTarget("1.5x"), { kind: "multiple", value: "1.5" });
    assert.equal(parseTarget("0"), null);
    assert.equal(targetWei({ price: "0.01", target: "2x" }), decimalToWei("0.02"));
    assert.equal(targetWei({ price: "0.01", target: "1.5x" }), decimalToWei("0.015"));
    assert.equal(targetWei({ price: "0", target: "0.03" }), decimalToWei("0.03"));
  });

  it("formats the plan date", () => {
    assert.equal(displayDay("2026-12-27"), "27 Dec 2026");
  });
});
