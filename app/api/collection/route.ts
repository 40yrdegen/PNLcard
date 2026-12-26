import { connection } from "next/server";
import { TOOL_CACHE, errorResponse, jsonError, siteRateLimited } from "@/lib/api-response";
import { getOpenSeaKey, MISSING_KEY_MESSAGE } from "@/lib/opensea";
import { cachedCollection } from "@/lib/opensea-cached";
import { parseCollectionSlug } from "@/lib/parse";
import { clientIp, rateLimit } from "@/lib/rate-limit";

// Mirrored by the auto-fill client in components/playbook-maker.tsx.
type CollectionSummary = {
  name: string;
  slug: string;
  imageUrl: string | null;
  supply: number | null;
};

// Playbook auto-fill. One OpenSea call, and only when the user taps auto-fill.
export async function GET(request: Request) {
  await connection();
  const retryAfter = rateLimit(clientIp(request));
  if (retryAfter != null) {
    return siteRateLimited(retryAfter);
  }
  const slug = parseCollectionSlug(new URL(request.url).searchParams.get("slug") ?? "");
  if (!slug) {
    return jsonError("Enter an OpenSea collection URL or a collection slug.", 400);
  }
  const apiKey = getOpenSeaKey();
  if (!apiKey) {
    return jsonError(MISSING_KEY_MESSAGE, 500);
  }
  try {
    const collection = await cachedCollection(slug, apiKey);
    const summary: CollectionSummary = {
      name: collection.name,
      slug,
      imageUrl: collection.imageUrl,
      supply: collection.supply,
    };
    return Response.json(summary, { headers: { "Cache-Control": TOOL_CACHE } });
  } catch (error) {
    return errorResponse(error, "collection route");
  }
}
