import { decodePlaybook, encodePlaybook, type Playbook } from "./playbook-codec";

// Saved playbooks, in this browser only. Every access is guarded because
// localStorage can be missing, blocked by privacy settings, or full.

const KEY = "40yrdegen.playbooks.v1";
const MAX_SAVED = 30;

export type SavedPlaybook = { id: string; encoded: string; plan: Playbook; savedAt: number };

type StoredRow = { id: string; encoded: string; savedAt: number };

const EMPTY: SavedPlaybook[] = [];
const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedList: SavedPlaybook[] = EMPTY;

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function readRaw(): string | null {
  try {
    return storage()?.getItem(KEY) ?? null;
  } catch {
    return null;
  }
}

export function parseSaved(raw: string | null): SavedPlaybook[] {
  if (!raw) return EMPTY;
  let rows: unknown;
  try {
    rows = JSON.parse(raw);
  } catch {
    return EMPTY;
  }
  if (!Array.isArray(rows)) return EMPTY;
  const list: SavedPlaybook[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const { id, encoded, savedAt } = row as Partial<StoredRow>;
    if (typeof id !== "string" || typeof encoded !== "string") continue;
    const decoded = decodePlaybook(encoded);
    if (!decoded.ok) continue;
    list.push({ id, encoded, plan: decoded.plan, savedAt: typeof savedAt === "number" ? savedAt : 0 });
  }
  return list.sort((a, b) => b.savedAt - a.savedAt);
}

/** Snapshot for useSyncExternalStore. Same array until storage changes. */
export function getSavedPlaybooks(): SavedPlaybook[] {
  const raw = readRaw();
  if (raw === cachedRaw) return cachedList;
  cachedRaw = raw;
  cachedList = parseSaved(raw);
  return cachedList;
}

export function getServerSavedPlaybooks(): SavedPlaybook[] {
  return EMPTY;
}

export function subscribeSavedPlaybooks(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === KEY) listener();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

/** Adds or replaces the playbook with this id. Returns false when storage is unavailable. */
export function savePlaybook(id: string, plan: Playbook, now = Date.now()): boolean {
  const encoded = encodePlaybook(plan);
  const rows: StoredRow[] = getSavedPlaybooks()
    .filter((item) => item.id !== id)
    .map(({ id: rowId, encoded: rowEncoded, savedAt }) => ({ id: rowId, encoded: rowEncoded, savedAt }));
  const current = getSavedPlaybooks().find((item) => item.id === id);
  if (current?.encoded === encoded) return true;
  rows.unshift({ id, encoded, savedAt: now });
  return write(rows.slice(0, MAX_SAVED));
}

export function removePlaybook(id: string): boolean {
  const rows = getSavedPlaybooks()
    .filter((item) => item.id !== id)
    .map(({ id: rowId, encoded, savedAt }) => ({ id: rowId, encoded, savedAt }));
  return write(rows);
}

export function newPlaybookId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch {
    // fall through
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function write(rows: StoredRow[]): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(KEY, JSON.stringify(rows));
  } catch {
    return false;
  }
  for (const listener of listeners) listener();
  return true;
}
