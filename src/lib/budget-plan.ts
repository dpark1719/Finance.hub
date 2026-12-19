export type Costs = Record<
  | "rent"
  | "food"
  | "transportation"
  | "healthcare"
  | "utilities"
  | "insurance"
  | "personal",
  number
>;
export type Overrides = Partial<
  Record<
    Exclude<keyof Costs, "transportation"> | "transport" | "discretionary",
    number
  >
>;

/** Whole monthly dollars. Treat the unallocated surplus as a pool, not an expense. */
export function planBudget(
  base: Costs & { monthlyNet: number },
  overrides: Overrides = {},
) {
  const pick = (key: keyof Overrides, fallback: number) => {
    const n = overrides[key];
    return n != null && Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback;
  };
  const costs = {
    rent: pick("rent", base.rent),
    food: pick("food", base.food),
    transportation: pick("transport", base.transportation),
    healthcare: pick("healthcare", base.healthcare),
    utilities: pick("utilities", base.utilities),
    insurance: pick("insurance", base.insurance),
    personal: pick("personal", base.personal),
  };
  const monthlyNet = Math.round(base.monthlyNet);
  const totalEssentials = Object.values(costs).reduce((a, b) => a + b, 0);
  const afterEssentials = monthlyNet - totalEssentials;
  const discretionary = pick(
    "discretionary",
    Math.floor(Math.max(0, afterEssentials) / 2),
  );
  const remainder = afterEssentials - discretionary;
  const savingsCapacity = Math.max(0, remainder);
  const shortfall = Math.max(0, -remainder);
  const flexibility = afterEssentials / Math.max(monthlyNet, 1);
  const [lifestyleTier, tierColor] =
    shortfall > 0
      ? (["struggling", "#ef4444"] as const)
      : flexibility < 0.1
        ? (["tight", "#f97316"] as const)
        : flexibility < 0.2
          ? (["modest", "#eab308"] as const)
          : flexibility < 0.35
            ? (["comfortable", "#22c55e"] as const)
            : (["affluent", "#3b82f6"] as const);
  return {
    ...costs,
    monthlyNet,
    totalEssentials,
    discretionary,
    afterEssentials,
    savingsCapacity,
    shortfall,
    lifestyleTier,
    tierColor,
  };
}
