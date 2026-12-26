import type { PnlCard } from "./types";

export type PnlLookup =
  | { ok: true; card: PnlCard }
  | { ok: false; message: string; retryAfter: number | null; rateLimited: boolean };

/** Browser side call to /api/pnl, with plain messages for rate limits. */
export async function fetchPnlCard(
  addresses: string[],
  collection: string,
  signal?: AbortSignal,
): Promise<PnlLookup> {
  const params = new URLSearchParams({ collection: collection.trim() });
  for (const wallet of addresses) params.append("address", wallet);
  const response = await fetch(`/api/pnl?${params.toString()}`, { signal });
  const body = (await response.json().catch(() => null)) as { error?: string } | PnlCard | null;
  if (!response.ok) {
    const base = body && "error" in body && body.error ? body.error : "Could not build this card.";
    const rateLimited = response.status === 429 || response.status === 503;
    const retryAfter = rateLimited ? parseRetryAfterHeader(response.headers.get("retry-after")) : null;
    return { ok: false, message: withWait(base, retryAfter), retryAfter, rateLimited };
  }
  if (!body || !("wallet" in body)) {
    return { ok: false, message: "OpenSea returned an unexpected response.", retryAfter: null, rateLimited: false };
  }
  return { ok: true, card: body };
}

export function parseRetryAfterHeader(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const date = Date.parse(value);
  if (Number.isNaN(date)) return null;
  return Math.max(0, Math.ceil((date - Date.now()) / 1000));
}

export function waitText(seconds: number): string {
  if (seconds <= 1) return "a second";
  if (seconds < 90) return `${seconds} seconds`;
  return `${Math.ceil(seconds / 60)} minutes`;
}

function withWait(message: string, retryAfter: number | null): string {
  if (retryAfter == null) return message;
  return `${message} Try again in ${waitText(retryAfter)}.`;
}
