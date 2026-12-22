/**
 * Small, dated editorial snapshot for the personal Lifestyle landing page.
 * All rents use the same definition from Numbeo's public USD comparison table.
 * All index scores are from its current cost-of-living table (NYC = 100).
 * This is NOT the calculator's own rent/budget dataset or a live price feed.
 */
export const FEATURED_CITY_SOURCES = {
  checked: "Dec 21, 2026",
  rents: "https://www.numbeo.com/cost-of-living/city_price_rankings?itemId=27",
  indices: "https://www.numbeo.com/cost-of-living/rankings_current.jsp",
  methodology: "https://www.numbeo.com/cost-of-living/cpi_explained.jsp",
} as const;

export const FEATURED_CITIES = [
  {
    id: "tokyo",
    name: "Tokyo",
    country: "Japan",
    visual: "tokyo",
    rent: 717.20,
    costPlusRent: 42.6,
    groceries: 72.0,
    restaurants: 34.7,
    detail: "Global metropolis, surprisingly modest housing costs in this comparison.",
  },
  {
    id: "paris",
    name: "Paris",
    country: "France",
    visual: "paris",
    rent: 1301.13,
    costPlusRent: 58.2,
    groceries: 78.4,
    restaurants: 73.1,
    detail: "A European capital: housing and dining sit between Tokyo and San Francisco.",
  },
  {
    id: "sf",
    name: "San Francisco",
    country: "United States",
    visual: "sf",
    rent: 2831.67,
    costPlusRent: 85.9,
    groceries: 91.9,
    restaurants: 98.3,
    detail: "The priciest of these three, with the biggest monthly housing bill.",
  },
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
