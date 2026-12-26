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

/** Values arrive already formatted, for example floor "0.0884 ETH", move "+12.5%". */
export function moverCaption(input: { name: string; floor: string | null; move: string | null; depthLine: string | null }): string {
  if (!input.floor) return `${input.name} floor check. Made with the ${BRAND} card.`;
  const parts = [`${input.name} floor: ${input.floor}`];
  if (input.move) parts.push(`${input.move} in 24h based on sales`);
  let text = `${parts.join(", ")}.`;
  if (input.depthLine) text += ` ${input.depthLine}.`;
  return `${text} Made with the ${BRAND} card.`;
}

export function bagCaption(input: { total: string; collections: number; topBag: string | null }): string {
  const noun = input.collections === 1 ? "collection" : "collections";
  let text = `My Robinhood bag: ${input.total} at floor across ${input.collections} ${noun}.`;
  if (input.topBag) text += ` Top bag: ${input.topBag}.`;
  return `${text} Made with the ${BRAND} card.`;
}

export function hasDash(text: string): boolean {
  return /[–—]/.test(text);
}
