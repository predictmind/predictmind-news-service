import { AiNewsAnalysis, mapAiResponse } from "./ai-analysis.client";

describe("mapAiResponse", () => {
  it("maps AI response to the stored enum shape", () => {
    const ai: AiNewsAnalysis = {
      sentiment: "positive",
      impact: 72,
      impact_level: "HIGH",
      symbols: ["BTC", "ETH"],
      compound: 0.72,
    };
    expect(mapAiResponse(ai)).toEqual({
      symbols: ["BTC", "ETH"],
      sentiment: "POSITIVE",
      impact: "HIGH",
      impactScore: 72,
    });
  });

  it("uppercases negative sentiment and tolerates missing symbols", () => {
    const ai = {
      sentiment: "negative",
      impact: 10,
      impact_level: "LOW",
      compound: -0.5,
    } as AiNewsAnalysis;
    const mapped = mapAiResponse(ai);
    expect(mapped.sentiment).toBe("NEGATIVE");
    expect(mapped.symbols).toEqual([]);
  });
});
