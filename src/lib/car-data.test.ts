import { describe, expect, it } from "vitest";
import {
  computeTiers, CARS, usedCarPriceBasis,
  estimateOwnership,
  estimateSalesTaxRate,
  estimateUpfrontCosts,
  loanPayment,
  uniqueMakes,
  usedCarPrice,
  type CarModel,
} from "./car-data";

function makeCar(overrides: Partial<CarModel> = {}): CarModel {
  return {
    id: "test-car",
    make: "TestMake",
    model: "TestModel",
    types: ["sedan"],
    fuel: "gas",
    msrp: 30000,
    mpg: 30,
    maintenanceTier: "low",
    insuranceTier: "low",
    years: [2016, 2026],
    ...overrides,
  };
}

describe("usedCarPrice", () => {
  it("returns full MSRP at age 0", () => {
    const car = makeCar({ msrp: 30000 });
    expect(usedCarPrice(car, 0)).toBe(30000);
  });

  it("depreciates over time", () => {
    const car = makeCar({ msrp: 30000 });
    const p1 = usedCarPrice(car, 1);
    const p5 = usedCarPrice(car, 5);
    expect(p1).toBeLessThan(30000);
    expect(p5).toBeLessThan(p1);
  });

  it("never returns a price below the $2,000 floor", () => {
    const car = makeCar({ msrp: 3000 });
    expect(usedCarPrice(car, 10)).toBeGreaterThanOrEqual(2000);
  });

  it("depreciates trucks/SUVs slower than luxury/sports (segment multiplier)", () => {
    const truck = makeCar({ types: ["truck"], msrp: 40000 });
    const luxury = makeCar({ types: ["luxury"], msrp: 40000 });
    const truckPrice = usedCarPrice(truck, 5);
    const luxuryPrice = usedCarPrice(luxury, 5);
    expect(truckPrice).toBeGreaterThan(luxuryPrice);
  });

  it("keeps 2018–2020 ES 300h planning values near real market benchmarks",()=>{
    const lexus=CARS.find(c=>c.id==="lexus-es-300h")!;
    expect([8,7,6].map(age=>usedCarPrice(lexus,age))).toEqual([22500,25500,28000]);
    expect(usedCarPriceBasis(lexus)).toBe("market-calibrated");
    const cost=estimateOwnership(22500,5000,7,60,lexus,true,8);
    expect(cost.total).toBeGreaterThan(450);
  });
  it("calibrates mainstream estimates to 2026 resale ratios and avoids the old luxury plateau",()=>{
    expect(usedCarPrice(makeCar({fuel:"hybrid",msrp:30000}),5)).toBe(19380);
    expect(usedCarPrice(makeCar({msrp:40000,types:["luxury"]}),8)).toBeGreaterThan(14000);
    const luxury=makeCar({msrp:40000,types:["luxury"]});
    expect(usedCarPrice(luxury,11)).toBeLessThan(usedCarPrice(luxury,10));
    expect(usedCarPrice(luxury,8)).toBeGreaterThan(usedCarPrice(luxury,9));
  });

  it("is a pure function of (car, age) — mileage is not a parameter (regression: dead mileage-adjustment bug)", () => {
    // Confirms usedCarPrice no longer accepts/uses a mileage argument that silently
    // never affected price (the original bug this review caught).
    expect(usedCarPrice.length).toBe(2);
  });
});

describe("loanPayment", () => {
  it("returns 0 for non-positive principal", () => {
    expect(loanPayment(0, 5, 60)).toBe(0);
    expect(loanPayment(-100, 5, 60)).toBe(0);
  });

  it("divides evenly when rate is 0", () => {
    expect(loanPayment(6000, 0, 60)).toBeCloseTo(100, 5);
  });

  it("returns principal outright for non-positive term", () => {
    expect(loanPayment(5000, 5, 0)).toBe(5000);
  });

  it("produces a standard amortized payment for a typical loan", () => {
    // $20k, 5% APR, 60mo — well-known reference value ≈ $377.42
    const payment = loanPayment(20000, 5, 60);
    expect(payment).toBeCloseTo(377.42, 1);
  });
});

