import { connection } from "next/server";
import { TOOL_CACHE, errorResponse, jsonError, siteRateLimited } from "@/lib/api-response";
import { loadMover } from "@/lib/load-mover";
import { getOpenSeaKey, MISSING_KEY_MESSAGE } from "@/lib/opensea";
import { parseCollectionSlug } from "@/lib/parse";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export async function GET(request: Request) {
  await connection();
  const retryAfter = rateLimit(clientIp(request));
  if (retryAfter != null) {
    return siteRateLimited(retryAfter);
  }
  const slug = parseCollectionSlug(new URL(request.url).searchParams.get("collection") ?? "");
  if (!slug) {
    return jsonError("Enter an OpenSea collection URL or a collection slug.", 400);
  }
  const apiKey = getOpenSeaKey();
  if (!apiKey) {
    return jsonError(MISSING_KEY_MESSAGE, 500);
  }
  try {
    const card = await loadMover(slug, apiKey);
    return Response.json(card, { headers: { "Cache-Control": TOOL_CACHE } });
  } catch (error) {
    return errorResponse(error, "mover route");
  }
}
