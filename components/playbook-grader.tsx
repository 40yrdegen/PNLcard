"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import { CardActions } from "@/components/card-actions";
import { Field, inputClass } from "@/components/playbook-form";
import { PlaybookCardView } from "@/components/playbook-card";
import { ReceiptCardView, type ReceiptResult } from "@/components/receipt-card";
import { SavedPlaybooks } from "@/components/saved-playbooks";
import { ScaledCard, useToday } from "@/components/scaled-card";
import { ToolTabs } from "@/components/tool-tabs";
import { SITE_URL } from "@/lib/brand";
import { receiptCaption, trimZeros } from "@/lib/captions";
import { gradePlaybook } from "@/lib/grade";
import { decimalToWei, formatEth } from "@/lib/money";
import { MAX_WALLETS, parseAddressList, parseCollectionSlug } from "@/lib/parse";
import { fetchPnlCard } from "@/lib/pnl-client";
import { encodePlaybook, playbookFromHash, targetLabel, type Playbook } from "@/lib/playbook-codec";

type ResultForm = { sold: string; avg: string; held: string; floor: string };

function subscribeHash(listener: () => void) {
  window.addEventListener("hashchange", listener);
  window.addEventListener("popstate", listener);
  return () => {
    window.removeEventListener("hashchange", listener);
    window.removeEventListener("popstate", listener);
  };
}

export function PlaybookGrader() {
  // null on the server: the plan only exists in the browser's #p= hash.
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => null);
  const decoded = hash == null ? null : playbookFromHash(hash);

  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-col px-4 py-5">
      <ToolTabs active="playbook" />
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-normal text-[#f4f7ef]">Playbook vs result.</h1>
        <p className="mt-2 text-sm leading-6 text-[#b7c4b4]">
          Enter what happened after the mint, or pull it from your wallets. The receipt gets stamped.
        </p>
      </header>
      {decoded == null ? (
        <p className="mt-6 text-sm text-[#93a394]">Opening your playbook…</p>
      ) : decoded.ok ? (
        <Grader key={encodePlaybook(decoded.plan)} plan={decoded.plan} />
      ) : (
        <NoPlan reason={decoded.reason} />
      )}
    </main>
  );
}

function NoPlan({ reason }: { reason: "missing" | "damaged" | "version" }) {
  const message =
    reason === "missing"
      ? "This link has no playbook in it. Pick one you saved, or make a new one."
      : reason === "version"
        ? "This playbook was made with a newer version of the site. Reload the page and try again."
        : "This grade link is damaged. It may have been cut off when it was copied. Pick a saved playbook, or make a new one.";
  return (
    <section className="mt-6">
      <p role="alert" className="rounded-xl border border-[#FFB020]/40 bg-[#FFB020]/10 px-4 py-3 text-sm text-[#ffe2b0]">
        {message}
      </p>
      <h2 className="mt-6 mb-3 font-mono text-[12px] tracking-[0.18em] text-[#93a394]">SAVED PLAYBOOKS</h2>
      <SavedPlaybooks />
      <Link
        href="/playbook"
        className="mt-4 inline-flex h-10 items-center rounded-xl bg-[#d6ff4a] px-4 text-sm font-semibold text-[#07140a]"
      >
        Make a playbook
      </Link>
    </section>
  );
}

