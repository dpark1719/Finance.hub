/**
 * Small, dated editorial snapshot for the personal Lifestyle landing page.
 * All prices come from Numbeo's public city price tables displayed in USD,
 * checked Dec 21, 2026. Their city-level update dates are retained below.
 * This is NOT the calculator's own rent/budget dataset or a live price feed.
 */
export const FEATURED_CITY_SOURCES = {
  checked: "Dec 21, 2026",
  rents: "https://www.numbeo.com/cost-of-living/city_price_rankings?itemId=27",
  methodology: "https://www.numbeo.com/common/motivation_and_methodology.jsp",
} as const;

const POUNDS_PER_KILOGRAM = 2.20462262185;
const roundCents = (value: number) => Math.round(value * 100) / 100;

export const FEATURED_MONTH_ASSUMPTIONS = { groceryBaskets: 4, inexpensiveMeals: 30 } as const;
export const FEATURED_GROCERY_BASKET = "1 L milk, 12 eggs, 1 kg chicken, 1 kg rice, 500 g bread, 1 kg apples and 1 kg potatoes";

type GroceryPrices = {
  milkLiter: number;
  eggsDozen: number;
  chicken: number;
  rice: number;
  bread: number;
  apples: number;
  potatoes: number;
  weightUnit: "metric" | "pound";
};

export function featuredGroceryBasket(prices: GroceryPrices) {
  const kg = prices.weightUnit === "pound" ? POUNDS_PER_KILOGRAM : 1;
  const bread = prices.weightUnit === "pound" ? prices.bread * POUNDS_PER_KILOGRAM / 2 : prices.bread;
  return roundCents(prices.milkLiter + prices.eggsDozen + bread + (prices.chicken + prices.rice + prices.apples + prices.potatoes) * kg);
}

function featuredCosts<T extends { rent: number; meal: number; groceries: GroceryPrices; utilities: number; phone: number; internet: number; transit: number }>(city: T): Omit<T, "groceries"> & { groceries: number; monthlyExample: number } {
  const groceries = featuredGroceryBasket(city.groceries);
  const monthlyExample = roundCents(
    city.rent + city.utilities + city.phone + city.internet + city.transit
    + FEATURED_MONTH_ASSUMPTIONS.groceryBaskets * groceries
    + FEATURED_MONTH_ASSUMPTIONS.inexpensiveMeals * city.meal,
  );
  return { ...city, groceries, monthlyExample };
}

export const FEATURED_CITIES = [
  featuredCosts({
    id: "tokyo",
    name: "Tokyo",
    country: "Japan",
    visual: "tokyo",
    source: "https://www.numbeo.com/cost-of-living/in/Tokyo?displayCurrency=USD",
    updated: "Dec 17, 2026",
    rent: 717.20,
    meal: 7.42,
    beer: 3.71,
    groceries: { milkLiter: 1.56, eggsDozen: 2.37, chicken: 6.70, rice: 5.07, bread: 1.72, apples: 5.68, potatoes: 3.02, weightUnit: "metric" },
    utilities: 157.65,
    phone: 24.51,
    internet: 29.62,
    transit: 61.81,
    detail: "A global metropolis with surprisingly modest housing costs in this comparison.",
  } as const),
  featuredCosts({
    id: "paris",
    name: "Paris",
    country: "France",
    visual: "paris",
    source: "https://www.numbeo.com/cost-of-living/in/Paris?displayCurrency=USD",
    updated: "Dec 19, 2026",
    rent: 1301.13,
    meal: 19.26,
    beer: 7.49,
    groceries: { milkLiter: 1.58, eggsDozen: 3.65, chicken: 5.38, rice: 1.15, bread: 2.09, apples: 1.46, potatoes: .85, weightUnit: "pound" },
    utilities: 251.36,
    phone: 13.38,
    internet: 29.77,
    transit: 97.18,
    detail: "A European capital: housing and dining sit between Tokyo and San Francisco.",
  } as const),
  featuredCosts({
    id: "sf",
    name: "San Francisco",
    country: "United States",
    visual: "sf",
    source: "https://www.numbeo.com/cost-of-living/in/San-Francisco?displayCurrency=USD",
    updated: "Dec 14, 2026",
    rent: 2831.67,
    meal: 27.16,
    beer: 8.00,
    groceries: { milkLiter: 1.54, eggsDozen: 4.25, chicken: 5.75, rice: 1.56, bread: 3.52, apples: 2.45, potatoes: 1.09, weightUnit: "pound" },
    utilities: 256.01,
    phone: 42.44,
    internet: 63.71,
    transit: 95.00,
    detail: "The priciest of these three, with the biggest monthly housing bill.",
  } as const),
] as const;

export type FeaturedCity = (typeof FEATURED_CITIES)[number];

export function featuredRentComparison() {
  const highest = FEATURED_CITIES.reduce((a, b) => a.rent > b.rent ? a : b);
  const lowest = FEATURED_CITIES.reduce((a, b) => a.rent < b.rent ? a : b);
  return {
    highest,
    lowest,
    gap: highest.rent - lowest.rent,
    ratio: highest.rent / lowest.rent,
  };
}
