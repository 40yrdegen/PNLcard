"use client";

import { useEffect, useRef, useState } from "react";
import { HANDLE } from "@/lib/brand";

export const UNLOCK_KEY = "pnlcard-unlocked";
const FOLLOW_URL = "https://x.com/intent/follow?screen_name=40yrdegen";

type Phase = "idle" | "away" | "ready";

export function readUnlocked(): boolean {
  try {
    return window.localStorage.getItem(UNLOCK_KEY) === "true";
  } catch {
    return false;
  }
}

export function storeUnlocked() {
  window.localStorage.setItem(UNLOCK_KEY, "true");
}

export function FollowGate({ onUnlock }: { onUnlock: () => void }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [blocked, setBlocked] = useState(false);
  const leftRef = useRef(false);

  useEffect(() => {
    if (phase !== "away") return;
    let timer = 0;
    let started = false;
    const markLeft = () => {
      leftRef.current = true;
    };
    const onReturn = () => {
      if (!leftRef.current || document.visibilityState === "hidden" || started) return;
      started = true;
      timer = window.setTimeout(() => setPhase("ready"), 3000);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") markLeft();
      else onReturn();
    };
    window.addEventListener("blur", markLeft);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onReturn);
    return () => {
      window.removeEventListener("blur", markLeft);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onReturn);
      window.clearTimeout(timer);
    };
  }, [phase]);

  function openFollow() {
    leftRef.current = false;
    setBlocked(false);
    const tab = window.open(FOLLOW_URL, "_blank");
    if (!tab) {
      setBlocked(true);
      return;
    }
    tab.opener = null;
    setPhase("away");
  }

  return (
    <section className="mt-4 rounded-2xl border border-[#d6ff4a]/40 bg-[#101612] px-5 py-6 sm:px-6">
      <p className="font-mono text-[11px] tracking-[0.18em] text-[#d6ff4a]">ONE TIME ON THIS DEVICE</p>
      <h2 className="mt-2 font-display text-[1.65rem] leading-tight font-semibold tracking-normal text-[#f4f7ef] sm:text-3xl">
        Follow {HANDLE} to unlock
      </h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-[#b7c4b4]">
        Open the follow page, come back, and the card builder unlocks on this device. Nothing is checked with X.
      </p>
      {phase === "ready" ? (
        <button
          type="button"
          onClick={onUnlock}
          className="mt-5 h-12 w-full rounded-xl bg-[#d6ff4a] text-sm font-semibold tracking-wide text-[#07140a] sm:w-auto sm:px-6"
        >
          Done, unlock
        </button>
      ) : (
        <button
          type="button"
          onClick={openFollow}
          className="mt-5 h-12 w-full rounded-xl bg-[#d6ff4a] text-sm font-semibold tracking-wide text-[#07140a] disabled:opacity-70 sm:w-auto sm:px-6"
          disabled={phase === "away"}
        >
          {phase === "away" ? "Come back to unlock…" : `Follow ${HANDLE}`}
        </button>
      )}
      {blocked ? (
        <p className="mt-3 text-sm text-[#ffb4c0]">Allow the new tab, then follow {HANDLE}.</p>
      ) : null}
    </section>
  );
}
