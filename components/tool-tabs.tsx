import Link from "next/link";

export type ToolKey = "pnl" | "playbook" | "mover" | "bag";

const TOOLS: { key: ToolKey; href: string; label: string }[] = [
  { key: "pnl", href: "/", label: "PnL card" },
  { key: "playbook", href: "/playbook", label: "Mint Playbook" },
  { key: "mover", href: "/mover", label: "Floor Mover" },
  { key: "bag", href: "/bag", label: "Robinhood Bag" },
];

export function ToolTabs({ active }: { active: ToolKey }) {
  return (
    <nav aria-label="Tools" className="mb-5">
      <ul className="flex flex-wrap gap-2">
        {TOOLS.map((tool) => {
          const current = tool.key === active;
          return (
            <li key={tool.key}>
              <Link
                href={tool.href}
                aria-current={current ? "page" : undefined}
                className={
                  current
                    ? "inline-flex h-9 items-center rounded-full bg-[#d6ff4a] px-4 text-sm font-semibold text-[#07140a]"
                    : "inline-flex h-9 items-center rounded-full border border-[#243028] px-4 text-sm text-[#b7c4b4] hover:text-[#f4f7ef]"
                }
              >
                {tool.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
