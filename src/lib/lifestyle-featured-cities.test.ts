import { describe, expect, it } from "vitest";
import { CITIES } from "./lifestyle-data";
import { FEATURED_CITIES, FEATURED_CITY_SOURCES, featuredRentComparison } from "./lifestyle-featured-cities";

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

  it("has source attribution and explicit snapshot date for the comparable metrics", () => {
    expect(FEATURED_CITY_SOURCES.checked).toBe("Dec 21, 2026");
    expect(FEATURED_CITY_SOURCES.rents).toContain("itemId=27");
    expect(FEATURED_CITY_SOURCES.indices).toContain("rankings_current.jsp");
    expect(FEATURED_CITY_SOURCES.methodology).toContain("cpi_explained.jsp");
  });
});
