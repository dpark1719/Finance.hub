"use client";

import { useSupabaseUser } from "@/lib/hooks/useSupabaseUser";
import { debounce } from "@/lib/debounce";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CardNews } from "@/components/CardNews";
import { CardTransferBadges, CardTransferGuide } from "@/components/CardTransferGuide";
import { CardTagFilter } from "@/components/CardTagFilter";
import { cardTransfer, cardTransferSearchText, availableCardTags, matchesCardTags } from "@/lib/card-transfers";
import { CardBrandIcon } from "@/components/CardBrandIcon";
import {issuerMatchesQuery} from "@/lib/card-brands";
import { CardNetworkLogo } from "@/components/CardNetworkLogo";
import {useRakutenCardOffers} from "@/components/RakutenCardOffers";
import {RAKUTEN_CARD_SOURCE,rakutenOfferForCard} from "@/lib/rakuten-card-offers";
import {referralForCard} from "@/lib/card-referrals";
import { netBonus, type CreditCardDto as CreditCard } from "@/lib/card-offers";
type BizFilter = "all" | "personal" | "business";
type RewardFilter = "all" | "travel" | "cashback";
type SortKey = "net" | "value" | "fee" | "spend";

function parseSpendNumber(s: string): number {
  const m = s.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
  if (!m) return Number.POSITIVE_INFINITY;
  const n = parseFloat(m[0]);
  return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY;
}

