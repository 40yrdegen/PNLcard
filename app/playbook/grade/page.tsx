import type { Metadata } from "next";
import { PlaybookGrader } from "@/components/playbook-grader";
import { BRAND } from "@/lib/brand";

const title = `Grade your playbook · ${BRAND}`;
const description = "Playbook vs result. Nailed it, paper handed or rekt.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description },
  twitter: { title, description },
};

export default function GradePage() {
  return <PlaybookGrader />;
}