describe("estimateOwnership — insurance floor (regression)", () => {
  it("does not collapse toward zero for cheap cars (bug: was linear through origin)", () => {
    const car = makeCar({ insuranceTier: "low" });
    const costs = estimateOwnership(6000, 0, 7, 60, car, true, 8);
    // Old formula: 120 * (6000/30000) = 24/mo, clearly below any real minimum.
    expect(costs.insurance).toBeGreaterThan(50);
  });

  it("scales up toward the base rate as price approaches the $30k reference", () => {
    const car = makeCar({ insuranceTier: "low" });
    const costsCheap = estimateOwnership(3000, 0, 7, 60, car, true, 8);
    const costsFull = estimateOwnership(30000, 0, 7, 60, car, false, 0);
    expect(costsFull.insurance).toBeGreaterThan(costsCheap.insurance);
  });
});

describe("estimateOwnership — EV energy cost from stored MPGe (regression)", () => {
  it("uses the car's own MPGe rather than a flat kWh/100mi guess for every EV", () => {
    const efficientEv = makeCar({ types: ["ev"], fuel: "electric", mpg: 140 });
    const inefficientEv = makeCar({ types: ["ev"], fuel: "electric", mpg: 90 });
    const costsEfficient = estimateOwnership(40000, 0, 7, 60, efficientEv, false, 0);
    const costsInefficient = estimateOwnership(40000, 0, 7, 60, inefficientEv, false, 0);
    // Higher MPGe should mean lower monthly electricity cost.
    expect(costsEfficient.gas).toBeLessThan(costsInefficient.gas);
  });
});

describe("estimateOwnership — depreciation and maintenance", () => {
  it("includes a positive depreciation line for a new car", () => {
    const car = makeCar();
    const costs = estimateOwnership(car.msrp, 0, 7, 60, car, false, 0);
    expect(costs.depreciation).toBeGreaterThan(0);
    expect(costs.total).toBe(
      costs.monthlyPayment + costs.insurance + costs.gas + costs.maintenance,
    );
  });

  it("scales maintenance up with age (1.0x at 0-3yr to ~1.6x at 8+yr)", () => {
    const car = makeCar({ maintenanceTier: "medium" });
    const young = estimateOwnership(20000, 0, 7, 60, car, true, 2);
    const old = estimateOwnership(20000, 0, 7, 60, car, true, 9);
    expect(old.maintenance).toBeGreaterThan(young.maintenance);
  });
});

describe("estimateSalesTaxRate / estimateUpfrontCosts", () => {
  it("looks up a known ZIP3 prefix rate", () => {
    expect(estimateSalesTaxRate("90210")).toBeCloseTo(0.0975, 4);
  });

  it("falls back to the national average for unknown ZIPs", () => {
    expect(estimateSalesTaxRate("00000")).toBeGreaterThan(0);
  });

  it("adds a flat title/registration fee on top of sales tax", () => {
    const upfront = estimateUpfrontCosts(20000, "90210");
    expect(upfront.titleRegistration).toBe(150);
    expect(upfront.total).toBe(upfront.salesTax + 150);
  });
});

describe("computeTiers", () => {
  it("returns three ascending tiers (Saving < Recommended < Premium)", () => {
    const tiers = computeTiers(80000, 300, 5000, "good", 60);
    expect(tiers).toHaveLength(3);
    expect(tiers[0].maxCarPrice).toBeLessThanOrEqual(tiers[1].maxCarPrice);
    expect(tiers[1].maxCarPrice).toBeLessThanOrEqual(tiers[2].maxCarPrice);
  });

  it("never returns a negative loan amount", () => {
    const tiers = computeTiers(20000, 1500, 0, "poor", 36);
    for (const t of tiers) {
      expect(t.loanAmount).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("uniqueMakes", () => {
  it("returns a sorted list with no duplicates", () => {
    const makes = uniqueMakes();
    expect(makes.length).toBeGreaterThan(0);
    expect(new Set(makes).size).toBe(makes.length);
    expect([...makes].sort()).toEqual(makes);
  });
});
