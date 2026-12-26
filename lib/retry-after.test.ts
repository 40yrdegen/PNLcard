import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseRetryAfterHeader, waitText } from "./pnl-client";
import { retryAfterMs } from "./retry-after";

const NOW = Date.UTC(2026, 11, 27, 0, 0, 0);

describe("retry-after", () => {
  it("reads Retry-After in seconds", () => {
    assert.equal(retryAfterMs(new Headers({ "retry-after": "3" }), NOW), 3000);
  });

  it("reads Retry-After as an HTTP date", () => {
    const date = new Date(NOW + 30_000).toUTCString();
    assert.equal(retryAfterMs(new Headers({ "retry-after": date }), NOW), 30_000);
  });

  it("falls back to X-RateLimit-Reset as seconds from now or an epoch", () => {
    assert.equal(retryAfterMs(new Headers({ "x-ratelimit-reset": "12" }), NOW), 12_000);
    assert.equal(retryAfterMs(new Headers({ "x-ratelimit-reset": String(NOW / 1000 + 40) }), NOW), 40_000);
    assert.equal(retryAfterMs(new Headers({ "x-ratelimit-reset": String(NOW + 5000) }), NOW), 5000);
  });

  it("returns null with no usable header", () => {
    assert.equal(retryAfterMs(new Headers(), NOW), null);
    assert.equal(retryAfterMs(new Headers({ "retry-after": "soon" }), NOW), null);
  });

  it("parses the site's retry-after header and words the wait", () => {
    assert.equal(parseRetryAfterHeader("42"), 42);
    assert.equal(parseRetryAfterHeader(null), null);
    assert.equal(waitText(42), "42 seconds");
    assert.equal(waitText(1), "a second");
    assert.equal(waitText(150), "3 minutes");
  });
});
