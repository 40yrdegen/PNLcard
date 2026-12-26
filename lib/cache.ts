// Small in-memory TTL cache, per warm server instance.
// Only successful loads are stored. Concurrent misses for the same key share one
// in-flight promise, so ten visitors checking one collection cost one set of calls.

export const SLUG_TTL_MS = 3 * 60_000;

const MAX_ENTRIES = 2_000;

type Entry = { value: unknown; expires: number };

const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>, now = Date.now): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.expires > now()) return hit.value as T;
  if (hit) store.delete(key);

  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;

  const promise = load()
    .then((value) => {
      remember(key, value, ttlMs, now());
      return value;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, promise);
  return promise;
}

function remember(key: string, value: unknown, ttlMs: number, at: number) {
  if (store.size >= MAX_ENTRIES) {
    for (const [existing, entry] of store) {
      if (entry.expires <= at) store.delete(existing);
    }
    // Still full: drop the oldest insertions first.
    while (store.size >= MAX_ENTRIES) {
      const oldest = store.keys().next().value;
      if (oldest === undefined) break;
      store.delete(oldest);
    }
  }
  store.set(key, { value, expires: at + ttlMs });
}

/** Test helper. */
export function clearCache() {
  store.clear();
  inflight.clear();
}
