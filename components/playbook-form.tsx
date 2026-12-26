"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CardActions } from "@/components/card-actions";
import { PlaybookCardView, type PlaybookCardData } from "@/components/playbook-card";
import { SavedPlaybooks } from "@/components/saved-playbooks";
import { ScaledCard, useToday } from "@/components/scaled-card";
import { ToolTabs } from "@/components/tool-tabs";
import { SITE_URL } from "@/lib/brand";
import { playbookCaption } from "@/lib/captions";
import { parseCollectionSlug } from "@/lib/parse";
import { parseRetryAfterHeader, waitText } from "@/lib/pnl-client";
import {
  NOTE_MAX,
  encodePlaybook,
  gradePath,
  parseTarget,
  targetLabel,
  validatePlaybook,
  type Playbook,
} from "@/lib/playbook-codec";
import { newPlaybookId, savePlaybook, type SavedPlaybook } from "@/lib/playbook-store";

type Form = {
  name: string;
  slug: string;
  price: string;
  supply: string;
  limit: string;
  count: string;
  flip: string;
  hold: string;
  target: string;
  note: string;
};

const BLANK: Form = {
  name: "",
  slug: "",
  price: "",
  supply: "",
  limit: "",
  count: "3",
  flip: "2",
  hold: "1",
  target: "2x",
  note: "",
};

type CollectionSummary = { name: string; slug: string; imageUrl: string | null; supply: number | null };

