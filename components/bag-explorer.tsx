"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BagCardView } from "@/components/bag-card";
import { CardActions } from "@/components/card-actions";
import { EmptyCard } from "@/components/pnl-card";
import { ScaledCard, useToday } from "@/components/scaled-card";
import { ToolTabs } from "@/components/tool-tabs";
import { formatUnits } from "@/lib/amount";
import { SITE_URL } from "@/lib/brand";
import { bagCaption } from "@/lib/captions";
import type { BagCard } from "@/lib/load-bag";
import { MAX_WALLETS, parseAddress, parseAddressList, shortAddress } from "@/lib/parse";
import { displayDay } from "@/lib/playbook-codec";
import { busyState, fetchTool } from "@/lib/tool-client";

export function BagExplorer() {
  const [wallets, setWallets] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [card, setCard] = useState<BagCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<{ title: string; detail: string } | null>(null);
  const [hideImage, setHideImage] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const today = useToday();

  const load = useCallback(async (addressValue: string) => {
    const problem = addressProblem(addressValue);
    if (problem) {
      setError(problem);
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
      const parsed = parseAddressList(addressValue).addresses;
      const params = new URLSearchParams();
      for (const wallet of parsed) params.append("address", wallet);
      const result = await fetchTool(`/api/bag?${params.toString()}`, isBagCard, controller.signal);
      if (!result.ok) {
        setError(result.message);
        if (result.rateLimited) setBusy(busyState(result.retryAfter));
        return;
      }
      setCard(result.data);
      const url = new URL(window.location.href);
      url.searchParams.delete("address");
      for (const wallet of parsed) url.searchParams.append("address", wallet);
      window.history.replaceState(null, "", url);
    } catch (fetchError) {
      if (fetchError instanceof DOMException && fetchError.name === "AbortError") return;
      setError("Could not build this card. Try again in a moment.");
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).getAll("address").join(",");
    if (!value) return;
    // The link is the URL, which exists only after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWallets(parseAddressList(value).addresses.slice(0, MAX_WALLETS));
    void load(value);
  }, [load]);

  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-col px-4 py-5">
      <ToolTabs active="bag" />
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-normal text-[#f4f7ef]">What is your bag worth?</h1>
        <p className="mt-2 text-sm leading-6 text-[#b7c4b4]">
          Paste your wallets. Every NFT you hold on Robinhood Chain, grouped by collection and marked at the floor.
        </p>
      </header>

      <form
        className="mt-4 flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const next = commitDraft(draft, wallets);
          setWallets(next);
          setDraft("");
          void load(next.join(","));
        }}
      >
        <label className="block">
          <span className="mb-1.5 block font-mono text-[11px] tracking-[0.18em] text-[#93a394]">
            WALLETS · UP TO {MAX_WALLETS}
          </span>
          {wallets.length > 0 ? (
            <ul className="mb-2 flex flex-wrap gap-2">
              {wallets.map((wallet) => (
                <li key={wallet.toLowerCase()}>
                  <button
                    type="button"
                    onClick={() => setWallets((current) => current.filter((item) => item.toLowerCase() !== wallet.toLowerCase()))}
                    className="rounded-full border border-[#d6ff4a]/40 px-2.5 py-1 font-mono text-[12px] text-[#d6ff4a]"
                  >
                    {shortAddress(wallet)} ×
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <input
            value={draft}
            onChange={(event) => {
              const next = event.target.value;
              if (/[\s,]/.test(next)) {
                setWallets(commitDraft(next, wallets));
                setDraft(trailingDraft(next));
                return;
              }
              setDraft(next);
            }}
            onBlur={() => {
              if (!draft.trim()) return;
              setWallets(commitDraft(draft, wallets));
              setDraft("");
            }}
            placeholder="0x…  paste several, separated by commas or new lines"
            autoComplete="off"
            spellCheck={false}
            className="h-11 w-full rounded-xl border border-[#243028] bg-[#101612] px-3 font-mono text-base text-[#f4f7ef] outline-none placeholder:text-[#5d6b5e]"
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
            <BagCardView card={card} day={today ? displayDay(today) : ""} cardRef={cardRef} hideImage={hideImage} />
          ) : (
            <EmptyCard
              loading={loading}
              title={busy?.title ?? (loading ? "Counting the bag." : "Every wallet. One bag.")}
              detail={busy?.detail ?? (loading ? "Holdings and floors on Robinhood Chain." : "Marked at the floor. No addresses on the card.")}
            />
          )}
        </ScaledCard>
      </div>

      {card ? (
        <CardActions
          cardRef={cardRef}
          renderKey={`${card.updatedAt}:${card.totalEthUnits}:${hideImage}`}
          fileName="robinhood-bag.png"
          caption={bagCaption({
            total: `${formatUnits(BigInt(card.totalEthUnits), "ETH")} ETH`,
            collections: card.collections,
            topBag: card.topBag?.name ?? null,
          })}
          // The X post links to the tool, not to these wallets.
          shareUrl={() => `${SITE_URL}/bag`}
          copyUrl={() => window.location.href}
          copyLabel="Copy link with wallets"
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
          <li>Holdings are the NFTs OpenSea lists for these wallets on Robinhood Chain, grouped by collection.</li>
          <li>Each collection is valued at count times its OpenSea floor. That is a floor value, not what a sale would fetch.</li>
          <li>
            Floors in a dollar stablecoin such as USDG are converted to ETH at the current ETH price. If that price is
            unavailable they are listed apart and kept out of the ETH total.
          </li>
          <li>Collections with no floor are left out. The card shows the top holdings by value.</li>
          <li>Wallet addresses never appear on the card. Share on X links to the tool, not your wallets.</li>
        </ul>
      </details>
    </main>
  );
}

function addressProblem(value: string): string | null {
  const parsed = parseAddressList(value);
  if (parsed.ens) return "Enter 0x addresses. Name resolution isn't available.";
  if (parsed.invalid.length > 0) return "Each wallet needs to be a 0x address with 40 hex characters.";
  if (parsed.addresses.length === 0) return "Enter a wallet address.";
  if (parsed.addresses.length > MAX_WALLETS) return "Enter up to 10 wallet addresses.";
  return null;
}

function commitDraft(draft: string, current: string[]): string[] {
  return parseAddressList([...current, draft].join(",")).addresses.slice(0, MAX_WALLETS);
}

function trailingDraft(value: string): string {
  if (/[\s,]$/.test(value)) return "";
  const tail = value.split(/[\s,]+/).pop() ?? "";
  return parseAddress(tail) ? "" : tail;
}

function isBagCard(body: unknown): body is BagCard {
  return (
    !!body &&
    typeof body === "object" &&
    Array.isArray((body as { holdings?: unknown }).holdings) &&
    typeof (body as { totalEthUnits?: unknown }).totalEthUnits === "string"
  );
}
