"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EmptyCard, PnlCardView } from "@/components/pnl-card";
import { parseAddress, parseCollectionSlug } from "@/lib/parse";
import type { PnlCard } from "@/lib/types";

export function PnlExplorer() {
  const [address, setAddress] = useState("");
  const [collection, setCollection] = useState("");
  const [card, setCard] = useState<PnlCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [hideImage, setHideImage] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [scale, setScale] = useState(1);

  const load = useCallback(async (addressValue: string, collectionValue: string) => {
    const nextError = addressProblem(addressValue) ?? collectionProblem(collectionValue);
    if (nextError) {
      setError(nextError);
      setCard(null);
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    setCard(null);
    setCopied(false);
    try {
      const params = new URLSearchParams({
        address: addressValue.trim(),
        collection: collectionValue.trim(),
      });
      const response = await fetch(`/api/pnl?${params.toString()}`, { signal: controller.signal });
      const body = (await response.json().catch(() => null)) as { error?: string } | PnlCard | null;
      if (!response.ok) {
        setError(body && "error" in body && body.error ? body.error : "Could not build this card.");
        return;
      }
      if (!body || !("wallet" in body)) {
        setError("OpenSea returned an unexpected response.");
        return;
      }
      setCard(body);
      const url = new URL(window.location.href);
      url.searchParams.set("address", addressValue.trim());
      url.searchParams.set("collection", collectionValue.trim());
      window.history.replaceState(null, "", url);
    } catch (fetchError) {
      if (fetchError instanceof DOMException && fetchError.name === "AbortError") return;
      setError("Could not build this card. Try again in a moment.");
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextAddress = params.get("address") ?? "";
    const nextCollection = params.get("collection") ?? "";
    if (!nextAddress && !nextCollection) return;
    // The share link is the URL, which exists only after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAddress(nextAddress);
    setCollection(nextCollection);
    if (nextAddress && nextCollection) void load(nextAddress, nextCollection);
  }, [load]);

  useEffect(() => {
    const element = frameRef.current;
    if (!element) return;
    const update = () => setScale(Math.min(1, element.clientWidth / 1200));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  async function download(dropImage = false) {
    const node = cardRef.current;
    if (!node) return;
    if (dropImage) setHideImage(true);
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(node, {
        width: 1200,
        height: 675,
        canvasWidth: 1200,
        canvasHeight: 675,
        pixelRatio: 1,
        cacheBust: true,
        backgroundColor: "#0c0e13",
        style: { transform: "none", margin: "0" },
      });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `pnl-${card?.collection.slug ?? "card"}.png`;
      link.click();
    } catch {
      if (!dropImage) {
        await download(true);
        return;
      }
      setError("Could not export the PNG. Try again.");
    } finally {
      setHideImage(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy the link.");
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col px-5 py-10 sm:py-14">
      <header className="max-w-2xl">
        <p className="font-mono text-[12px] tracking-[0.28em] text-[#e8c98a]">PNLCARD</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-[#f4f1ea] sm:text-5xl">
          What did this wallet make?
        </h1>
        <p className="mt-4 max-w-xl text-lg leading-7 text-[#b7c0d0]">
          An EVM address and an OpenSea collection. Buys, sells, and what is still held, marked at the floor.
        </p>
      </header>

      <form
        className="mt-8 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          void load(address, collection);
        }}
      >
        <label className="block">
          <span className="mb-2 block font-mono text-[11px] tracking-[0.18em] text-[#8b93a7]">WALLET</span>
          <input
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="0x…"
            autoComplete="off"
            spellCheck={false}
            className="h-12 w-full rounded-xl border border-[#2a3142] bg-[#10141c] px-3 font-mono text-base text-[#f4f1ea] outline-none placeholder:text-[#5c6576]"
          />
        </label>
        <label className="block">
          <span className="mb-2 block font-mono text-[11px] tracking-[0.18em] text-[#8b93a7]">COLLECTION</span>
          <input
            value={collection}
            onChange={(event) => setCollection(event.target.value)}
            placeholder="opensea.io/collection/…"
            autoComplete="off"
            spellCheck={false}
            className="h-12 w-full rounded-xl border border-[#2a3142] bg-[#10141c] px-3 text-base text-[#f4f1ea] outline-none placeholder:text-[#5c6576]"
          />
        </label>
        <button
          type="submit"
          disabled={loading}
          className="h-12 rounded-xl bg-[#e8c98a] px-5 text-sm font-semibold tracking-wide text-[#1a1408] disabled:opacity-60"
        >
          {loading ? "Pulling OpenSea…" : "Build card"}
        </button>
      </form>

      {error ? (
        <p role="alert" className="mt-5 rounded-xl border border-[#ff6d86]/40 bg-[#ff6d86]/10 px-4 py-3 text-sm text-[#ffd0d8]">
          {error}
        </p>
      ) : null}

      <div ref={frameRef} className="mt-8 w-full">
        <div style={{ height: 675 * scale }}>
          <div style={{ width: 1200, height: 675, transform: `scale(${scale})`, transformOrigin: "top left" }}>
            {card ? (
              <PnlCardView card={card} cardRef={cardRef} hideImage={hideImage} />
            ) : (
              <EmptyCard loading={loading} />
            )}
          </div>
        </div>
      </div>

      {card ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void download(false)}
            className="h-11 rounded-xl border border-[#e8c98a]/50 px-4 text-sm font-semibold text-[#e8c98a]"
          >
            Download card as PNG
          </button>
          <button
            type="button"
            onClick={() => void copyLink()}
            className="h-11 rounded-xl border border-[#2a3142] px-4 text-sm text-[#f4f1ea]"
          >
            {copied ? "Link copied" : "Copy share link"}
          </button>
        </div>
      ) : null}

      {card && card.notes.length > 0 ? (
        <section className="mt-8 max-w-3xl" aria-live="polite">
          <h2 className="font-mono text-[12px] tracking-[0.18em] text-[#8b93a7]">NOTES ON THIS CARD</h2>
          <ul className="mt-3 space-y-2 text-sm leading-6 text-[#b7c0d0]">
            {card.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {card?.partial ? (
        <p className="mt-4 max-w-3xl text-sm text-[#e8c98a]">
          These totals are incomplete. OpenSea had more activity than this request loaded.
        </p>
      ) : null}

      <details className="mt-10 max-w-3xl text-sm leading-6 text-[#8b93a7]">
        <summary className="cursor-pointer text-[#b7c0d0]">How the numbers are calculated</summary>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>Buys and sells are OpenSea sale events for this wallet in this collection. Counts are item quantities.</li>
          <li>WETH is counted 1:1 with ETH. Other tokens are included only when OpenSea prices them in ETH.</li>
          <li>Mints use the mint price when the event has one. Otherwise the cost is 0, and the card says so.</li>
          <li>NFTs transferred in without a sale stay in the holding count and the floor value, and stay out of PnL.</li>
          <li>What is still held is marked at the current collection floor, not the last sale.</li>
          <li>Realized PnL matches each sale to the oldest known cost for that token.</li>
          <li>A bundle order that repeats one payment across several items has that payment split across them.</li>
        </ul>
      </details>
    </main>
  );
}

function addressProblem(value: string): string | null {
  if (!value.trim()) return "Enter a wallet address.";
  if (value.trim().toLowerCase().endsWith(".eth")) {
    return "Enter the 0x address. Name resolution isn't available.";
  }
  if (!parseAddress(value)) return "Enter a valid EVM address (0x and 40 hex characters).";
  return null;
}

function collectionProblem(value: string): string | null {
  if (!value.trim()) return "Enter an OpenSea collection URL or a collection slug.";
  if (!parseCollectionSlug(value)) return "Enter an OpenSea collection URL or a collection slug.";
  return null;
}
