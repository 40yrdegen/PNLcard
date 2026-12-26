import type { Metadata } from "next";
import { MoverExplorer } from "@/components/mover-explorer";
import { BRAND } from "@/lib/brand";

const title = `Floor Mover · ${BRAND}`;
const description = "Live floor, 24h move from sales and listings to 2x for any OpenSea collection. Built by @40yrdegen.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description },
  twitter: { title, description },
};

export default function MoverPage() {
  return <MoverExplorer />;
}
