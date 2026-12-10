import Link from "next/link";
import { HANDLE, HANDLE_URL } from "@/lib/brand";
import { Wordmark } from "@/components/wordmark";

export function SiteHeader() {
  return (
    <header className="border-b border-[#d6ff4a]/20">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4">
        <Link href="/" aria-label="40yrdegen PnL" className="rounded-md">
          <Wordmark mark={30} />
        </Link>
        <a
          href={HANDLE_URL}
          target="_blank"
          rel="noreferrer"
          className="font-mono text-sm text-[#d6ff4a]"
        >
          {HANDLE}
        </a>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-[#d6ff4a]/15">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-4 text-sm text-[#93a394]">
        <a href={HANDLE_URL} target="_blank" rel="noreferrer" className="text-[#f4f7ef]">
          Built by {HANDLE}
        </a>
        <p>Not financial advice</p>
      </div>
    </footer>
  );
}
