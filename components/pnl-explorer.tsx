"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CARD_HEIGHT, CARD_WIDTH, EmptyCard, PnlCardView } from "@/components/pnl-card";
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
  const previewRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [scale, setScale] = useState(640 / CARD_WIDTH);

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
      requestAnimationFrame(() => {
        previewRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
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
    const update = () => setScale(element.clientWidth / CARD_WIDTH);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  async function download(dropImage = false) {
    const node = cardRef.current;
    if (!node) return;
    if (dropImage) setHideImage(true);
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(node, {
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: "#070a08",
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
    <main className="mx-auto flex w-full max-w-[640px] flex-col px-4 py-5">
      <header>
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.04em] text-[#f4f7ef]">
          What did this wallet make?
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#b7c4b4]">
          An EVM address and an OpenSea collection. Buys, sells, and what is still held, marked at the floor.
        </p>
      </header>

      <form
        className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          void load(address, collection);
        }}
      >
        <label className="block">
          <span className="mb-1.5 block font-mono text-[11px] tracking-[0.18em] text-[#93a394]">WALLET</span>
          <input
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="0x…"
            autoComplete="off"
            spellCheck={false}
            className="h-11 w-full rounded-xl border border-[#243028] bg-[#101612] px-3 font-mono text-base text-[#f4f7ef] outline-none placeholder:text-[#5d6b5e]"
          />
        </label>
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

      <div ref={previewRef} className="mt-4 w-full">
        <div ref={frameRef} className="w-full max-w-[640px]">
        <div style={{ height: CARD_HEIGHT * scale }}>
          <div style={{ width: CARD_WIDTH, height: CARD_HEIGHT, transform: `scale(${scale})`, transformOrigin: "top left" }}>
            {card ? (
              <PnlCardView card={card} cardRef={cardRef} hideImage={hideImage} />
            ) : (
              <EmptyCard loading={loading} />
            )}
          </div>
        </div>
        </div>
      </div>

      {card ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void download(false)}
            className="h-10 rounded-xl border border-[#d6ff4a]/50 px-4 text-sm font-semibold text-[#d6ff4a]"
          >
            Download card as PNG
          </button>
          <button
            type="button"
            onClick={() => void copyLink()}
            className="h-10 rounded-xl border border-[#243028] px-4 text-sm text-[#f4f7ef]"
          >
            {copied ? "Link copied" : "Copy share link"}
          </button>
        </div>
      ) : null}

      {card && card.notes.length > 0 ? (
        <section className="mt-8 max-w-3xl" aria-live="polite">
          <h2 className="font-mono text-[12px] tracking-[0.18em] text-[#93a394]">NOTES ON THIS CARD</h2>
          <ul className="mt-3 space-y-2 text-sm leading-6 text-[#b7c4b4]">
            {card.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {card?.partial ? (
        <p className="mt-4 text-sm text-[#d6ff4a]">
          These totals are incomplete. OpenSea had more activity than this request loaded.
        </p>
      ) : null}

      <details className="mt-6 text-sm leading-6 text-[#93a394]">
        <summary className="cursor-pointer text-[#b7c4b4]">How the numbers are calculated</summary>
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