export default function CreditCardsPage() {
  const [cards, setCards] = useState<CreditCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user, ready, configured } = useSupabaseUser();
  const [savedCardIds, setSavedCardIds] = useState<Set<string>>(new Set());
  const [sourceDate, setSourceDate] = useState("");
  const [checked, setChecked] = useState("");
  const [refresh, setRefresh] = useState(0);
  const portal=useRakutenCardOffers(refresh);
  const [saveError, setSaveError] = useState(false);
  const bookmarksReady = useRef(false);

  const persistBookmarks = useMemo(
    () =>
      debounce((cardIds: string[]) => {
        void fetch("/api/me/bookmarks", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cardIds }),
        })
          .then((r) => setSaveError(!r.ok))
          .catch(() => setSaveError(true));
      }, 550),
    [],
  );

  useEffect(() => {
    if (!ready || !user || !configured) {
      bookmarksReady.current = false;
      return;
    }
    let cancelled = false;
    void fetch("/api/me/bookmarks")
      .then((r) => r.json())
      .then((d: { savingsIds?: string[]; cardIds?: string[] }) => {
        if (cancelled) return;
        if (!Array.isArray(d.cardIds)) {
          setSaveError(true);
          return;
        }
        setSavedCardIds(new Set(d.cardIds ?? []));
        bookmarksReady.current = true;
      });
    return () => {
      cancelled = true;
    };
  }, [ready, user, configured]);

  const toggleSavedCard = useCallback(
    (id: string) => {
      const sid = String(id);
      setSavedCardIds((prev) => {
        const next = new Set(prev);
        if (next.has(sid)) next.delete(sid);
        else next.add(sid);
        if (bookmarksReady.current && user && configured) {
          persistBookmarks([...next]);
        }
        return next;
      });
    },
    [persistBookmarks, user, configured],
  );

  const [pageTab, setPageTab] = useState<"offers" | "partners">("offers");
  const [q, setQ] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [biz, setBiz] = useState<BizFilter>("all");
  const [reward, setReward] = useState<RewardFilter>("all");
  const [sort, setSort] = useState<SortKey>("net");
  const [maxFee, setMaxFee] = useState<"any" | "0" | "100" | "250" | "500">(
    "any",
  );
  const [maxSpend, setMaxSpend] = useState<
    "any" | "1000" | "3000" | "5000" | "10000"
  >("any");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/credit-cards");
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(
            typeof body.error === "string" ? body.error : "Request failed",
          );
        }
        const data: CreditCard[] = await res.json();
        if (!cancelled) {
          setCards(data);
          setSourceDate(res.headers.get("X-Source-Date") ?? "unknown");
          setChecked(res.headers.get("X-Checked-At") ?? "");
        }
      } catch (e) {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Something went wrong");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    function update() {
      if (!document.hidden) setRefresh((r) => r + 1);
    }
    const timer = setInterval(update, 30 * 60 * 1000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  const outdated =
    !Number.isFinite(Date.parse(sourceDate)) ||
    Date.now() - Date.parse(sourceDate) > 30 * 86400000;
  const today = new Date().toISOString().slice(0, 10);
  const tagOptions = useMemo(() => availableCardTags(cards.filter(card => !card.expires || card.expires >= today)), [cards, today]);
  const filtered = useMemo(() => {
    const list = cards.filter((c) => {
      if (c.expires && c.expires < today) return false;
      if (q.trim()) {
        const qq = q.trim().toLowerCase();
        if (
          !c.name.toLowerCase().includes(qq) &&
          !issuerMatchesQuery(c.issuer,qq,c.name) &&
          !cardTransferSearchText(cardTransfer(c)).includes(qq)
        )
          return false;
      }
      if (!matchesCardTags(cardTransfer(c), selectedTags, c.issuer)) return false;
      if (biz === "personal" && c.isBusinessCard) return false;
      if (biz === "business" && !c.isBusinessCard) return false;
      if (reward === "travel") {
        if (c.cashbackOrTravel === "cashback") return false;
        if (c.cashbackOrTravel === "unknown") return false;
      }
      if (reward === "cashback") {
        if (c.cashbackOrTravel === "travel") return false;
        if (c.cashbackOrTravel === "unknown") return false;
      }
      if (!outdated && maxFee !== "any") {
        const limit = Number(maxFee);
        const fee = c.annualFee ?? Infinity;
        if (fee > limit) return false;
      }
      if (!outdated && maxSpend !== "any") {
        const limit = Number(maxSpend);
        const spend = parseSpendNumber(c.spendRequirement);
        if (spend > limit) return false;
      }
      return true;
    });

    const copy = [...list];
    copy.sort((a, b) => {
      if (outdated) return a.name.localeCompare(b.name);
      if (Boolean(a.linkOnly) !== Boolean(b.linkOnly))
        return a.linkOnly ? 1 : -1;
      if (sort === "net")
        return (netBonus(b) ?? -Infinity) - (netBonus(a) ?? -Infinity);
      if (sort === "value") return b.bonusValue - a.bonusValue;
      if (sort === "fee") {
        const af = (x: CreditCard) =>
          x.annualFee === null ? Number.POSITIVE_INFINITY : x.annualFee;
        return af(a) - af(b);
      }
      return (
        parseSpendNumber(a.spendRequirement) -
        parseSpendNumber(b.spendRequirement)
      );
    });
    return copy;
  }, [cards, q, biz, reward, sort, maxFee, maxSpend, today, outdated, selectedTags]);

  return (
    <main className="mx-auto min-w-0 max-w-6xl px-4 py-10 sm:px-6">
      <header className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
          Credit Card Bonuses
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
          {checked && (
            <span>
              Checked {new Date(checked).toLocaleString()} · Feed revision{" "}
              {sourceDate.slice(0, 10)}
            </span>
          )}
          <button
            className="rounded-lg border px-3 py-2"
            disabled={loading}
            onClick={() => setRefresh((r) => r + 1)}
          >
            Refresh offers
          </button>
        </div>
        {saveError && <p role="alert">Bookmarks could not sync. Try again.</p>}
        {checked && outdated && (
          <p role="alert" className="mt-3 font-semibold">
            This feed is over 30 days old or undated. Only issuer links are
            available until the source refreshes.
          </p>
        )}
      </header>
      <div role="tablist" aria-label="Credit card page sections" className="mb-6 flex gap-2 border-b border-slate-200 pb-3 dark:border-zinc-800">
        {(["offers","partners"] as const).map(tab=><button key={tab} id={`credit-tab-${tab}`} type="button" role="tab" tabIndex={pageTab===tab?0:-1} aria-selected={pageTab===tab} aria-controls={`credit-panel-${tab}`} onClick={()=>setPageTab(tab)} onKeyDown={e=>{
          if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
          e.preventDefault(); const next=e.key==="Home"?"offers":e.key==="End"?"partners":tab==="offers"?"partners":"offers";
          setPageTab(next); document.getElementById(`credit-tab-${next}`)?.focus();
        }} className={`rounded-lg border px-4 py-2 text-sm font-semibold transition ${pageTab===tab?"border-blue-600 bg-blue-700 text-white":"border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"}`}>{tab==="offers"?"Card Offers":"Transfer Partners"}</button>)}
      </div>
      <div role="tabpanel" id="credit-panel-offers" aria-labelledby="credit-tab-offers" hidden={pageTab!=="offers"}>
      <CardNews />

      <section className="mb-8 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/60 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end lg:justify-between">
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-zinc-500">
              Search
            </label>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Card, issuer, Hyatt, Star Alliance…"
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-950/80 px-3 py-2 text-sm text-slate-800 dark:text-zinc-100 placeholder:text-slate-500 dark:placeholder:text-zinc-500 focus:border-slate-400 dark:focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-slate-400 dark:focus:ring-zinc-500"
            />
          </div>
          <CardTagFilter options={tagOptions} selected={selectedTags} onChange={setSelectedTags} />
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-zinc-500">
                Card type
              </span>
              <div className="flex gap-2">
                {(
                  [
                    ["all", "All"],
                    ["personal", "Personal"],
                    ["business", "Business"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setBiz(k)}
                    className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
                      biz === k
                        ? "bg-slate-200 text-slate-900 dark:bg-zinc-100 dark:text-zinc-900"
                        : "bg-slate-100 dark:bg-zinc-800/80 text-slate-700 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-zinc-500">
                Rewards
              </span>
              <div className="flex gap-2">
                {(
                  [
                    ["all", "All"],
                    ["travel", "Travel"],
                    ["cashback", "Cashback"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setReward(k)}
                    className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
                      reward === k
                        ? "bg-slate-200 text-slate-900 dark:bg-zinc-100 dark:text-zinc-900"
                        : "bg-slate-100 dark:bg-zinc-800/80 text-slate-700 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="max-card-fee" className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-zinc-500">
                Max fee
              </label>
              <select
                id="max-card-fee" aria-label="Maximum annual fee"
                disabled={outdated}
                value={maxFee}
                onChange={(e) => setMaxFee(e.target.value as typeof maxFee)}
                className="w-24 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-950/80 px-3 py-2 text-sm text-slate-800 dark:text-zinc-100 focus:border-slate-400 dark:focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-slate-400 dark:focus:ring-zinc-500"
              >
                <option value="any">Any</option>
                <option value="0">$0</option>
                <option value="100">$100</option>
                <option value="250">$250</option>
                <option value="500">$500</option>
              </select>
            </div>
            <div>
              <label htmlFor="max-card-spend" title="Maximum required spending for the bonus" className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-zinc-500">
                Max spend
              </label>
              <select
                id="max-card-spend" aria-label="Maximum required bonus spend"
                disabled={outdated}
                value={maxSpend}
                onChange={(e) => setMaxSpend(e.target.value as typeof maxSpend)}
                className="w-28 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-950/80 px-3 py-2 text-sm text-slate-800 dark:text-zinc-100 focus:border-slate-400 dark:focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-slate-400 dark:focus:ring-zinc-500"
              >
                <option value="any">Any</option>
                <option value="1000">$1,000</option>
                <option value="3000">$3,000</option>
                <option value="5000">$5,000</option>
                <option value="10000">$10,000</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-zinc-500">
                Sort
              </label>
              <select
                disabled={outdated}
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                className="rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-950/80 px-3 py-2 text-sm text-slate-800 dark:text-zinc-100 focus:border-slate-400 dark:focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-slate-400 dark:focus:ring-zinc-500"
              >
                <option value="net">Bonus less first-year fee</option>
                <option value="value">Gross bonus estimate</option>
                <option value="fee">Lowest Fee</option>
                <option value="spend">Lowest Spend</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {loading && (
        <p className="text-sm text-slate-500 dark:text-zinc-500">
          Loading credit card offers…
        </p>
      )}
      {error && !loading && <p className="text-sm text-red-700 dark:text-red-400">{error}</p>}

      {!loading && !error && (
        <p role="status" className="mb-4 text-sm">
          {filtered.length
            ? filtered.length + " cards"
            : "No cards match. Try removing a filter."}
          {!!filtered.length &&
            !outdated &&
            " · " +
              filtered.filter((c) => c.linkOnly).length +
              " issuer-only links"}
        </p>
      )}
      {!loading && !error && (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => {
            const net = netBonus(c);
            const referral=referralForCard(c);
            const rakuten=rakutenOfferForCard(portal.offers,c);
            const noFee = !outdated && c.annualFee === 0;
            return (
              <li
                key={c.id}
                className="flex flex-col rounded-2xl border border-slate-200 dark:border-zinc-800 p-5 shadow-sm transition hover:border-slate-300 dark:border-zinc-700"
                style={{ backgroundColor: "var(--card)" }}
              >
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  {user && configured && (
                    <button
                      type="button"
                      onClick={() => toggleSavedCard(c.id)}
                      className={`shrink-0 rounded-md p-1 text-lg leading-none ${
                        savedCardIds.has(String(c.id))
                          ? "text-amber-400"
                          : "text-slate-400 dark:text-zinc-600"
                      }`}
                      aria-label={
                        savedCardIds.has(String(c.id))
                          ? "Remove from saved"
                          : "Save card"
                      }
                      title={savedCardIds.has(String(c.id)) ? "Saved" : "Save"}
                    >
                      {savedCardIds.has(String(c.id)) ? "★" : "☆"}
                    </button>
                  )}
                  <span
                    className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  >
                    <CardBrandIcon label={c.issuer}/><span className="truncate">{c.issuer}</span>
                  </span>
                  {noFee && (
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 ring-1 ring-emerald-700/50">
                      No Fee
                    </span>
                  )}
                </div>
                <h2 className="text-lg font-semibold leading-snug text-slate-900 dark:text-white">
                  {c.name}
                </h2>
                <CardTransferBadges transfer={cardTransfer(c)} />
                {!outdated && c.linkOnly && (
                  <p className="mt-3 text-sm">{c.linkOnly}</p>
                )}
                {!outdated && !c.linkOnly && (
                  <>
                    <p className="mt-3 text-3xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {c.bonusValue > 0
                        ? "$" +
                          c.bonusValue.toLocaleString("en-US", {
                            maximumFractionDigits: 0,
                          })
                        : "Non-cash bonus"}{" "}
                      <span className="ml-1 text-sm font-normal text-slate-500 dark:text-zinc-500">
                        {c.bonusValue > 0 &&
                          (c.pointValue
                            ? "at " + c.pointValue + "¢/pt"
                            : "face value")}
                      </span>
                    </p>
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                      {c.bonusDescription}
                      {net != null && (
                        <strong className="mt-2 block">
                          {net.toLocaleString("en-US", {
                            style: "currency",
                            currency: "USD",
                            maximumFractionDigits: 0,
                          })}{" "}
                          after first-year fee
                        </strong>
                      )}
                    </p>
                    <dl className="mt-4 space-y-2 border-t border-slate-200 dark:border-zinc-800 pt-4 text-sm">
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500 dark:text-zinc-500">
                          Annual fee
                        </dt>
                        <dd className="text-right text-slate-800 dark:text-zinc-200">
                          {c.annualFee === null
                            ? "—"
                            : `$${c.annualFee.toLocaleString("en-US")}`}
                          {c.feeWaived ? " · first year waived" : ""}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500 dark:text-zinc-500">
                          Spend requirement
                        </dt>
                        <dd className="text-right text-slate-800 dark:text-zinc-200">
                          {c.spendRequirement}
                        </dd>
                      </div>
                      {c.spendTimeframe !== "—" && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500 dark:text-zinc-500">
                            Timeframe
                          </dt>
                          <dd className="text-right text-slate-800 dark:text-zinc-200">
                            {c.spendTimeframe}
                          </dd>
                        </div>
                      )}
                    </dl>
                    <p className="mt-3 text-xs">
                      {c.expires
                        ? "Listed through " + c.expires
                        : "Undated offer · verify with issuer"}
                    </p>
                  </>
                )}
                <a
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 text-sm font-semibold text-blue-700 underline dark:text-blue-300"
                >
                  Check issuer terms ↗
                </a>
                <div className="mt-4 border-t border-slate-200 pt-3 dark:border-zinc-800">
                  {rakuten&&<div className="mb-2 rounded-lg border border-emerald-200 p-2 text-xs dark:border-emerald-900"><p className="font-semibold text-emerald-700 dark:text-emerald-400"><span className="inline-flex items-center gap-1"><CardBrandIcon label="Rakuten" size={14}/>Rakuten</span> application reward: {rakuten.upTo?"up to ":""}{rakuten.amount.toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0})}</p><p className="mt-1">Extra for eligible approved applicants, subject to tracked application and offer terms. {portal.live?"Public listing":"Dated snapshot"} · <a href={rakuten.url} target="_blank" rel="noreferrer" className="underline text-blue-700 dark:text-blue-300">Check portal ↗</a></p></div>}
                  <div className="flex items-end justify-between gap-3">
                    <div className="min-w-0 text-xs"><p className="font-medium">Refer-a-friend bonus</p>{referral?<><p className="mt-1 font-semibold">{referral.amount}{referral.cap&&<span className="font-normal text-slate-500"> · cap {referral.cap}</span>}</p><p className="mt-1 text-slate-500">{referral.note} <a href={referral.url} target="_blank" rel="noreferrer" className="underline">Terms ↗</a></p></>:<p className="mt-1 text-slate-500">No verified public amount</p>}</div>
                    <CardNetworkLogo network={c.network}/>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!loading && !error && filtered.length === 0 && (
        <p className="text-sm text-slate-500 dark:text-zinc-500">
          No cards match your filters.
        </p>
      )}
      <details className="mt-8 rounded-xl border border-slate-200 p-3 text-xs text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
        <summary className="cursor-pointer font-medium">Offer sources & valuation method</summary>
        <p className="mt-2">Source: <a href="https://github.com/andenacitelli/credit-card-bonuses-api" target="_blank" rel="noreferrer" className="underline">Community feed</a>. {cards.length>0&&<span>{cards.filter(c=>!c.expires).length} of {cards.length} offers have no published expiration. </span>}Verify issuer terms; the default sort subtracts the first-year fee.<br /> Values depend on redemption; unpriced points default to 1¢ each.</p>
        <p className="mt-2"><a href={RAKUTEN_CARD_SOURCE} target="_blank" rel="noreferrer" className="underline">Rakuten application rewards</a> · {portal.live?"Checked ":"Snapshot "}{new Date(portal.checkedAt).toLocaleDateString()}{portal.failed?" (live listing unavailable)":""}. Portal and referral rewards may not stack.</p>
      </details>
      </div>
      <div role="tabpanel" id="credit-panel-partners" aria-labelledby="credit-tab-partners" hidden={pageTab!=="partners"}>
        <CardTransferGuide cards={cards} />
      </div>
    </main>
  );
}