function Grader({ plan }: { plan: Playbook }) {
  const today = useToday();
  const [form, setForm] = useState<ResultForm>({ sold: "", avg: "", held: "", floor: "" });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [wallets, setWallets] = useState("");
  const [slug, setSlug] = useState(plan.slug ?? "");
  const [looking, setLooking] = useState(false);
  const [hideImage, setHideImage] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const parsed = parseResult(form);
  const result: ReceiptResult = {
    sold: parsed.sold ?? 0,
    held: parsed.held ?? 0,
    avgSellWei: parsed.avg,
    floorWei: parsed.floor,
  };
  const grade = gradePlaybook(plan, result);
  const ready = parsed.problems.length === 0 && grade.reason !== "empty";

  function update(field: keyof ResultForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function gradeFromWallets() {
    const list = parseAddressList(wallets);
    const collection = parseCollectionSlug(slug);
    if (list.ens) return setError("Enter 0x addresses. Name resolution isn't available.");
    if (list.invalid.length > 0) return setError("Each wallet needs to be a 0x address with 40 hex characters.");
    if (list.addresses.length === 0) return setError("Enter a wallet address.");
    if (list.addresses.length > MAX_WALLETS) return setError(`Enter up to ${MAX_WALLETS} wallet addresses.`);
    if (!collection) return setError("Enter the OpenSea collection URL or slug.");
    setLooking(true);
    setError(null);
    setNotice(null);
    try {
      const lookup = await fetchPnlCard(list.addresses, collection);
      if (!lookup.ok) {
        setError(lookup.message);
        return;
      }
      const card = lookup.card;
      const sold = BigInt(card.sold.count);
      const avg = sold > 0n ? BigInt(card.sold.receivedWei) / sold : null;
      setForm({
        sold: sold.toString(),
        avg: avg == null ? "" : trimZeros(formatEth(avg, 6), 0),
        held: card.held.count,
        floor: card.floor ? trimZeros(formatEth(BigInt(card.floor.wei), 6), 0) : "",
      });
      setNotice(
        card.partial
          ? "Filled in from OpenSea. OpenSea had more history than one lookup loads, so check the numbers."
          : "Filled in from OpenSea. Edit any number if it looks off.",
      );
    } catch {
      setError("Could not reach the server. Try again in a moment.");
    } finally {
      setLooking(false);
    }
  }

  return (
    <>
      <section className="mt-4">
        <h2 className="mb-2 font-mono text-[12px] tracking-[0.18em] text-[#93a394]">THE PLAYBOOK</h2>
        <ScaledCard>
          <PlaybookCardView
            data={{
              name: plan.name,
              imageUrl: plan.img ?? null,
              price: plan.price,
              supply: plan.supply,
              limit: plan.limit,
              count: plan.count,
              flip: plan.flip,
              hold: plan.hold,
              targetLabel: targetLabel(plan.target),
              note: plan.note,
              made: plan.made,
            }}
          />
        </ScaledCard>
      </section>

      <section className="mt-6">
        <h2 className="mb-2 font-mono text-[12px] tracking-[0.18em] text-[#93a394]">WHAT HAPPENED</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="SOLD" error={parsed.errors.sold}>
            <input value={form.sold} onChange={(event) => update("sold", event.target.value)} inputMode="numeric" placeholder="0" className={inputClass} />
          </Field>
          <Field label="AVG SELL (ETH)" error={parsed.errors.avg}>
            <input value={form.avg} onChange={(event) => update("avg", event.target.value)} inputMode="decimal" placeholder="0.02" className={inputClass} />
          </Field>
          <Field label="STILL HELD" error={parsed.errors.held}>
            <input value={form.held} onChange={(event) => update("held", event.target.value)} inputMode="numeric" placeholder="0" className={inputClass} />
          </Field>
          <Field label="FLOOR (ETH)" error={parsed.errors.floor} hint="blank if none">
            <input value={form.floor} onChange={(event) => update("floor", event.target.value)} inputMode="decimal" placeholder="0.015" className={inputClass} />
          </Field>
        </div>

        <details className="mt-4 rounded-xl border border-[#243028] px-4 py-3">
          <summary className="cursor-pointer text-sm text-[#f4f7ef]">Or grade from your wallets</summary>
          <p className="mt-2 text-xs leading-5 text-[#93a394]">
            Uses the same OpenSea lookup as the PnL card. Wallets are only used for this lookup. They are not saved
            and never appear on the receipt.
          </p>
          <div className="mt-3 flex flex-col gap-3">
            <Field label={`WALLETS · UP TO ${MAX_WALLETS}`}>
              <textarea
                value={wallets}
                onChange={(event) => setWallets(event.target.value)}
                rows={2}
                placeholder="0x…  separated by commas or new lines"
                spellCheck={false}
                className="w-full rounded-xl border border-[#243028] bg-[#101612] px-3 py-2 font-mono text-base text-[#f4f7ef] outline-none placeholder:text-[#5d6b5e]"
              />
            </Field>
            <Field label="COLLECTION">
              <input value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="opensea.io/collection/…" spellCheck={false} className={inputClass} />
            </Field>
            <button
              type="button"
              onClick={() => void gradeFromWallets()}
              disabled={looking}
              className="h-11 rounded-xl border border-[#d6ff4a]/50 px-4 text-sm font-semibold text-[#d6ff4a] disabled:opacity-60"
            >
              {looking ? "Pulling OpenSea…" : "Fill in from wallets"}
            </button>
          </div>
        </details>
      </section>

      {error ? (
        <p role="alert" className="mt-4 rounded-xl border border-[#ff3d5a]/40 bg-[#ff3d5a]/10 px-4 py-3 text-sm text-[#ffd0d8]">
          {error}
        </p>
      ) : null}
      {notice ? <p className="mt-3 text-sm text-[#d6ff4a]">{notice}</p> : null}

      <section className="mt-6">
        <h2 className="mb-2 font-mono text-[12px] tracking-[0.18em] text-[#93a394]">THE RECEIPT</h2>
        <ScaledCard>
          <ReceiptCardView plan={plan} result={result} grade={grade} gradedOn={today} cardRef={cardRef} hideImage={hideImage} />
        </ScaledCard>
        {ready ? (
          <>
            <CardActions
              cardRef={cardRef}
              renderKey={`${encodePlaybook(plan)}:${form.sold}:${form.avg}:${form.held}:${form.floor}`}
              fileName={`receipt-${plan.slug ?? "mint"}.png`}
              caption={receiptCaption(plan.name, grade.stamp)}
              shareUrl={() => `${SITE_URL}/playbook`}
              copyUrl={() => window.location.href}
              copyLabel="Copy grade link"
              onHideImage={setHideImage}
              onError={setError}
            />
            <p className="mt-3 text-sm leading-6 text-[#b7c4b4]">
              Best move: open your original playbook post on X, tap Quote, and attach this receipt. One mint, two posts.
            </p>
          </>
        ) : (
          <p className="mt-3 text-sm text-[#93a394]">Enter what you sold or still hold to export the receipt.</p>
        )}
      </section>
    </>
  );
}

function parseResult(form: ResultForm): {
  sold: number | null;
  held: number | null;
  avg: bigint | null;
  floor: bigint | null;
  errors: Partial<Record<keyof ResultForm, string>>;
  problems: string[];
} {
  const errors: Partial<Record<keyof ResultForm, string>> = {};
  const count = (value: string, field: keyof ResultForm) => {
    const text = value.trim().replace(/,/g, "");
    if (!text) return 0;
    if (!/^\d{1,6}$/.test(text)) {
      errors[field] = "Whole number";
      return null;
    }
    return Number(text);
  };
  const eth = (value: string, field: keyof ResultForm) => {
    const text = value.trim();
    if (!text) return null;
    if (!/^\d{1,6}(\.\d{1,18})?$/.test(text)) {
      errors[field] = "ETH amount, like 0.02";
      return null;
    }
    return decimalToWei(text);
  };
  const sold = count(form.sold, "sold");
  const held = count(form.held, "held");
  const avg = eth(form.avg, "avg");
  const floor = eth(form.floor, "floor");
  return { sold, held, avg, floor, errors, problems: Object.values(errors) };
}
