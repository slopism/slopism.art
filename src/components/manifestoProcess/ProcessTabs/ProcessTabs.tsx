import Link from "next/link";
import { cn } from "@/lib/cn";

const TABS = [
  { href: "/manifesto", label: "Text" },
  { href: "/manifesto/seams", label: "Seams" },
  { href: "/manifesto/ballots", label: "Ballots" },
  { href: "/manifesto/strata", label: "Strata" },
  { href: "/manifesto/slopist", label: "Slopist Lab" },
];

type ProcessTabsProps = {
  activeHref: string;
};

export function ProcessTabs({ activeHref }: ProcessTabsProps) {
  return (
    <nav
      aria-label="Manifesto process sections"
      className="flex flex-wrap items-center justify-center gap-2 mt-6"
    >
      {TABS.map((tab) => {
        const active = activeHref === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "inline-flex items-center rounded-full px-4 py-2",
              "font-display text-[0.6875rem] tracking-[0.08em]",
              "transition-colors border",
              active
                ? "text-app-accent border-[rgba(212,168,42,0.35)] bg-[rgba(212,168,42,0.08)]"
                : "text-app-muted border-app-border hover:text-app-accent hover:border-[rgba(212,168,42,0.25)]",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
