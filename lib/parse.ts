const ADDRESS = /^0x[a-fA-F0-9]{40}$/;
const SLUG = /^[a-z0-9][a-z0-9-_]{0,99}$/;

export const MAX_WALLETS = 10;

export function parseAddress(input: string): string | null {
  const value = input.trim();
  if (!ADDRESS.test(value)) return null;
  return value;
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function parseAddressList(input: string): { addresses: string[]; invalid: string[]; ens: boolean } {
  const parts = input
    .split(/[\s,]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const addresses: string[] = [];
  const seen = new Set<string>();
  const invalid: string[] = [];
  let ens = false;
  for (const part of parts) {
    if (part.toLowerCase().endsWith(".eth")) {
      ens = true;
      continue;
    }
    const parsed = parseAddress(part);
    if (!parsed) {
      invalid.push(part);
      continue;
    }
    const key = parsed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    addresses.push(parsed);
  }
  return { addresses, invalid, ens };
}

export function parseCollectionSlug(input: string): string | null {
  let value = input.trim();
  if (!value) return null;
  if (/^opensea\.io\//i.test(value)) value = `https://${value}`;
  if (/^https?:\/\//i.test(value)) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "opensea.io") return null;
    const parts = url.pathname.split("/").filter(Boolean);
    const index = parts.findIndex((part) => part.toLowerCase() === "collection");
    if (index === -1 || !parts[index + 1]) return null;
    return normalizeSlug(parts[index + 1]);
  }
  return normalizeSlug(value);
}

export function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 2000) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function normalizeSlug(slug: string): string | null {
  let value = slug.trim().toLowerCase();
  try {
    value = decodeURIComponent(value);
  } catch {
    return null;
  }
  value = value.toLowerCase();
  if (!SLUG.test(value)) return null;
  return value;
}
