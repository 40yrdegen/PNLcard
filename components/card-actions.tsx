"use client";

import { useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { CARD_HEIGHT, CARD_WIDTH } from "@/components/card-frame";
import { COLOR } from "@/lib/brand";
import { xIntentUrl } from "@/lib/captions";

type Props = {
  cardRef: RefObject<HTMLDivElement | null>;
  /** Changes whenever the card content changes, so a cached PNG is never stale. */
  renderKey: string;
  fileName: string;
  caption: string;
  /** Link used in the X caption and the native share sheet. */
  shareUrl: () => string;
  /** Link the copy button puts on the clipboard. Defaults to shareUrl. */
  copyUrl?: () => string;
  copyLabel?: string;
  /** Lets the card drop its thumbnail when a cross origin image blocks the export. */
  onHideImage?: (hide: boolean) => void;
  onError: (message: string) => void;
  /** Called before any export or share, for example to save the card. */
  onAction?: () => void;
};

export function CardActions({
  cardRef,
  renderKey,
  fileName,
  caption,
  shareUrl,
  copyUrl,
  copyLabel = "Copy share link",
  onHideImage,
  onError,
  onAction,
}: Props) {
  const [copiedImage, setCopiedImage] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const cache = useRef<{ key: string; blob: Blob } | null>(null);
  const canShareFiles = useSyncExternalStore(noopSubscribe, fileShareSupported, () => false);

  async function renderPng(dropImage = false): Promise<string | null> {
    const node = cardRef.current;
    if (!node) return null;
    if (dropImage) onHideImage?.(true);
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    try {
      const { toPng } = await import("html-to-image");
      return await toPng(node, {
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: COLOR.ink,
        style: { transform: "none", margin: "0" },
      });
    } catch {
      if (!dropImage && onHideImage) return renderPng(true);
      return null;
    } finally {
      onHideImage?.(false);
    }
  }

  async function renderBlob(): Promise<Blob> {
    if (cache.current?.key === renderKey) return cache.current.blob;
    const dataUrl = await renderPng();
    if (!dataUrl) throw new Error("render failed");
    const blob = await (await fetch(dataUrl)).blob();
    cache.current = { key: renderKey, blob };
    return blob;
  }

  async function download() {
    onAction?.();
    try {
      const blob = await renderBlob();
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = fileName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch {
      onError("Could not export the PNG. Try again.");
    }
  }

  async function copyImage() {
    onAction?.();
    try {
      // Safari requires the ClipboardItem to be created synchronously with a
      // promise for the blob, so the render happens inside the promise.
      await navigator.clipboard.write([new ClipboardItem({ "image/png": renderBlob() })]);
      setCopiedImage(true);
      window.setTimeout(() => setCopiedImage(false), 2000);
    } catch {
      onError("Could not copy the image. Download it instead.");
    }
  }

  async function copyLink() {
    onAction?.();
    try {
      await navigator.clipboard.writeText((copyUrl ?? shareUrl)());
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onError("Could not copy the link.");
    }
  }

  function shareOnX() {
    onAction?.();
    window.open(xIntentUrl(caption, shareUrl()), "_blank", "noopener,noreferrer");
  }

  async function shareNative() {
    onAction?.();
    try {
      const blob = await renderBlob();
      const file = new File([blob], fileName, { type: "image/png" });
      await navigator.share({ files: [file], text: `${caption} ${shareUrl()}` });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        // The render took long enough that the browser dropped the tap. The PNG is cached now.
        onError("The image is ready. Tap Share again.");
        return;
      }
      onError("Could not open the share sheet. Download the image instead.");
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => void copyImage()}
        className="h-10 rounded-xl bg-[#d6ff4a] px-4 text-sm font-semibold text-[#07140a]"
      >
        {copiedImage ? "Image copied" : "Copy image"}
      </button>
      <button
        type="button"
        onClick={shareOnX}
        className="h-10 rounded-xl border border-[#d6ff4a]/50 px-4 text-sm font-semibold text-[#d6ff4a]"
      >
        Share on X
      </button>
      {canShareFiles ? (
        <button
          type="button"
          onClick={() => void shareNative()}
          className="h-10 rounded-xl border border-[#d6ff4a]/50 px-4 text-sm font-semibold text-[#d6ff4a]"
        >
          Share image
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => void download()}
        className="h-10 rounded-xl border border-[#d6ff4a]/50 px-4 text-sm font-semibold text-[#d6ff4a]"
      >
        Download card as PNG
      </button>
      <button
        type="button"
        onClick={() => void copyLink()}
        className="h-10 rounded-xl border border-[#243028] px-4 text-sm text-[#f4f7ef]"
      >
        {copiedLink ? "Link copied" : copyLabel}
      </button>
      <p className="w-full text-xs leading-5 text-[#93a394]">
        Share on X opens the post with the caption and link. Copy or download the image first, then attach it.
      </p>
    </div>
  );
}

function noopSubscribe() {
  return () => {};
}

let fileShareCache: boolean | null = null;

function fileShareSupported(): boolean {
  if (fileShareCache != null) return fileShareCache;
  try {
    fileShareCache =
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [new File([new Uint8Array(1)], "card.png", { type: "image/png" })] });
  } catch {
    fileShareCache = false;
  }
  return fileShareCache;
}
