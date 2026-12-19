"use client";

import type { NewsHeadline } from "@/types/report";
import { useState } from "react";

function timeAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const hours = ms / 3_600_000;
  if (hours < 1) return "just now";
  if (hours < 24) return `${Math.round(hours)}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export function CompanyAboutCard({
  description,
  industry,
  website,
  fullTimeEmployees,
  recentNews,
}: {
  description?: string | null;
  industry?: string | null;
  website?: string | null;
  fullTimeEmployees?: number | null;
  recentNews?: NewsHeadline[];
}) {
  const [expanded, setExpanded] = useState(false);
  const hasDescription = Boolean(description?.trim());
  const hasNews = Boolean(recentNews?.length);
  if (!hasDescription && !hasNews) return null;

  const isLong = (description?.length ?? 0) > 360;
  const shown = expanded || !isLong ? description : `${description!.slice(0, 340).trimEnd()}…`;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5 sm:p-6">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-500">About</h3>

      {hasDescription && (
        <div className="mt-3">
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
            {shown}
          </p>
          {isLong && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-1 text-xs font-medium text-blue-500 hover:text-blue-400"
            >
              {expanded ? "Show less" : "Show more"}
            </button>
          )}
          {(industry || website || fullTimeEmployees) && (
            <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-zinc-500">
              {industry && <span>{industry}</span>}
              {fullTimeEmployees != null && (
                <span>{fullTimeEmployees.toLocaleString()} employees</span>
              )}
              {website && (
                <a
                  href={website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-500 hover:text-blue-400"
                >
                  {website.replace(/^https?:\/\//, "")}
                </a>
              )}
            </p>
          )}
        </div>
      )}

      {hasNews && (
        <div className={hasDescription ? "mt-5 border-t border-slate-200 dark:border-zinc-800 pt-4" : "mt-3"}>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-zinc-500">
            Recent headlines
          </p>
          <ul className="mt-2 space-y-2">
            {recentNews!.map((n, i) => (
              <li key={i} className="text-sm leading-snug">
                <a
                  href={n.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-700 hover:text-blue-500 dark:text-zinc-300 dark:hover:text-blue-400"
                >
                  {n.headline}
                </a>
                <span className="ml-1.5 whitespace-nowrap text-xs text-slate-500 dark:text-zinc-500">
                  {n.source ? `${n.source} · ` : ""}
                  {timeAgo(n.publishedAt)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
