import { HUD_RENTS } from "./hud-rents";
import { describe, it, expect } from "vitest";
import { planBudget } from "./budget-plan";
import {
  computeBudget,
  CITIES,
  INCOME_LEVELS,
  stateCovered,
  computeTaxes,
} from "./lifestyle-data";
import { cardOffers } from "./card-offers";
import { outlook } from "./fx-outlook";
import { qualifyListings, parseSearch } from "./marketcheck";
import { computeCompositeScore } from "./composite-score";
import { percentileRank } from "./sector-grading";
import { monthsToFire, simulateDebt } from "./calculator-math";
import type { MetricBlock } from "@/types/report";
import { listingPriceSearchBand } from "./car-marketplace-links";

describe("Geographic comparisons", () => {
  const dallas = computeBudget(
    CITIES.find((x) => x.id === "dallas")!,
    100000,
    1,
  );
  it("calculates the Dallas 2026 single filer case and balances the allocation", () => {
    expect(dallas.taxes.federalTax).toBeCloseTo(13170);
    expect(dallas.monthlyNet).toBe(6598);
    expect(dallas.savingsCapacity).toBe(1889);
    expect(planBudget(dallas, { rent: 7500 })).toMatchObject({
      shortfall: 2193,
      savingsCapacity: 0,
      lifestyleTier: "struggling",
    });
    expect(planBudget(dallas, { discretionary: 1000 }).savingsCapacity).toBe(
      2778,
    );
  });
  it("flags unavailable state estimates and keeps the tax base capped", () => {
    expect(stateCovered(CITIES.find((c) => c.id === "newark-nj")!)).toBe(false);
    expect(computeTaxes(250000, "TX", 0).fica).toBeCloseTo(
      184500 * 0.062 + 250000 * 0.0145 + 50000 * 0.009,
    );
  });
  it("reconciles all preset budgets before and after render", () => {
    let count = 0;
    for (const city of CITIES)
      for (const { value } of INCOME_LEVELS)
        for (let n = 1; n <= 6; n++) {
          const b = computeBudget(city, value, n),
            p = planBudget(b);
          if (
            p.savingsCapacity !== b.savingsCapacity ||
            p.shortfall !== b.shortfall ||
            p.monthlyNet + p.shortfall !==
              p.totalEssentials + p.discretionary + p.savingsCapacity ||
            (p.afterEssentials > 0 && p.savingsCapacity <= 0)
          )
            throw Error(city.id + " " + value + " " + n);
          count++;
        }
    expect(count).toBe(CITIES.length * INCOME_LEVELS.length * 6);
  });
});

describe("Offers", () => {
  const good = { amount: [{ amount: 200 }], spend: 1000, days: 90 };
  const expired = {
    ...good,
    amount: [{ amount: 700 }],
    expiration: "2026-11-04",
  };
  const card = {
    name: "Card",
    url: "https://example.org/card",
    cardId: "a",
    currency: "USD",
    offers: [expired, good],
  };
  it("uses the remaining offer and stable key, drops expired-only rows", () => {
    expect(cardOffers([card], "2026-12-18")[0]).toMatchObject({
      id: "a",
      bonusValue: 200,
      spendTimeframe: "90 days",
    });
    expect(
      cardOffers([{ ...card, offers: [expired] }], "2026-12-18"),
    ).toHaveLength(0);
  });
  it("rejects malformed expiry, missing sources, and discontinued cards", () => {
    expect(
      cardOffers(
        [
          { ...card, offers: [{ ...good, expiration: "2026-02-31" }] },
          { ...card, discontinued: true },
          { ...card, url: "" },
        ],
        "2026-01-01",
      ),
    ).toEqual([]);
  });
  it("describes a certificate instead of inventing a points reward", () => {
    const cert = {
      ...good,
      amount: [{ amount: 0 }],
      credits: [{ description: "Two nights" }],
    };
    expect(
      cardOffers([{ ...card, offers: [cert] }], "2026-12-18")[0]
        .bonusDescription,
    ).toBe("Two nights");
  });
});

describe("Inventory", () => {
  const sp = new URLSearchParams(
    "make=Honda&model=Civic&condition=used&zip=53703&yearMin=2018&yearMax=2024&priceMin=5000&priceMax=25000&maxMiles=100000&radiusMiles=50",
  );
  const q = parseSearch(sp)!;
  const now = Date.parse("2026-12-18T12:00:00Z");
  const car = {
    id: "id",
    vin: "vin",
    build: { model: "Civic", make: "Honda", year: 2021 },
    price: 18000,
    miles: 45000,
    dist: 15,
    inventory_type: "used",
    last_seen_at: now / 1000 - 3600,
    vdp_url: "https://dealer.example/car",
  };
  it("accepts only recent priced vehicles meeting the exact search", () => {
    expect(qualifyListings([car, { ...car, id: "dup" }], q, now)).toHaveLength(
      1,
    );
    for (const bad of [
      { last_seen_at: now / 1000 - 260000 },
      { price: undefined },
      { price: 26000 },
      { inventory_type: "new" },
      { miles: 110000 },
      { dist: 55 },
      { build: { ...car.build, year: 2025 } },
      { vdp_url: "" },
    ]) {
      expect(qualifyListings([{ ...car, ...bad }], q, now)).toEqual([]);
    }
  });
  it("rejects missing year, invalid ZIP and inverted price bounds", () => {
    for (const [key, value] of [
      ["yearMin", ""],
      ["zip", "53"],
      ["priceMax", "2"],
    ]) {
      const query = new URLSearchParams(sp);
      query.set(key, value);
      expect(parseSearch(query)).toBeNull();
    }
    expect(listingPriceSearchBand(3010, 3120, 3199).max).toBe(3199);
  });
});

