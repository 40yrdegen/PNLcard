import { connection } from "next/server";
import { HttpError } from "@/lib/http-error";
import { loadPnl } from "@/lib/load-pnl";
import { MAX_WALLETS, parseAddressList, parseCollectionSlug } from "@/lib/parse";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export async function GET(request: Request) {
  await connection();
  const retryAfter = rateLimit(clientIp(request));
  if (retryAfter != null) {
    return new Response(JSON.stringify({ error: "Too many requests. Slow down." }), {
      status: 429,
      headers: { "content-type": "application/json", "retry-after": String(retryAfter) },
    });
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

  const apiKey = process.env.OPENSEA_API_KEY?.trim();
  if (!apiKey) {
    return jsonError("OPENSEA_API_KEY is not set on the server.", 500);
  }

  try {
    const card = await loadPnl({ addresses: parsed.addresses, slug, apiKey });
    return Response.json(card, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof HttpError) {
      return jsonError(error.message, error.status);
    }
    console.error("pnl route failed", error instanceof Error ? error.name : "error");
    return jsonError("Could not build this card. Try again in a moment.", 502);
  }
}

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}
