import { describe, expect, it } from "vitest";
import { displayMarketDescription } from "./marketDescription";

const NOTE = "Answer choice: Boca\n\nThis is a binary child market in a multiple-choice binary market group. Each answer is traded independently as its own YES/NO market.";

describe("displayMarketDescription", () => {
  it("removes the note and keeps the rest", () => {
    expect(displayMarketDescription(`Liga.\n\n${NOTE}`)).toBe("Liga.");
    expect(displayMarketDescription(`Liga.\n\n${NOTE}\n\nAclaración.`)).toBe("Liga.\n\nAclaración.");
    expect(displayMarketDescription(NOTE)).toBe("");
    expect(displayMarketDescription(undefined)).toBe("");
    expect(displayMarketDescription("Sin nota")).toBe("Sin nota");
  });
});
