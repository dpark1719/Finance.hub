# finance.hub

Personal finance command center built with Next.js. It brings market data, macro indicators, comparisons, and planning calculators into one responsive web app. The product is informational and educational; it is not financial advice.

## What it includes

- Stock report cards, price charts, S&P 500/KOSPI heat maps, and watchlists
- Cost-of-living and lifestyle affordability comparisons across 1,349 cities in USD
- Foreign-exchange rates, historical FX scenarios, policy rates and interbank proxies, savings, and credit-card comparisons
- Price momentum charts and high-volume prediction-market probabilities
- Compound-interest, mortgage, FIRE, debt-payoff and car calculators with used dealer inventory
- Optional Supabase sign-in for saved preferences, watchlists, and scenarios

## Architecture

```mermaid
flowchart LR
    U[Browser] --> UI[Next.js 15 App Router<br/>React 19 + Tailwind]
    UI --> RH[Next.js route handlers]
    RH --> MD[Market and macro data<br/>Finnhub + public sources]
    RH --> SB[(Supabase<br/>Auth + Postgres/RLS)]
    UI --> CH[Recharts visualizations]
    GEN[Dataset generators] --> DATA[Generated S&P 500,<br/>KOSPI and city data]
    DATA --> UI
```

The UI and API live in one Next.js application. Pages are in `src/app`, reusable UI in `src/components`, server/data helpers in `src/lib`, and the Supabase schema in `supabase/migrations`. Authenticated `/api/me/*` handlers keep each user's saved data isolated through Supabase Row Level Security.

## Hardware and software

No specialized hardware is required.

| Use | Requirement |
| --- | --- |
| Development | Any current macOS, Windows, or Linux computer; 8 GB RAM recommended |
| Runtime | Node.js 22.12+ and npm |
| Client | A modern desktop or mobile browser |
| External services | Finnhub account for stock reports; Supabase project for sign-in and saved data |

## Local setup

```bash
git clone https://github.com/dpark1719/Finance.hub.git
cd Finance.hub
npm ci
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3001](http://localhost:3001). Add the following values to `.env.local` as needed:

```dotenv
FINNHUB_API_KEY=
FRED_API_KEY=
MARKETCHECK_API_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

Finnhub enables stock reports, FRED supplies macro data and MarketCheck enables dealer search. Keep server keys private. For account features, review the migrations in `supabase/migrations` in order in a disposable environment. Grade history requires the additional snapshot migration, a server-only service role key and the cron secret. The optional `setup:hooks` command enables automatic pushing and should stay off for local reviews.

## Verification

Run from a checkout of this branch using the lockfile.

```bash
npm ci
npm test
npm run lint
npm run build
```

With the server running, use `npm run check:feeds` for card and FX data. Append `-- --inventory` to make one sample dealer search, which may consume provider quota. The default origin is http://127.0.0.1:3001. Set `REVIEW_URL` to use another loopback port. This is an on-demand test. A pass only checks data shape, dates and filters. Confirm card terms and inventory at the issuer or dealer.

## Data maintenance

- Run `npm run generate:sp500` when index membership changes. Review the ticker diff before committing. Review KOSPI coverage separately.
- The cost catalog models 2026 cars. Refresh model years, pricing, insurance, energy and fuel assumptions before changing that base year. Dealer inventory is independent.
- Review the single-filer tax schedule annually and review cost benchmarks whenever new figures become available. Unmodeled states are flagged. International comparisons assume 30% tax.
- Card source age refers to the export revision. Check the conflict rules in `src/lib/card-offers.ts` against issuer offers. The interface suppresses prices and rankings when the source exceeds 30 days or has no revision.
- Grade comparisons use fixed thresholds unless a fresh, sufficiently large peer sample is in memory. Avoid mixing grades across methodology versions when analyzing history.

## Project map

```text
src/app/            Pages and JSON route handlers
src/components/     Shared interface and chart components
src/lib/            Data clients, calculations, auth, and report builders
scripts/            Dataset generation utilities
supabase/            Local config and database migrations
```

See [`LLM_PROJECT_CONTEXT.md`](LLM_PROJECT_CONTEXT.md) for a compact, AI-friendly product and codebase briefing.

### Local review health checks

`npm run check:preview` verifies the ten main public routes and sample stock, chart,
FX-independent budget, rates, savings, sentiment, momentum and market-listing APIs.
Run `npm run check:feeds` alongside it for dated currency/card feed checks; use
`-- --inventory` only when intending to consume one inventory search. Both restrict
checks to a loopback preview via `REVIEW_URL`. Authenticated account flows and
snapshot writes require a separately configured test account/database, not production
credentials. The grade endpoint excludes older, unversioned grade methods and
non-overlapping forward price windows are used; this is not a benchmark-adjusted or
validated prediction model. The car comparison requires three other same-trim,
similar-year and similar-mileage search matches; not an appraisal. The card budget
filter uses normal eligible spend over the offer window, not a credit recommendation.

After a Mac restart, run `npm run review:preview` from the review checkout to serve
the previously built local site on port 34272. Run `npm run build` first after editing.
