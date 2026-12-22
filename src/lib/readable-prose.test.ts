import { describe, expect, it } from "vitest";
import { splitProse } from "./readable-prose";
describe("splitProse", () => {
  it("splits explanatory sentences", () => {
    expect(splitProse("Tile size shows market cap. Color shows return. Click to open a report.")).toEqual(["Tile size shows market cap.", "Color shows return.", "Click to open a report."]);
  });
  it("preserves decimals, abbreviations and dates", () => {
    expect(splitProse("U.S. rates rose 1.5 points on Jan. 5. Sources follow.")).toEqual(["U.S. rates rose 1.5 points on Jan. 5.", "Sources follow."]);
  });
  it("keeps short labels intact", () => {
    expect(splitProse("Net monthly income")).toEqual(["Net monthly income"]);
    expect(splitProse("")).toEqual([]);
  });
});
