"use client";

import { useEffect, useRef, useState } from "react";
import { CardBrandIcon } from "@/components/CardBrandIcon";
import {issuerMatchesQuery} from "@/lib/card-brands";
import { CARD_TAG_GROUPS, type CardTagOption } from "@/lib/card-transfers";

export function CardTagFilter({ options, selected, onChange }: {
  options: CardTagOption[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) {
      if (e.target instanceof Node && !root.current?.contains(e.target)) setOpen(false);
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const visible = options.filter(t => t.label.toLowerCase().includes(query.trim().toLowerCase()) || (t.group === "Card issuers" && issuerMatchesQuery(t.label,query)));
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id]);
  return (
    <div ref={root} className="relative w-full shrink-0 sm:w-52">
      <label htmlFor="card-tags-trigger" className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-zinc-500">Tags</label>
      <button type="button" id="card-tags-trigger" ref={trigger} aria-expanded={open} aria-controls="card-tags-dropdown" onClick={() => setOpen(v => !v)} className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-300 bg-slate-100 px-3 py-2 text-left text-sm text-slate-800 dark:border-zinc-700 dark:bg-zinc-950/80 dark:text-zinc-100">
        <span className="truncate">{selected.length ? `${selected.length} selected` : "All tags"}</span><span aria-hidden="true" className="text-xs text-slate-500">{open ? "▴" : "▾"}</span>
      </button>
      {open && <div id="card-tags-dropdown" className="absolute right-0 z-40 mt-2 w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 shadow-xl dark:border-zinc-700 dark:bg-zinc-900 sm:w-80">
        <div className="flex items-center justify-between gap-2">
          <input type="search" aria-label="Search tags" placeholder="Find a tag…" value={query} onChange={e => setQuery(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
          <button type="button" onClick={() => onChange([])} disabled={!selected.length} className="shrink-0 text-xs font-medium text-blue-700 disabled:opacity-40 dark:text-blue-300">Clear all</button>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">Match any selected issuer and eligibility type; all other selected tags must match.</p>
        <div className="mt-3 max-h-72 space-y-3 overflow-y-auto pr-1">
          {CARD_TAG_GROUPS.map(group => {
            const items = visible.filter(t => t.group === group);
            return items.length ? <fieldset key={group}>
              <legend className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">{group}</legend>
              {items.map(t => <label key={t.id} className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 text-sm hover:bg-slate-100 dark:hover:bg-zinc-800">
                <input type="checkbox" checked={selected.includes(t.id)} onChange={() => toggle(t.id)} className="h-4 w-4 shrink-0 accent-blue-600" /><CardBrandIcon label={t.label.replace(" (BoA)","")} size={16}/><span>{t.label}</span>
              </label>)}
            </fieldset> : null;
          })}
          {!visible.length && <p className="py-3 text-sm text-slate-500">No matching tags.</p>}
        </div>
        <div className="mt-3 flex justify-end border-t border-slate-200 pt-2 dark:border-zinc-700">
          <button type="button" onClick={() => {setOpen(false);trigger.current?.focus();}} className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white">Done</button>
        </div>
      </div>}
    </div>
  );
}
