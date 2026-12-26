import { BRAND } from "./brand";
import { formatEth } from "./money";

// X captions. No em or en dashes anywhere in here: use commas, full stops or colons.

const INTENT = "https://x.com/intent/post";

export function xIntentUrl(text: string, url?: string): string {
  const params = new URLSearchParams({ text });
  if (url) params.set("url", url);
  return `${INTENT}?${params.toString()}`;
}

/** "+0.42", "-1.05", "0.00". Card style rounding to 4 places, trailing zeros trimmed to 2. */
export function captionEth(wei: bigint): string {
  const negative = wei < 0n;
  const absolute = negative ? -wei : wei;
  const text = trimZeros(formatEth(absolute, 4));
  if (wei === 0n || /^0\.0+$/.test(text)) return text;
  return `${negative ? "-" : "+"}${text}`;
}

export function trimZeros(value: string, minDecimals = 2): string {
  const [whole, fraction = ""] = value.split(".");
  let end = fraction.length;
  while (end > minDecimals && fraction[end - 1] === "0") end -= 1;
  const kept = fraction.slice(0, end);
  return kept ? `${whole}.${kept}` : whole;
}

export function pnlCaption(collectionName: string, totalWei: string | null): string {
  if (totalWei == null) return `My ${collectionName} PnL card. Made with the ${BRAND} card.`;
  return `My ${collectionName} PnL: ${captionEth(BigInt(totalWei))} ETH. Made with the ${BRAND} card.`;
}

export function playbookCaption(plan: {
  name: string;
  count: number;
  flip: number;
  hold: number;
  targetLabel: string;
}): string {
  return `My ${plan.name} mint playbook: mint ${plan.count}, flip ${plan.flip}, hold ${plan.hold}, target ${plan.targetLabel}. Receipt coming after the mint.`;
}

export function receiptCaption(name: string, stampLabel: string | null): string {
  const verdict = stampLabel ? `${stampLabel}.` : "Result is partial for now.";
  return `${name} playbook vs result: ${verdict} Receipt below, quoting my original playbook.`;
}

export function hasDash(text: string): boolean {
  return /[–—]/.test(text);
}
