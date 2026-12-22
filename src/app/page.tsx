"use client";

import Link from "next/link";
import type { ReactNode } from "react";

type Section = {
  href: string;
  title: string;
  description: string;
  icon: ReactNode;
};

function IconWrap({ children }: { children: ReactNode }) {
  return (
    <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-blue-50 text-[var(--accent)] dark:bg-blue-950/40">
      {children}
    </div>
  );
}

const icons = {
  chart: (
    <svg
      className="h-8 w-8"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M3 3v18h18" />
      <path d="M7 16l4-4 4 4 6-7" />
    </svg>
  ),
  building: (
    <svg
      className="h-8 w-8"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18" />
      <path d="M6 12h4" />
      <path d="M14 9h4" />
      <path d="M14 13h4" />
      <path d="M14 17h4" />
      <path d="M10 22v-4a2 2 0 0 1 2-2h0a2 2 0 0 1 2 2v4" />
    </svg>
  ),
  exchange: (
    <svg
      className="h-8 w-8"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M7 16V4m0 0L4 7m3-3 3 3" />
      <path d="M17 8v12m0 0 3-3m-3 3-3-3" />
    </svg>
  ),
  percent: (
    <svg
      className="h-8 w-8"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="7.5" cy="7.5" r="1.5" />
      <circle cx="16.5" cy="16.5" r="1.5" />
      <path d="M21 3 3 21" />
    </svg>
  ),
  piggy: (
    <svg
      className="h-8 w-8"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 2v20" />
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </svg>
  ),
  card: (
    <svg
      className="h-8 w-8"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20" />
    </svg>
  ),
  trending: (
    <svg
      className="h-8 w-8"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M22 7l-8.5 8.5-5-5L2 17" />
      <path d="M16 7h6v6" />
    </svg>
  ),
  probability: (
    <svg
      className="h-8 w-8"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 2v20" />
      <path d="M2 12h20" />
    </svg>
  ),
  calculator: (
    <svg
      className="h-8 w-8"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <path d="M8 6h8" />
      <path d="M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01M8 18h6" />
    </svg>
  ),
};

const sections: Section[] = [
  {
    href: "/stocks",
    title: "Stocks",
    description: "Compare fundamentals, risk and evidence behind each rating",
    icon: icons.chart,
  },
  {
    href: "/lifestyle",
    title: "Lifestyle Calculator",
    description: "Compare monthly budgets, taxes and rent across 1,300+ cities",
    icon: icons.building,
  },
  {
    href: "/fx",
    title: "Currency Exchange",
    description: "Daily exchange rates, conversion and a tested monthly outlook",
    icon: icons.exchange,
  },
  {
    href: "/rates",
    title: "Interest Rates",
    description: "US rates, Japan and Korea proxies, and yield history",
    icon: icons.percent,
  },
  {
    href: "/savings",
    title: "Savings Accounts",
    description: "Dated sample of savings rates and fees",
    icon: icons.piggy,
  },
  {
    href: "/credit-cards",
    title: "Credit Cards",
    description: "Compare sign-up bonuses and find the best card",
    icon: icons.card,
  },
  {
    href: "/flows",
    title: "Asset Classes",
    description: "Compare price returns across commodities, indices and more",
    icon: icons.trending,
  },
  {
    href: "/polymarket",
    title: "Market probabilities",
    description: "Top Polymarket markets by volume with implied odds",
    icon: icons.probability,
  },
  {
    href: "/calculators",
    title: "Calculators",
    description: "Car inventory, loans, compound growth, FIRE and debt payoff",
    icon: icons.calculator,
  },
];

const groups = [
  { label: "Markets", items: ["/stocks", "/flows", "/rates", "/polymarket"] },
  { label: "Personal finance", items: ["/credit-cards", "/savings", "/fx", "/lifestyle"] },
  { label: "Planning tools", items: ["/calculators"] },
];

export default function Home() {
  return (
    <main className="mx-auto min-h-screen min-w-0 max-w-6xl px-4 py-10 sm:px-6">
      <header className="mb-10">
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-blue-700 dark:text-blue-300">Finance.hub</p>
        <h1 className="text-4xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-5xl">Your finance dashboard</h1>
        <p className="mt-3 text-base text-[var(--muted)]">Research markets, compare costs and plan smarter.</p>
      </header>
      <div className="space-y-9">
        {groups.map(group => <section key={group.label}>
          <h2 className="mb-3 text-lg font-semibold tracking-tight">{group.label}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {group.items.map(href => {
              const item = sections.find(s => s.href === href)!;
              return <Link key={href} href={href} className="group relative rounded-2xl border border-slate-200 bg-[var(--card)] p-5 shadow-sm transition hover:border-blue-300 hover:shadow-md dark:border-zinc-800 dark:hover:border-blue-800">
                <IconWrap>{item.icon}</IconWrap>
                <span className="absolute right-4 top-4 text-lg text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-blue-600" aria-hidden="true">↗</span>
                <h3 className="text-base font-semibold">{item.title}</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">{item.description}</p>
              </Link>;
            })}
          </div>
        </section>)}
      </div>
      <footer className="mt-12 border-t border-slate-200 pt-5 text-xs text-slate-500 dark:border-zinc-800 dark:text-zinc-400">Planning and research tools · Not financial advice</footer>
    </main>
  );
}
