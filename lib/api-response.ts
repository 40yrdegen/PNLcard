import { HttpError } from "./http-error";
import { OpenSeaError } from "./opensea";

export const SHARED_CACHE = "public, s-maxage=120, stale-while-revalidate=300";
/** Collection, mover and bag lookups. Floors tolerate a few minutes of delay. */
export const TOOL_CACHE = "public, s-maxage=180, stale-while-revalidate=300";

export function jsonError(message: string, status: number, retryAfterSeconds?: number | null) {
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (retryAfterSeconds != null) headers["retry-after"] = String(Math.max(1, Math.ceil(retryAfterSeconds)));
  return Response.json({ error: message }, { status, headers });
}

/** The site's own per IP limiter. */
export function siteRateLimited(retryAfterSeconds: number) {
  return jsonError("Too many lookups from your connection.", 429, retryAfterSeconds);
}

export function errorResponse(error: unknown, label: string) {
  if (error instanceof OpenSeaError && error.reason === "rate") {
    return jsonError(error.message, 503, error.retryAfterSeconds ?? 60);
  }
  if (error instanceof HttpError) {
    return jsonError(error.message, error.status);
  }
  console.error(`${label} failed`, error instanceof Error ? error.name : "error");
  return jsonError("Could not build this card. Try again in a moment.", 502);
}
