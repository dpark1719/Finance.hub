import { HUD_RENTS } from "@/lib/hud-rents";
import { NextRequest, NextResponse } from "next/server";
import {
  computeBudget,
  findLifestyleCityById,
  CITIES,
  stateCovered,
} from "@/lib/lifestyle-data";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const cityId = sp.get("city");
  const incomeRaw = sp.get("income");
  const householdRaw = sp.get("household");

  if (!cityId || !incomeRaw) {
    return NextResponse.json(
      { error: "city and income are required" },
      { status: 400 },
    );
  }

  const city = findLifestyleCityById(cityId);
  if (!city) {
    return NextResponse.json(
      { error: `Unknown city: ${cityId}` },
      { status: 400 },
    );
  }

  const income = Number(incomeRaw);
  if (!Number.isFinite(income) || income <= 0 || income > 100000000) {
    return NextResponse.json({ error: "Invalid income" }, { status: 400 });
  }

  const household = Math.max(
    1,
    Math.min(6, parseInt(householdRaw ?? "1", 10) || 1),
  );

  const budget = computeBudget(city, income, household);

  const comparisons = CITIES.filter(
    (c) =>
      c.id !== city.id &&
      c.country === city.country &&
      stateCovered(c) &&
      (city.country !== "US" || HUD_RENTS[c.id]),
  )
    .map((c) => {
      const b = computeBudget(c, income, household);
      return {
        id: c.id,
        name: c.name,
        state: c.state,
        country: c.country,
        monthlyNet: b.monthlyNet,
        rent: b.rent,
        discretionary: b.discretionary,
        afterEssentials: b.afterEssentials,
        totalEssentials: b.totalEssentials,
        lifestyleTier: b.lifestyleTier,
        tierColor: b.tierColor,
      };
    })
    .sort((a, b) => a.totalEssentials - b.totalEssentials || a.name.localeCompare(b.name))
    .slice(0, 5);

  return NextResponse.json({
    city: {
      id: city.id,
      name: city.name,
      state: city.state,
      country: city.country,
    },
    income,
    household,
    budget: {
      stateCovered: stateCovered(city),
      shortfall: budget.shortfall,
      afterEssentials: budget.afterEssentials,
      grossIncome: budget.taxes.grossIncome,
      federalTax: Math.round(budget.taxes.federalTax),
      stateTax: stateCovered(city) ? Math.round(budget.taxes.stateTax) : null,
      localTax: Math.round(budget.taxes.localTax),
      fica: Math.round(budget.taxes.fica),
      totalTax: Math.round(budget.taxes.totalTax),
      effectiveRate: Math.round(budget.taxes.effectiveRate * 10) / 10,
      netIncome: Math.round(budget.taxes.netIncome),
      monthlyNet: Math.round(budget.monthlyNet),
      rent: budget.rent,
      rentBedrooms: budget.rentBedrooms,
      food: budget.food,
      transportation: budget.transportation,
      healthcare: budget.healthcare,
      utilities: budget.utilities,
      insurance: budget.insurance,
      personal: budget.personal,
      totalEssentials: budget.totalEssentials,
      discretionary: Math.round(budget.discretionary),
      savingsCapacity: Math.round(budget.savingsCapacity),
      lifestyleTier: budget.lifestyleTier,
      tierColor: budget.tierColor,
    },
    comparisons,
  });
}
