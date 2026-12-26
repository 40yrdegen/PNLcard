"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CardActions } from "@/components/card-actions";
import { MoverCardView } from "@/components/mover-card";
import { EmptyCard } from "@/components/pnl-card";
import { ScaledCard, useToday } from "@/components/scaled-card";
import { ToolTabs } from "@/components/tool-tabs";
import { formatAmount } from "@/lib/amount";
import { SITE_URL } from "@/lib/brand";
import { moverCaption } from "@/lib/captions";
import type { MoverCard } from "@/lib/load-mover";
import { formatMove } from "@/lib/mover";
import { parseCollectionSlug } from "@/lib/parse";
import { displayDay } from "@/lib/playbook-codec";
import { busyState, fetchTool } from "@/lib/tool-client";

export function MoverExplorer() {
  const [collection, setCollection] = useState("");
  const [card, setCard] = useState<MoverCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<{ title: string; detail: string } | null>(null);
  const [hideImage, setHideImage] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const today = useToday();

  const load = useCallback(async (input: string) => {
    const slug = parseCollectionSlug(input);
    if (!slug) {
      setError("Enter an OpenSea collection URL or a collection slug.");
      setCard(null);
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    setBusy(null);
    setCard(null);
    try {
      const result = await fetchTool(`/api/mover?collection=${encodeURIComponent(slug)}`, isMoverCard, controller.signal);
      if (!result.ok) {
        setError(result.message);
        if (result.rateLimited) setBusy(busyState(result.retryAfter));
        return;
      }
      setCard(result.data);
      const url = new URL(window.location.href);
      url.searchParams.set("collection", slug);
      window.history.replaceState(null, "", url);
    } catch (fetchError) {
      if (fetchError instanceof DOMException && fetchError.name === "AbortError") return;
      setError("Could not build this card. Try again in a moment.");
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("collection") ?? "";
    if (!value) return;
    // The share link is the URL, which exists only after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCollection(value);
    void load(value);
  }, [load]);

  const floorText = card?.floor ? formatAmount({ units: BigInt(card.floor.units), symbol: card.floor.symbol }) : null;

  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-col px-4 py-5">
      <ToolTabs active="mover" />
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-normal text-[#f4f7ef]">How thin is this floor?</h1>
        <p className="mt-2 text-sm leading-6 text-[#b7c4b4]">
          One OpenSea collection. The live floor, the 24h move from sales, and how many listings stand between the floor and 2x.
        </p>
      </header>

      <form
        className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          void load(collection);
        }}
      >
        <label className="block">
          <span className="mb-1.5 block font-mono text-[11px] tracking-[0.18em] text-[#93a394]">COLLECTION</span>
          <input
            value={collection}
            onChange={(event) => setCollection(event.target.value)}
            placeholder="opensea.io/collection/…"
            autoComplete="off"
            spellCheck={false}
            className="h-11 w-full rounded-xl border border-[#243028] bg-[#101612] px-3 text-base text-[#f4f7ef] outline-none placeholder:text-[#5d6b5e]"
          />
        </label>
        <button
          type="submit"
          disabled={loading}
          className="h-11 rounded-xl bg-[#d6ff4a] px-4 text-sm font-semibold tracking-wide text-[#07140a] disabled:opacity-60"
        >
          {loading ? "Pulling OpenSea…" : "Build card"}
        </button>
      </form>

      {error ? (
        <p role="alert" className="mt-4 rounded-xl border border-[#ff3d5a]/40 bg-[#ff3d5a]/10 px-4 py-3 text-sm text-[#ffd0d8]">
          {error}
        </p>
      ) : null}

      <div className="mt-4 w-full">
        <ScaledCard>
          {card ? (
            <MoverCardView card={card} day={today ? displayDay(today) : ""} cardRef={cardRef} hideImage={hideImage} />
          ) : (
            <EmptyCard
              loading={loading}
              title={busy?.title ?? (loading ? "Reading the floor." : "One collection. One floor.")}
              detail={busy?.detail ?? (loading ? "Floor, sales and listings." : "Up in green. Down in red.")}
            />
          )}
        </ScaledCard>
      </div>

      {card ? (
        <CardActions
          cardRef={cardRef}
          renderKey={`${card.collection.slug}:${card.updatedAt}:${hideImage}`}
          fileName={`mover-${card.collection.slug}.png`}
          caption={moverCaption({
            name: card.collection.name,
            floor: floorText,
            move: card.change ? formatMove(card.change.pct) : null,
            depthLine: card.depth?.line ?? null,
          })}
          shareUrl={() => `${SITE_URL}/mover?collection=${encodeURIComponent(card.collection.slug)}`}
          onHideImage={setHideImage}
          onError={setError}
        />
      ) : null}

      {card && card.notes.length > 0 ? (
        <section className="mt-8" aria-live="polite">
          <h2 className="font-mono text-[12px] tracking-[0.18em] text-[#93a394]">NOTES ON THIS CARD</h2>
          <ul className="mt-3 space-y-2 text-sm leading-6 text-[#b7c4b4]">
            {card.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <details className="mt-6 text-sm leading-6 text-[#93a394]">
        <summary className="cursor-pointer text-[#b7c4b4]">How the numbers are calculated</summary>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>The floor is the OpenSea collection floor. If stats have none, it is the cheapest listing.</li>
          <li>A floor in a stablecoin such as USDG is shown in that coin, never as ETH.</li>
          <li>
            The 24h move compares the lowest sale in the oldest third of the last 24 hours of sales with the floor now. With
            fewer than 3 sales the card says so instead of guessing.
          </li>
          <li>Listings to 2x counts active listings priced at or below twice the floor, cheapest first.</li>
          <li>Lookups are cached for about 3 minutes, so numbers can trail OpenSea slightly.</li>
        </ul>
      </details>
    </main>
  );
}

function isMoverCard(body: unknown): body is MoverCard {
  return (
    !!body &&
    typeof body === "object" &&
    "collection" in body &&
    "floor" in body &&
    typeof (body as { collection?: { slug?: unknown } }).collection?.slug === "string"
  );
}
