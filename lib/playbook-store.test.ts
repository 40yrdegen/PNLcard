import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import type { Playbook } from "./playbook-codec";
import { getSavedPlaybooks, parseSaved, removePlaybook, savePlaybook } from "./playbook-store";

const PLAN: Playbook = {
  v: 1,
  name: "Sknots",
  price: "0.005",
  count: 2,
  flip: 1,
  hold: 1,
  target: "0.02",
  made: "2026-12-27",
};

class MemoryStorage {
  data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

const globals = globalThis as { window?: unknown };

afterEach(() => {
  delete globals.window;
});

describe("playbook store", () => {
  it("saves, replaces and removes by id", () => {
    globals.window = { localStorage: new MemoryStorage(), addEventListener() {}, removeEventListener() {} };
    assert.equal(savePlaybook("a", PLAN, 1), true);
    assert.equal(savePlaybook("b", { ...PLAN, name: "Ohmies" }, 2), true);
    assert.equal(savePlaybook("a", { ...PLAN, count: 3 }, 3), true);
    const saved = getSavedPlaybooks();
    assert.deepEqual(saved.map((item) => item.id), ["a", "b"]);
    assert.equal(saved[0].plan.count, 3);
    assert.equal(removePlaybook("a"), true);
    assert.deepEqual(getSavedPlaybooks().map((item) => item.id), ["b"]);
  });

  it("does not throw when localStorage is blocked", () => {
    globals.window = {
      get localStorage(): Storage {
        throw new DOMException("blocked", "SecurityError");
      },
    };
    assert.deepEqual(getSavedPlaybooks(), []);
    assert.equal(savePlaybook("a", PLAN), false);
    assert.equal(removePlaybook("a"), false);
  });

  it("does not throw when the browser refuses to write", () => {
    const storage = new MemoryStorage();
    storage.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    globals.window = { localStorage: storage };
    assert.equal(savePlaybook("a", PLAN), false);
  });

  it("ignores junk in storage", () => {
    assert.deepEqual(parseSaved("{not json"), []);
    assert.deepEqual(parseSaved(JSON.stringify([{ id: "x", encoded: "!!!" }, null, 4])), []);
  });
});
