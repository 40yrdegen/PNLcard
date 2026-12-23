// Minimal in-memory sliding-window rate limiter, per client IP.
// Serverless caveat: state is per warm instance, so the cap is approximate
// under scale-out — still enough to stop one client hammering the OpenSea
// quota, with zero external dependencies.

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 20; // per IP per window

const hits = new Map<string, number[]>();

export function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

/** Returns seconds to wait when limited, or null when the request may proceed. */
export function rateLimit(ip: string): number | null {
  const now = Date.now();
  const windowStart = now - WINDOW_MS;
  const recent = (hits.get(ip) ?? []).filter((t) => t > windowStart);
  if (recent.length >= MAX_REQUESTS) {
    hits.set(ip, recent);
    return Math.ceil((recent[0] + WINDOW_MS - now) / 1000);
  }
  recent.push(now);
  hits.set(ip, recent);
  // Opportunistic cleanup so the map can't grow unbounded.
  if (hits.size > 10_000) {
    for (const [key, times] of hits) {
      if (times.every((t) => t <= windowStart)) hits.delete(key);
    }
  }
  return null;
}
