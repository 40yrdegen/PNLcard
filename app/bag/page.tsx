import type { Metadata } from "next";
import { BagExplorer } from "@/components/bag-explorer";
import { BRAND } from "@/lib/brand";

const title = `Robinhood Bag · ${BRAND}`;
const description = "Every NFT across your wallets on Robinhood Chain, marked at the floor on one card. Built by @40yrdegen.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description },
  twitter: { title, description },
};

export default function BagPage() {
  return <BagExplorer />;
}
