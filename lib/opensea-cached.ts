import { cached, SLUG_TTL_MS } from "./cache";
import { fetchCollection, fetchFloorStats, type CollectionInfo, type FloorStats } from "./opensea";

// Slug keyed OpenSea reads shared by the collection, mover and bag routes.
// One server key, so the key is not part of the cache key.

export function cachedCollection(slug: string, apiKey: string): Promise<CollectionInfo> {
  return cached(`collection:${slug}`, SLUG_TTL_MS, () => fetchCollection(slug, apiKey));
}

export function cachedFloorStats(slug: string, apiKey: string): Promise<FloorStats> {
  return cached(`stats:${slug}`, SLUG_TTL_MS, () => fetchFloorStats(slug, apiKey));
}
