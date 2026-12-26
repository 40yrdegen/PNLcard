import { connection } from "next/server";
import { SHARED_CACHE, errorResponse, jsonError, siteRateLimited } from "@/lib/api-response";
import { loadPnl } from "@/lib/load-pnl";
import { getOpenSeaKey, MISSING_KEY_MESSAGE } from "@/lib/opensea";
import { MAX_WALLETS, parseAddressList, parseCollectionSlug } from "@/lib/parse";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export async function GET(request: Request) {
  await connection();
  const retryAfter = rateLimit(clientIp(request));
  if (retryAfter != null) {
    return siteRateLimited(retryAfter);
  }
  const url = new URL(request.url);
  const addressInput = url.searchParams.getAll("address").join(",");
  const collectionInput = url.searchParams.get("collection") ?? "";
  const parsed = parseAddressList(addressInput);

  if (parsed.ens) {
    return jsonError("Enter 0x addresses. Name resolution isn't available.", 400);
  }
  if (parsed.invalid.length > 0) {
    return jsonError("Each wallet needs to be a 0x address with 40 hex characters.", 400);
  }
  if (parsed.addresses.length === 0) {
    return jsonError("Enter a wallet address.", 400);
  }
  if (parsed.addresses.length > MAX_WALLETS) {
    return jsonError("Enter up to 10 wallet addresses.", 400);
  }
  const slug = parseCollectionSlug(collectionInput);
  if (!slug) {
    return jsonError("Enter an OpenSea collection URL or a collection slug.", 400);
  }

  const apiKey = getOpenSeaKey();
  if (!apiKey) {
    return jsonError(MISSING_KEY_MESSAGE, 500);
  }

  try {
    const card = await loadPnl({ addresses: parsed.addresses, slug, apiKey });
    // Same wallets and collection give the same card for a couple of minutes,
    // so the CDN can answer repeat lookups without another round of OpenSea calls.
    return Response.json(card, {
      headers: { "Cache-Control": SHARED_CACHE },
    });
  } catch (error) {
    return errorResponse(error, "pnl route");
  }
}
