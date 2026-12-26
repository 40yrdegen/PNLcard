import type { Metadata } from "next";
import { PlaybookForm } from "@/components/playbook-form";
import { BRAND } from "@/lib/brand";

const title = `Mint Playbook · ${BRAND}`;
const description = "Post your mint plan before the mint, then grade it with a stamped receipt after. Built by @40yrdegen.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description },
  twitter: { title, description },
};

export default function PlaybookPage() {
  return <PlaybookForm />;
}
