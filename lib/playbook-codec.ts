import { decimalToWei } from "./money";
import { httpsUrl, parseCollectionSlug } from "./parse";

// A mint playbook lives in the URL hash as versioned JSON, base64url encoded.
// Nothing is stored on the server and no wallet address is ever part of it.

export const PLAYBOOK_VERSION = 1;
export const NAME_MAX = 60;
export const NOTE_MAX = 90;
export const COUNT_MAX = 1000;

export type Playbook = {
  v: 1;
  name: string;
  slug?: string;
  /** Mint price in ETH as a decimal string. "0" is a free mint. */
  price: string;
  supply?: number;
  limit?: number;
  count: number;
  flip: number;
  hold: number;
  /** "2x" for a multiple of the mint price, or an ETH price per piece such as "0.05". */
  target: string;
  note?: string;
  /** YYYY-MM-DD the plan was made. */
  made: string;
  /** Collection image from auto-fill. */
  img?: string;
};

export type Target = { kind: "multiple"; value: string } | { kind: "eth"; value: string };

const ETH_DECIMAL = /^\d{1,6}(\.\d{1,6})?$/;
const MULTIPLE = /^(\d{1,4}(\.\d{1,2})?)x$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function parseTarget(value: string): Target | null {
  const text = value.trim().replace(/\s+/g, "").replace(/eth$/i, "");
  const multiple = MULTIPLE.exec(text);
  if (multiple) {
    if (Number(multiple[1]) <= 0) return null;
    return { kind: "multiple", value: multiple[1] };
  }
  if (ETH_DECIMAL.test(text)) {
    if (decimalToWei(text) <= 0n) return null;
    return { kind: "eth", value: text };
  }
  return null;
}

export function targetLabel(target: string): string {
  const parsed = parseTarget(target);
  if (!parsed) return target;
  return parsed.kind === "multiple" ? `${parsed.value}x` : `${parsed.value} ETH`;
}

/** Target sell price per piece in wei. */
export function targetWei(plan: Pick<Playbook, "price" | "target">): bigint | null {
  const parsed = parseTarget(plan.target);
  if (!parsed) return null;
  if (parsed.kind === "eth") return decimalToWei(parsed.value);
  return (decimalToWei(plan.price) * decimalToWei(parsed.value)) / 10n ** 18n;
}

export type PlaybookIssue = { field: keyof Playbook; message: string };

/** Checks every field. Returns the cleaned plan, or the problems to show next to the form. */
export function validatePlaybook(input: unknown): { ok: true; plan: Playbook } | { ok: false; issues: PlaybookIssue[] } {
  const issues: PlaybookIssue[] = [];
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;

  const name = typeof raw.name === "string" ? raw.name.trim().replace(/\s+/g, " ") : "";
  if (!name) issues.push({ field: "name", message: "Enter the collection name." });
  else if ([...name].length > NAME_MAX) issues.push({ field: "name", message: `Keep the name under ${NAME_MAX} characters.` });

  let slug: string | undefined;
  if (typeof raw.slug === "string" && raw.slug.trim()) {
    const parsed = parseCollectionSlug(raw.slug);
    if (parsed) slug = parsed;
    else issues.push({ field: "slug", message: "Enter an OpenSea collection URL or slug, or leave it blank." });
  }

  const price = typeof raw.price === "string" ? raw.price.trim() : typeof raw.price === "number" ? String(raw.price) : "";
  if (!ETH_DECIMAL.test(price)) issues.push({ field: "price", message: "Enter the mint price in ETH, 0 for a free mint." });

  const supply = optionalInt(raw.supply, 1, 10_000_000);
  if (supply === false) issues.push({ field: "supply", message: "Supply needs to be a whole number." });
  const limit = optionalInt(raw.limit, 1, COUNT_MAX);
  if (limit === false) issues.push({ field: "limit", message: "Wallet limit needs to be a whole number." });

  const count = requiredInt(raw.count, 1, COUNT_MAX);
  if (count == null) issues.push({ field: "count", message: "Enter how many you plan to mint." });
  const flip = requiredInt(raw.flip, 0, COUNT_MAX);
  if (flip == null) issues.push({ field: "flip", message: "Enter how many you plan to flip." });
  const hold = requiredInt(raw.hold, 0, COUNT_MAX);
  if (hold == null) issues.push({ field: "hold", message: "Enter how many you plan to hold." });
  if (count != null && flip != null && hold != null && flip + hold > count) {
    issues.push({ field: "hold", message: "Flip plus hold can't be more than the mint count." });
  }

  const targetText = typeof raw.target === "string" ? raw.target.trim() : "";
  const target = parseTarget(targetText);
  if (!target) {
    issues.push({ field: "target", message: "Enter a target like 2x or 0.05." });
  } else if (target.kind === "multiple" && ETH_DECIMAL.test(price) && decimalToWei(price) === 0n) {
    issues.push({ field: "target", message: "A free mint needs a target in ETH, like 0.02." });
  }

  const note = typeof raw.note === "string" ? raw.note.trim().replace(/\s+/g, " ") : "";
  if ([...note].length > NOTE_MAX) issues.push({ field: "note", message: `Keep the thesis under ${NOTE_MAX} characters.` });

  const made = typeof raw.made === "string" && DAY.test(raw.made) ? raw.made : null;
  if (!made) issues.push({ field: "made", message: "The plan date is missing." });

  const img = typeof raw.img === "string" && raw.img.length <= 400 ? httpsUrl(raw.img) : null;

  if (issues.length > 0 || count == null || flip == null || hold == null || !target || !made) {
    return { ok: false, issues };
  }
  const plan: Playbook = {
    v: PLAYBOOK_VERSION,
    name,
    price: normaliseDecimal(price),
    count,
    flip,
    hold,
    target: target.kind === "multiple" ? `${target.value}x` : normaliseDecimal(target.value),
    made,
  };
  if (slug) plan.slug = slug;
  if (typeof supply === "number") plan.supply = supply;
  if (typeof limit === "number") plan.limit = limit;
  if (note) plan.note = note;
  if (img) plan.img = img;
  return { ok: true, plan };
}

