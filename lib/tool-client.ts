import { parseRetryAfterHeader, waitText } from "./pnl-client";

export type ToolLookup<T> =
  | { ok: true; data: T }
  | { ok: false; message: string; retryAfter: number | null; rateLimited: boolean };

/** Browser side GET to one of the card routes, with plain wait messages for rate limits. */
export async function fetchTool<T>(
  url: string,
  isValid: (body: unknown) => body is T,
  signal?: AbortSignal,
): Promise<ToolLookup<T>> {
  const response = await fetch(url, { signal });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const base =
      body && typeof body === "object" && typeof (body as { error?: unknown }).error === "string"
        ? (body as { error: string }).error
        : "Could not build this card.";
    const rateLimited = response.status === 429 || response.status === 503;
    const retryAfter = rateLimited ? parseRetryAfterHeader(response.headers.get("retry-after")) : null;
    const message = retryAfter == null ? base : `${base} Try again in ${waitText(retryAfter)}.`;
    return { ok: false, message, retryAfter, rateLimited };
  }
  if (!isValid(body)) {
    return { ok: false, message: "OpenSea returned an unexpected response.", retryAfter: null, rateLimited: false };
  }
  return { ok: true, data: body };
}

export function busyState(retryAfter: number | null): { title: string; detail: string } {
  return {
    title: "Lookups are busy.",
    detail: retryAfter == null ? "Try again in a minute." : `Try again in ${waitText(retryAfter)}.`,
  };
}
