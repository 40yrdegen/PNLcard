"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CARD_HEIGHT, CARD_WIDTH } from "@/components/card-frame";
import { todayIso } from "@/lib/playbook-codec";

/** Shows a full size 1200 x 675 card scaled to the width of its container. */
export function ScaledCard({ children }: { children: ReactNode }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(640 / CARD_WIDTH);

  useEffect(() => {
    const element = frameRef.current;
    if (!element) return;
    const update = () => setScale(element.clientWidth / CARD_WIDTH);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={frameRef} className="w-full max-w-[640px]">
      <div style={{ height: CARD_HEIGHT * scale }}>
        <div style={{ width: CARD_WIDTH, height: CARD_HEIGHT, transform: `scale(${scale})`, transformOrigin: "top left" }}>
          {children}
        </div>
      </div>
    </div>
  );
}

function noopSubscribe() {
  return () => {};
}

/** Today as YYYY-MM-DD in the visitor's time zone. Empty during prerender. */
export function useToday(): string {
  return useSyncExternalStore(noopSubscribe, todayIso, () => "");
}
