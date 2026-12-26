import { connection } from "next/server";
import { TOOL_CACHE, errorResponse, jsonError, siteRateLimited } from "@/lib/api-response";
import { loadBag } from "@/lib/load-bag";
import { getOpenSeaKey, MISSING_KEY_MESSAGE } from "@/lib/opensea";
import { MAX_WALLETS, parseAddressList } from "@/lib/parse";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export async function GET(request: Request) {
  await connection();
  const retryAfter = rateLimit(clientIp(request));
  if (retryAfter != null) {
    return siteRateLimited(retryAfter);
  }
  const parsed = parseAddressList(new URL(request.url).searchParams.getAll("address").join(","));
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
  const apiKey = getOpenSeaKey();
  if (!apiKey) {
    return jsonError(MISSING_KEY_MESSAGE, 500);
  }
  try {
    const card = await loadBag(parsed.addresses, apiKey);
    return Response.json(card, { headers: { "Cache-Control": TOOL_CACHE } });
  } catch (error) {
    return errorResponse(error, "bag route");
  }
}
