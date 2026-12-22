// Local, read-only smoke test. Inventory is opt-in because it uses a provider quota.
import assert from "node:assert/strict";
const origin = new URL(process.env.REVIEW_URL || "http://127.0.0.1:3001");
if (!["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname))
  throw Error("Use a loopback URL");
const day = 86_400_000;
const age = (iso) => (Date.now() - Date.parse(iso)) / day;
async function check(path, validate) {
  try {
    const response = await fetch(new URL("/api/" + path, origin), {
      signal: AbortSignal.timeout(25_000),
      redirect: "error",
    });
    assert(response.ok, "HTTP " + response.status);
    const summary = validate(await response.json(), response.headers);
    console.log("PASS", path.split("?")[0], summary);
  } catch (e) {
    console.error("FAIL", path.split("?")[0], e.message);
    process.exitCode = 1;
  }
}
await check("credit-cards", (cards, headers) => {
  const date = headers.get("x-source-date");
  assert(age(date) >= 0 && age(date) <= 30, "Feed revision unknown or expired");
  assert(age(headers.get("x-checked-at")) < 1 / 24, "Check is old");
  const today = new Date().toISOString().slice(0, 10);
  assert(
    cards.length > 0 && new Set(cards.map((c) => c.id)).size === cards.length,
    "No cards or duplicate IDs",
  );
  assert(
    cards.every(
      (c) => c.url.startsWith("https://") && (!c.expires || c.expires >= today),
    ),
    "Invalid URL or expired offer",
  );
  return [
    date.slice(0, 10),
    cards.length + " cards",
    cards.filter((c) => !c.expires).length + " undated",
    cards.filter((c) => c.linkOnly).length + " links only",
  ].join(" · ");
});
for (const [from, to] of [
  ["USD", "JPY"],
  ["USD", "KRW"],
  ["KRW", "JPY"],
]) {
  await check("fx?from=" + from + "&to=" + to + "&range=5y", ({ history }) => {
    const date = history.dates.at(-1);
    const values = history.rates[to];
    assert(
      age(date) >= -1 &&
        age(date) <= 5 &&
        history.dates.length >= 621 &&
        values.length === history.dates.length &&
        values.at(-1) > 0,
      "Stale or incomplete rates",
    );
    return (
      from + "/" + to + " " + date + " · " + values.length + " observations"
    );
  });
}
if (process.argv.includes("--inventory")) {
  await check(
    "car-listings?make=Honda&model=Civic&zip=53703&condition=used&fuel=any&yearMin=2018&yearMax=2024&priceMin=5000&priceMax=25000&maxMiles=100000&radiusMiles=50",
    (data) => {
      assert(
        age(data.checkedAt) <= 15 / 1440 &&
          data.listings.every(
            (x) =>
              x.make === "Honda" &&
              x.model === "Civic" &&
              x.year >= 2018 &&
              x.year <= 2024 &&
              x.price >= 5000 &&
              x.price <= 25000 &&
              x.miles >= 0 &&
              x.miles <= 100000 &&
              x.dist >= 0 &&
              x.dist <= 50 &&
              age(x.seen) >= -1 / 1440 &&
              age(x.seen) <= 3 &&
              x.url.startsWith("https://"),
          ),
        "Stale or ineligible vehicle",
      );
      return (
        data.listings.length +
        " of " +
        data.examined +
        " records match" +
        (data.listings.length ? "" : " (check coverage)")
      );
    },
  );
}
