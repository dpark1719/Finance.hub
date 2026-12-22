import type { ReactNode } from "react";

/** Accessible disclosure; works by click, touch and keyboard without JavaScript. */
export function InfoDetails({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <details className={`info-details group ${className}`}>
      <summary className="inline-flex min-h-[32px] cursor-pointer list-none items-center gap-1.5 rounded-md px-1 text-[13px] font-medium text-slate-600 hover:text-blue-700 dark:text-zinc-400 dark:hover:text-blue-300">
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-4 w-4 shrink-0" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M10 9v5M10 6v1"/></svg>
        {label}
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-3 w-3 transition-transform group-open:rotate-180" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>
      </summary>
      <div className="mt-1 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">{children}</div>
    </details>
  );
}
