import {
  aggregateSentiment,
  classifySentiment,
  detectSymbols,
  impactBucket,
  scoreImpact,
} from "./analysis.util";

describe("classifySentiment", () => {
  it("detects positive news", () => {
    expect(classifySentiment("Bitcoin rallies to record high on ETF approval")).toBe(
      "POSITIVE",
    );
  });

  it("detects negative news", () => {
    expect(classifySentiment("Exchange hacked as token price crashes")).toBe(
      "NEGATIVE",
    );
  });

  it("returns neutral when balanced or empty", () => {
    expect(classifySentiment("Ethereum network update scheduled")).toBe("NEUTRAL");
    expect(classifySentiment("")).toBe("NEUTRAL");
  });
});

describe("scoreImpact + impactBucket", () => {
  it("scores strong regulatory/hack news higher", () => {
    const strong = scoreImpact("SEC lawsuit and hack cause market crash");
    const mild = scoreImpact("Minor project update released");
    expect(strong).toBeGreaterThan(mild);
  });

  it("clamps to 0-100", () => {
    const s = scoreImpact("sec etf halving hack ban crash lawsuit fed court record");
    expect(s).toBeLessThanOrEqual(100);
    expect(s).toBeGreaterThanOrEqual(0);
  });

  it("buckets by threshold", () => {
    expect(impactBucket(0)).toBe("LOW");
    expect(impactBucket(30)).toBe("MEDIUM");
    expect(impactBucket(60)).toBe("HIGH");
    expect(impactBucket(90)).toBe("CRITICAL");
  });
});

describe("detectSymbols", () => {
  it("finds coins by symbol and by name", () => {
    expect(detectSymbols("BTC and Ethereum surge")).toEqual(
      expect.arrayContaining(["BTC", "ETH"]),
    );
  });

  it("returns empty when no known coin mentioned", () => {
    expect(detectSymbols("Stock market news today")).toEqual([]);
  });
});

describe("aggregateSentiment", () => {
  it("returns all zeros for no articles", () => {
    expect(aggregateSentiment([])).toEqual({
      bullish: 0,
      bearish: 0,
      neutral: 0,
      confidence: 0,
    });
  });

  it("computes percentages that cover the sample", () => {
    const agg = aggregateSentiment([
      { sentiment: "POSITIVE", impactScore: 40 },
      { sentiment: "POSITIVE", impactScore: 20 },
      { sentiment: "NEGATIVE", impactScore: 60 },
      { sentiment: "NEUTRAL", impactScore: 0 },
    ]);
    expect(agg.bullish).toBe(50);
    expect(agg.bearish).toBe(25);
    expect(agg.neutral).toBe(25);
    expect(agg.confidence).toBeGreaterThan(0);
    expect(agg.confidence).toBeLessThanOrEqual(100);
  });
});