export function PlaybookForm() {
  const today = useToday();
  const [form, setForm] = useState<Form>(BLANK);
  const [img, setImg] = useState<string | null>(null);
  const [made, setMade] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filling, setFilling] = useState(false);
  const [hideImage, setHideImage] = useState(false);
  const [storageOk, setStorageOk] = useState(true);
  const cardRef = useRef<HTMLDivElement>(null);
  const idRef = useRef<string | null>(null);

  const planDate = made ?? today;
  const checked = useMemo(() => validatePlaybook({ ...form, img: img ?? undefined, made: planDate }), [form, img, planDate]);
  const plan = checked.ok ? checked.plan : null;
  const encoded = plan ? encodePlaybook(plan) : null;
  const issues = checked.ok ? [] : checked.issues;
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const touch = (field: keyof Form) => () =>
    setTouched((current) => (current.has(field) ? current : new Set(current).add(field)));
  const issueFor = (field: keyof Playbook) =>
    touched.has(field) ? issues.find((issue) => issue.field === field)?.message : undefined;

  // Saves to this browser automatically, a moment after the last edit.
  useEffect(() => {
    if (!plan || !encoded) return;
    const timer = window.setTimeout(() => {
      idRef.current ??= newPlaybookId();
      setStorageOk(savePlaybook(idRef.current, plan));
      setEditingId(idRef.current);
    }, 600);
    return () => window.clearTimeout(timer);
    // encoded captures every field of plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encoded]);

  function saveNow() {
    if (!plan) return;
    idRef.current ??= newPlaybookId();
    setStorageOk(savePlaybook(idRef.current, plan));
    setEditingId(idRef.current);
  }

  function update(field: keyof Form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function startNew() {
    idRef.current = null;
    setEditingId(null);
    setForm(BLANK);
    setTouched(new Set());
    setImg(null);
    setMade(null);
    setError(null);
    setNotice(null);
  }

  function edit(item: SavedPlaybook) {
    idRef.current = item.id;
    setEditingId(item.id);
    setMade(item.plan.made);
    setImg(item.plan.img ?? null);
    setForm({
      name: item.plan.name,
      slug: item.plan.slug ?? "",
      price: item.plan.price,
      supply: item.plan.supply == null ? "" : String(item.plan.supply),
      limit: item.plan.limit == null ? "" : String(item.plan.limit),
      count: String(item.plan.count),
      flip: String(item.plan.flip),
      hold: String(item.plan.hold),
      target: item.plan.target,
      note: item.plan.note ?? "",
    });
    setError(null);
    setNotice(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function autoFill() {
    const slug = parseCollectionSlug(form.slug);
    if (!slug) {
      setError("Enter an OpenSea collection URL or slug to auto-fill.");
      return;
    }
    setFilling(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/collection?slug=${encodeURIComponent(slug)}`);
      const body = (await response.json().catch(() => null)) as ({ error?: string } & Partial<CollectionSummary>) | null;
      if (!response.ok || !body || typeof body.name !== "string") {
        const wait = parseRetryAfterHeader(response.headers.get("retry-after"));
        const base = body?.error ?? "Could not load that collection.";
        setError(wait != null && (response.status === 429 || response.status === 503) ? `${base} Try again in ${waitText(wait)}.` : base);
        return;
      }
      const name = body.name.slice(0, 60);
      const supply = body.supply;
      setForm((current) => ({
        ...current,
        name,
        slug,
        supply: typeof supply === "number" && supply > 0 ? String(supply) : current.supply,
      }));
      setImg(typeof body.imageUrl === "string" ? body.imageUrl : null);
      setNotice(`Filled in ${name} from OpenSea.`);
    } catch {
      setError("Could not reach the server. Try again in a moment.");
    } finally {
      setFilling(false);
    }
  }

  const cardData: PlaybookCardData = {
    name: plan?.name ?? (form.name.trim() || "Collection name"),
    imageUrl: img,
    price: plan?.price ?? (/^\d+(\.\d+)?$/.test(form.price.trim()) ? form.price.trim() : "0.00"),
    supply: plan?.supply,
    limit: plan?.limit,
    count: plan?.count ?? safeInt(form.count),
    flip: plan?.flip ?? safeInt(form.flip),
    hold: plan?.hold ?? safeInt(form.hold),
    targetLabel: plan ? targetLabel(plan.target) : parseTarget(form.target) ? targetLabel(form.target) : "?",
    note: plan?.note ?? (form.note.trim() || undefined),
    made: planDate,
  };

  const gradeUrl = () => (plan ? `${window.location.origin}${gradePath(plan)}` : window.location.href);

  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-col px-4 py-5">
      <ToolTabs active="playbook" />
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-normal text-[#f4f7ef]">Plan the mint. Post the plan.</h1>
        <p className="mt-2 text-sm leading-6 text-[#b7c4b4]">
          Make your playbook card before you mint. After the mint, come back and grade it against what happened.
          Nothing is stored on a server.
        </p>
      </header>

      <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(event) => event.preventDefault()}>
        <Field label="COLLECTION NAME" error={issueFor("name")} onBlur={touch("name")} className="sm:col-span-2">
          <input
            value={form.name}
            onChange={(event) => update("name", event.target.value)}
            placeholder="Vaultlings"
            maxLength={60}
            autoComplete="off"
            className={inputClass}
          />
        </Field>
        <Field label="OPENSEA SLUG · OPTIONAL" error={issueFor("slug")} onBlur={touch("slug")} className="sm:col-span-2">
          <div className="flex gap-2">
            <input
              value={form.slug}
              onChange={(event) => update("slug", event.target.value)}
              placeholder="opensea.io/collection/…"
              autoComplete="off"
              spellCheck={false}
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => void autoFill()}
              disabled={filling || !form.slug.trim()}
              className="h-11 shrink-0 rounded-xl border border-[#d6ff4a]/50 px-3 text-sm font-semibold text-[#d6ff4a] disabled:opacity-50"
            >
              {filling ? "Filling…" : "Auto-fill"}
            </button>
          </div>
        </Field>
        <Field label="MINT PRICE (ETH)" error={issueFor("price")} onBlur={touch("price")} hint="0 for a free mint">
          <input
            value={form.price}
            onChange={(event) => update("price", event.target.value)}
            placeholder="0.01"
            inputMode="decimal"
            autoComplete="off"
            className={inputClass}
          />
        </Field>
        <Field label="TARGET SELL" error={issueFor("target")} onBlur={touch("target")} hint="A multiple like 2x, or ETH like 0.05">
          <input
            value={form.target}
            onChange={(event) => update("target", event.target.value)}
            placeholder="2x"
            autoComplete="off"
            className={inputClass}
          />
        </Field>
        <Field label="MINT COUNT" error={issueFor("count")} onBlur={touch("count")}>
          <input value={form.count} onChange={(event) => update("count", event.target.value)} inputMode="numeric" className={inputClass} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="FLIP" error={issueFor("flip")} onBlur={touch("flip")}>
            <input value={form.flip} onChange={(event) => update("flip", event.target.value)} inputMode="numeric" className={inputClass} />
          </Field>
          <Field label="HOLD" error={issueFor("hold")} onBlur={touch("hold")}>
            <input value={form.hold} onChange={(event) => update("hold", event.target.value)} inputMode="numeric" className={inputClass} />
          </Field>
        </div>
        <Field label="SUPPLY · OPTIONAL" error={issueFor("supply")} onBlur={touch("supply")}>
          <input value={form.supply} onChange={(event) => update("supply", event.target.value)} inputMode="numeric" className={inputClass} />
        </Field>
        <Field label="WALLET LIMIT · OPTIONAL" error={issueFor("limit")} onBlur={touch("limit")}>
          <input value={form.limit} onChange={(event) => update("limit", event.target.value)} inputMode="numeric" className={inputClass} />
        </Field>
        <Field
          label="THESIS · OPTIONAL"
          error={issueFor("note")}
          onBlur={touch("note")}
          hint={`${[...form.note].length} / ${NOTE_MAX}`}
          className="sm:col-span-2"
        >
          <input
            value={form.note}
            onChange={(event) => update("note", event.target.value)}
            placeholder="Flip 2 at 2x, hold 1 for the art"
            maxLength={NOTE_MAX}
            autoComplete="off"
            className={inputClass}
          />
        </Field>
      </form>

      {error ? (
        <p role="alert" className="mt-4 rounded-xl border border-[#ff3d5a]/40 bg-[#ff3d5a]/10 px-4 py-3 text-sm text-[#ffd0d8]">
          {error}
        </p>
      ) : null}
      {notice ? <p className="mt-3 text-sm text-[#d6ff4a]">{notice}</p> : null}

      <div className="mt-4 w-full">
        <ScaledCard>
          <PlaybookCardView data={cardData} cardRef={cardRef} hideImage={hideImage} />
        </ScaledCard>
      </div>

      {plan && encoded ? (
        <>
          <CardActions
            cardRef={cardRef}
            renderKey={encoded}
            fileName={`playbook-${plan.slug ?? "mint"}.png`}
            caption={playbookCaption({
              name: plan.name,
              count: plan.count,
              flip: plan.flip,
              hold: plan.hold,
              targetLabel: targetLabel(plan.target),
            })}
            shareUrl={() => `${SITE_URL}/playbook`}
            copyUrl={gradeUrl}
            copyLabel="Copy Come Back & Grade link"
            onHideImage={setHideImage}
            onError={setError}
            onAction={saveNow}
          />
          <p className="mt-3 text-sm leading-6 text-[#b7c4b4]">
            After the mint, open your{" "}
            <a href={gradePath(plan)} className="text-[#d6ff4a] underline underline-offset-2">
              Come Back &amp; Grade link
            </a>{" "}
            to turn this into a receipt.
          </p>
        </>
      ) : (
        <p className="mt-4 text-sm text-[#93a394]">Fill in the required fields to export the card and get your grade link.</p>
      )}

      {!storageOk ? (
        <p className="mt-3 text-sm text-[#FFB020]">
          This browser is blocking storage, so the playbook can&apos;t be saved here. Copy the grade link to keep it.
        </p>
      ) : null}

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-mono text-[12px] tracking-[0.18em] text-[#93a394]">SAVED PLAYBOOKS</h2>
          <button type="button" onClick={startNew} className="text-sm text-[#d6ff4a]">
            New playbook
          </button>
        </div>
        <SavedPlaybooks onEdit={edit} activeId={editingId} />
        <p className="mt-2 text-xs text-[#5d6b5e]">Saved in this browser only.</p>
      </section>
    </main>
  );
}

const inputClass =
  "h-11 w-full rounded-xl border border-[#243028] bg-[#101612] px-3 text-base text-[#f4f7ef] outline-none placeholder:text-[#5d6b5e]";

export function Field({
  label,
  error,
  hint,
  className = "",
  onBlur,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  onBlur?: () => void;
  children: ReactNode;
}) {
  return (
    <label className={`block ${className}`} onBlur={onBlur}>
      <span className="mb-1.5 flex justify-between gap-2 font-mono text-[11px] tracking-[0.18em] text-[#93a394]">
        <span>{label}</span>
        {hint ? <span className="tracking-normal text-[#5d6b5e]">{hint}</span> : null}
      </span>
      {children}
      {error ? <span className="mt-1 block text-xs text-[#ffd0d8]">{error}</span> : null}
    </label>
  );
}

export { inputClass };

function safeInt(value: string): number {
  const parsed = Number(value.trim());
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 1000 ? parsed : 0;
}
