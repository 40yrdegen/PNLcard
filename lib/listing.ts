import { toWei18 } from "./money";

const ZERO = "0x0000000000000000000000000000000000000000";

export function listingAskWei(
  data: unknown,
  ethTokens: Map<string, number>,
): bigint | null {
  if (!data || typeof data !== "object") return null;
  const listings = (data as { listings?: unknown }).listings;
  if (!Array.isArray(listings)) return null;

  for (const listing of listings) {
    if (!listing || typeof listing !== "object") continue;
    const parameters = (
      listing as {
        protocol_data?: { parameters?: { consideration?: unknown } };
      }
    ).protocol_data?.parameters;
    const consideration = parameters?.consideration;
    if (!Array.isArray(consideration)) continue;

    let total = 0n;
    let priced = false;
    for (const item of consideration) {
      if (!item || typeof item !== "object") continue;
      const row = item as {
        itemType?: number | string;
        token?: string;
        startAmount?: string | number;
        endAmount?: string | number;
      };
      const amount = row.startAmount ?? row.endAmount;
      if (amount == null || !/^\d+$/.test(String(amount))) continue;
      const token = String(row.token ?? "").toLowerCase();
      const itemType = Number(row.itemType);
      const native = itemType === 0 || token === ZERO;
      const decimals = native ? 18 : ethTokens.get(token);
      if (decimals == null) continue;
      total += toWei18(BigInt(amount), decimals);
      priced = true;
    }
    if (priced && total > 0n) return total;
  }
  return null;
}
