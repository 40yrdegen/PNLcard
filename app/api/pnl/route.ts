import { connection } from "next/server";
import { HttpError } from "@/lib/http-error";
import { loadPnl } from "@/lib/load-pnl";
import { parseAddress, parseCollectionSlug } from "@/lib/parse";

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const addressInput = url.searchParams.get("address") ?? "";
  const collectionInput = url.searchParams.get("collection") ?? "";

  if (addressInput.trim().toLowerCase().endsWith(".eth")) {
    return jsonError("Enter the 0x address. Name resolution isn't available.", 400);
  }
  const address = parseAddress(addressInput);
  if (!address) {
    return jsonError("Enter a valid EVM address (0x and 40 hex characters).", 400);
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
    const card = await loadPnl({ address, slug, apiKey });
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
