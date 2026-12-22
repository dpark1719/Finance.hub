import { describe, expect, it } from "vitest";
import { CITIES } from "./lifestyle-data";
import { FEATURED_CITIES, FEATURED_CITY_SOURCES, featuredRentComparison, featuredGroceryBasket, FEATURED_MONTH_ASSUMPTIONS } from "./lifestyle-featured-cities";

describe("Lifestyle featured city comparison", () => {
  it("links each editorial city to the right calculator city and country", () => {
    expect(FEATURED_CITIES.map((c) => CITIES.find((x) => x.id === c.id)?.country))
      .toEqual(["JP", "FR", "US"]);
    expect(FEATURED_CITIES.every((c) => CITIES.find(x => x.id === c.id)?.name === c.name)).toBe(true);
  });

  it("computes rent gap and relative price from the same USD rent snapshot", () => {
    const { highest, lowest, gap, ratio } = featuredRentComparison();
    expect(highest.id).toBe("sf");
    expect(lowest.id).toBe("tokyo");
    expect(gap).toBeCloseTo(2114.47);
    expect(ratio).toBeCloseTo(3.948, 2);
    expect(FEATURED_CITIES.every(c => Number.isFinite(c.rent) && c.rent > 0)).toBe(true);
  });

  it("prices the same grocery quantities in metric or pound-based source tables", () => {
    const metric = { milkLiter: 1, eggsDozen: 2, bread: 3, rice: 4, chicken: 5, apples: 6, potatoes: 7, weightUnit: "metric" } as const;
    const poundsPerKg = 2.20462262185;
    const us = { ...metric, bread: 3 * 2 / poundsPerKg, rice: 4 / poundsPerKg, chicken: 5 / poundsPerKg, apples: 6 / poundsPerKg, potatoes: 7 / poundsPerKg, weightUnit: "pound" } as const;
    expect(featuredGroceryBasket(metric)).toBe(28);
    expect(featuredGroceryBasket(us)).toBe(28);
    expect(FEATURED_CITIES[0].groceries).toBeCloseTo(26.12);
  });

  it("calculates the disclosed example month using actual price-table amounts", () => {
    for (const city of FEATURED_CITIES) {
      const expected = city.rent + city.utilities + city.phone + city.internet + city.transit + city.groceries * FEATURED_MONTH_ASSUMPTIONS.groceryBaskets + city.meal * FEATURED_MONTH_ASSUMPTIONS.inexpensiveMeals;
      expect(city.monthlyExample).toBeCloseTo(expected);
      expect(city.monthlyExample).toBeGreaterThan(city.rent);
    }
  });

  it("compares the same restaurant draft-beer metric without including it in the monthly subtotal", () => {
    expect(FEATURED_CITIES.map(city => city.beer)).toEqual([3.71, 7.49, 8]);
  });

  it("has source attribution and explicit snapshot date for the comparable metrics", () => {
    expect(FEATURED_CITY_SOURCES.checked).toBe("Dec 21, 2026");
    expect(FEATURED_CITY_SOURCES.rents).toContain("itemId=27");
    expect(FEATURED_CITIES.every(c => c.source.startsWith("https://www.numbeo.com/cost-of-living/in/") && c.source.includes("displayCurrency=USD"))).toBe(true);
    expect(FEATURED_CITY_SOURCES.methodology).toContain("motivation_and_methodology.jsp");
  });
});