describe("FX walk-forward comparison", () => {
  const now = Date.parse("2026-12-18");
  const dates = Array.from({ length: 801 }, (_, i) =>
    new Date(now - (800 - i) * 86400000).toISOString().slice(0, 10),
  );
  it("keeps a flat series flat and chooses the baseline on a tie", () => {
    expect(
      outlook(
        dates,
        dates.map(() => 2),
        now,
      ),
    ).toMatchObject({
      central: 2,
      low: 2,
      high: 2,
      useMedian: false,
      tests: 20,
    });
  });
  it("uses only earlier returns when projecting a persistent move", () => {
    const y = dates.map((_, i) => 1.01 ** (i / 20));
    const model = outlook(dates, y, now)!;
    expect(model.useMedian).toBe(true);
    expect(model.central).toBeCloseTo(model.spot * 1.01);
    expect(model.medianError).toBeCloseTo(0);
  });
  it("withholds thin or stale outlooks", () => {
    expect(outlook([], [], now)).toBeNull();
    expect(
      outlook(
        dates,
        dates.map(() => 2),
        now + 7 * 86400000,
      ),
    ).toBeNull();
  });
});

describe("Evidence and payoff", () => {
  const metrics = [
    "pe",
    "evEbitda",
    "roe",
    "operatingMargin",
    "beta",
    "de",
  ].map((id) => ({ id, score: 80 }) as MetricBlock);
  it("withholds thin composites, counts three pillars and ignores analyst targets", () => {
    expect(computeCompositeScore(metrics.slice(0, 5))).toBeNull();
    expect(
      computeCompositeScore([
        ...metrics,
        { id: "target", score: 5 } as MetricBlock,
      ])?.score,
    ).toBe(80);
    expect(percentileRank(4, [4, 4, 4])).toBe(50);
  });
  it("handles negative returns and unreachable savings goals", () => {
    expect(monthsToFire(0, 1000, -1, 100000)).toBeGreaterThan(100);
    expect(monthsToFire(0, 1000, -12, 200000)).toBeNull();
  });
  it("does not report payoff at the simulation cap and rolls payments forward", () => {
    const debt = {
      id: "1",
      name: "Card",
      balance: 8500,
      apr: 22.9,
      minPayment: 50,
    };
    expect(simulateDebt([debt], "avalanche", 0).paidOff).toBe(false);
    expect(
      simulateDebt(
        [
          { ...debt, apr: 0, balance: 50 },
          { ...debt, id: "2", apr: 0, balance: 250 },
        ],
        "snowball",
        0,
      ).months,
    ).toBe(3);
  });
});

import { netBonus } from "./card-offers";
describe("Card rankings", () => {
  const offer = { amount: [{ amount: 25000 }], spend: 500, days: 90 };
  const raw = {
    name: "Freedom Flex",
    issuer: "CHASE",
    url: "https://example.org/card",
    cardId: "a",
    currency: "CHASE",
    annualFee: 95,
    offers: [offer],
  };
  it("withholds conflicting or personalized terms even in a recent feed", () => {
    for (const r of [
      raw,
      { ...raw, name: "Business Platinum", issuer: "AMERICAN_EXPRESS" },
    ]) {
      const [c] = cardOffers([r], "2026-12-18");
      expect(c.linkOnly).toBeTruthy();
      expect(c.annualFee).toBeNull();
      expect(netBonus(c)).toBeNull();
    }
  });
  it("subtracts the first-year fee and respects waivers and unknowns", () => {
    const [c] = cardOffers(
      [
        {
          ...raw,
          name: "Test",
          currency: "USD",
          offers: [{ ...offer, amount: [{ amount: 200 }] }],
        },
      ],
      "2026-12-18",
    );
    expect(netBonus(c)).toBe(105);
    expect(netBonus({ ...c, feeWaived: true })).toBe(200);
    expect(netBonus({ ...c, annualFee: null })).toBeNull();
  });
});

it("counts utility costs once in all matched HUD housing budgets", () => {
  expect(dallasHousing()).toBe(1648);
  function dallasHousing() {
    const b = computeBudget(
      CITIES.find((c) => c.id === "dallas")!,
      100000,
      1,
    );
    return b.rent + b.utilities;
  }
  for (const [id, rents] of Object.entries(HUD_RENTS)) {
    const city = CITIES.find((c) => c.id === id)!;
    expect(city?.country).toBe("US");
    for (const size of [1, 2, 3, 4, 5, 6]) {
      const b = computeBudget(city, 100000, size);
      expect(b.rent + b.utilities).toBe(rents![Math.ceil(size / 2)]);
    }
  }
});

it("uses the offer currency and retains conditional spend rules", () => {
  const raw = {
    name: "Travel",
    cardId: "test",
    currency: "EXPEDIA",
    url: "https://example.com/",
  };
  const offer = {
    spend: 0.01,
    days: 90,
    amount: [{ amount: 400, currency: "USD" }],
    details: "Member only",
  };
  const [card] = cardOffers([{ ...raw, offers: [offer] }], "2026-12-18");
  expect(card.bonusValue).toBe(400);
  expect(card.bonusDescription).toContain("Member only");
  expect(card.spendRequirement).not.toBe("$0");
  const [ambiguous] = cardOffers(
    [
      {
        ...raw,
        offers: [
          {
            ...offer,
            amount: [{ amount: 25 }],
            details: "$25 statement credit",
          },
        ],
      },
    ],
    "2026-12-18",
  );
  expect(ambiguous.linkOnly).toBeTruthy();
});
