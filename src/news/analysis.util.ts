/**
 * V1 news analysis heuristics (pure functions, no I/O — easy to unit-test).
 *
 * IMPORTANT: this is a deliberately simple, keyword-based FIRST version so the
 * news service is useful on its own. Real natural-language understanding
 * (S7.2 sentiment classification, S7.3 impact scoring) belongs to the Python AI
 * service (`/internal/ai/news/analyze`). When that exists, the collector will
 * call it and these heuristics become the fallback. Keeping them pure and
 * separate makes that swap painless.
 */

export type Sentiment = "POSITIVE" | "NEGATIVE" | "NEUTRAL";
export type Impact = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

/** Coins we recognise, symbol -> extra names/aliases to look for in text. */
export const COIN_ALIASES: Record<string, string[]> = {
  BTC: ["bitcoin"],
  ETH: ["ethereum", "ether"],
  BNB: ["binance coin"],
  SOL: ["solana"],
  XRP: ["ripple"],
  DOGE: ["dogecoin"],
  ADA: ["cardano"],
  AVAX: ["avalanche"],
  MATIC: ["polygon"],
  DOT: ["polkadot"],
};

const BULLISH_WORDS = [
  "surge",
  "surges",
  "rally",
  "rallies",
  "soar",
  "soars",
  "gain",
  "gains",
  "bullish",
  "rise",
  "rises",
  "jump",
  "jumps",
  "record",
  "high",
  "breakout",
  "adopt",
  "adoption",
  "approve",
  "approved",
  "approval",
  "partnership",
  "upgrade",
  "boom",
];

const BEARISH_WORDS = [
  "crash",
  "crashes",
  "plunge",
  "plunges",
  "drop",
  "drops",
  "fall",
  "falls",
  "bearish",
  "hack",
  "hacked",
  "exploit",
  "ban",
  "banned",
  "lawsuit",
  "sue",
  "sued",
  "scam",
  "dump",
  "selloff",
  "sell-off",
  "decline",
  "fear",
  "fraud",
];

// Words that make a story more important regardless of direction.
const HIGH_IMPACT_WORDS = [
  "sec",
  "etf",
  "halving",
  "regulation",
  "regulatory",
  "lawsuit",
  "hack",
  "ban",
  "crash",
  "record",
  "fed",
  "court",
  "bankruptcy",
];

/** Split text into lowercase words (letters/digits only). */
function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9-]+/g) ?? [];
}

function countHits(words: string[], vocabulary: string[]): number {
  const vocab = new Set(vocabulary);
  return words.reduce((sum, word) => (vocab.has(word) ? sum + 1 : sum), 0);
}

/** Classify sentiment from the article text (title + summary). */
export function classifySentiment(text: string): Sentiment {
  const words = tokenize(text);
  const bullish = countHits(words, BULLISH_WORDS);
  const bearish = countHits(words, BEARISH_WORDS);
  if (bullish > bearish) return "POSITIVE";
  if (bearish > bullish) return "NEGATIVE";
  return "NEUTRAL";
}

/**
 * Score how market-moving an article is, 0-100.
 * Driven by strong "impact" keywords plus how emotionally charged it is.
 */
export function scoreImpact(text: string): number {
  const words = tokenize(text);
  const highImpact = countHits(words, HIGH_IMPACT_WORDS);
  const charged = countHits(words, BULLISH_WORDS) + countHits(words, BEARISH_WORDS);
  const raw = highImpact * 30 + charged * 8;
  return Math.max(0, Math.min(100, raw));
}

/** Map a 0-100 impact score to the severity enum (FR-011). */
export function impactBucket(score: number): Impact {
  if (score >= 75) return "CRITICAL";
  if (score >= 50) return "HIGH";
  if (score >= 25) return "MEDIUM";
  return "LOW";
}

/** Find which known coins an article mentions (by symbol or alias). */
export function detectSymbols(text: string): string[] {
  const lower = text.toLowerCase();
  const words = new Set(tokenize(text));
  const found: string[] = [];
  for (const [symbol, aliases] of Object.entries(COIN_ALIASES)) {
    const bySymbol = words.has(symbol.toLowerCase());
    const byAlias = aliases.some((alias) => lower.includes(alias));
    if (bySymbol || byAlias) {
      found.push(symbol);
    }
  }
  return found;
}

export interface AggregateInput {
  sentiment: Sentiment;
  impactScore: number;
}

export interface SentimentAggregate {
  bullish: number;
  bearish: number;
  neutral: number;
  confidence: number;
}

/**
 * Turn a set of analysed articles into the percentages the API returns.
 * Confidence grows with how many articles we have and how impactful they are,
 * capped at 100. With zero articles everything is 0.
 */
export function aggregateSentiment(items: AggregateInput[]): SentimentAggregate {
  const total = items.length;
  if (total === 0) {
    return { bullish: 0, bearish: 0, neutral: 0, confidence: 0 };
  }
  const positive = items.filter((i) => i.sentiment === "POSITIVE").length;
  const negative = items.filter((i) => i.sentiment === "NEGATIVE").length;
  const neutral = total - positive - negative;

  const avgImpact =
    items.reduce((sum, i) => sum + i.impactScore, 0) / total;
  const confidence = Math.round(
    Math.min(100, 40 + total * 5 + avgImpact * 0.3),
  );

  return {
    bullish: Math.round((positive / total) * 100),
    bearish: Math.round((negative / total) * 100),
    neutral: Math.round((neutral / total) * 100),
    confidence,
  };
}