export function encodePlaybook(plan: Playbook): string {
  const bytes = new TextEncoder().encode(JSON.stringify(plan));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export type DecodeResult = { ok: true; plan: Playbook } | { ok: false; reason: "missing" | "damaged" | "version" };

export function decodePlaybook(encoded: string | null | undefined): DecodeResult {
  const text = (encoded ?? "").trim();
  if (!text) return { ok: false, reason: "missing" };
  if (text.length > 4000 || !/^[A-Za-z0-9_-]+$/.test(text)) return { ok: false, reason: "damaged" };
  let parsed: unknown;
  try {
    const padded = text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return { ok: false, reason: "damaged" };
  }
  if (!parsed || typeof parsed !== "object") return { ok: false, reason: "damaged" };
  if ((parsed as { v?: unknown }).v !== PLAYBOOK_VERSION) return { ok: false, reason: "version" };
  const checked = validatePlaybook(parsed);
  return checked.ok ? checked : { ok: false, reason: "damaged" };
}

/** Reads the plan out of a location hash such as "#p=abc". */
export function playbookFromHash(hash: string): DecodeResult {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return decodePlaybook(params.get("p"));
}

export function gradePath(plan: Playbook): string {
  return `/playbook/grade#p=${encodePlaybook(plan)}`;
}

export function todayIso(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "27 Dec 2026". Unambiguous for any reader on X. */
export function displayDay(iso: string): string {
  const match = DAY.exec(iso) ? iso.split("-").map(Number) : null;
  if (!match) return iso;
  const [year, month, day] = match;
  return `${day} ${MONTHS[month - 1] ?? ""} ${year}`;
}

export function normaliseDecimal(value: string): string {
  if (!value.includes(".")) return String(Number(value));
  const [whole, fraction] = value.split(".");
  const trimmed = fraction.replace(/0+$/, "");
  const head = String(Number(whole));
  return trimmed ? `${head}.${trimmed}` : head;
}

function requiredInt(value: unknown, min: number, max: number): number | null {
  const parsed = toInt(value);
  if (parsed == null || parsed < min || parsed > max) return null;
  return parsed;
}

/** undefined when blank, false when invalid. */
function optionalInt(value: unknown, min: number, max: number): number | undefined | false {
  if (value == null || (typeof value === "string" && !value.trim())) return undefined;
  const parsed = toInt(value);
  if (parsed == null || parsed < min || parsed > max) return false;
  return parsed;
}

function toInt(value: unknown): number | null {
  if (typeof value === "number") return Number.isInteger(value) ? value : null;
  if (typeof value === "string" && /^\d{1,9}$/.test(value.trim().replace(/,/g, ""))) {
    return Number(value.trim().replace(/,/g, ""));
  }
  return null;
}
