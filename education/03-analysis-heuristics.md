# 3. The V1 Analysis Brain (`analysis.util.ts`)

This file answers three questions about a news story:
1. Is it **good, bad, or neutral**? (sentiment)
2. How **important** is it? (impact)
3. Which **coins** is it about? (symbols)

## First, the honest label on the box

This is **version 1**, and it's a **keyword** method: it counts happy words and
sad words. It does **not** truly *understand* language. Real understanding (S7.2
sentiment, S7.3 impact) is a machine-learning job for the **AI service** later.

We built v1 anyway because:
- It makes the whole pipeline work **today**, so we can test collect → store →
  serve for real.
- It's **pure and simple**, so it's easy to test and easy to replace.

Keep this in mind as you read — every choice here is "good enough for v1, easy to
swap later." Lesson written this way on purpose: you're seeing the **first look**
at the code; a future step will change the smart part to call the AI service.

## Why "pure functions"?

Every function here takes text in and returns an answer, touching **nothing else**
— no database, no internet. That's called a **pure function**.

> **Why pure?** Pure functions are the easiest thing in all of programming to test,
> because the same input always gives the same output. No database to set up, no
> network to fake. That's why our tests for this file are quick and reliable. It
> also means when the AI service takes over, we only change *who calls whom*, not
> this logic.

## Reading the words (tokenizing)

```ts
function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9-]+/g) ?? [];
}
```

- **What:** chops a sentence into lowercase words. "Bitcoin SURGES!" →
  `["bitcoin","surges"]`.
- **How:** `toLowerCase()` so "Surge" and "surge" count the same; the
  `/[a-z0-9-]+/g` is a **regex** (a text pattern) meaning "grab runs of letters,
  digits, or hyphens" — which throws away punctuation like `!` and `.`.
- **`?? []`** — if the text had no words at all, `match` returns nothing (`null`),
  so we fall back to an empty list. This stops a crash on empty text.

## Judging good vs bad (sentiment)

```ts
export function classifySentiment(text: string): Sentiment {
  const words = tokenize(text);
  const bullish = countHits(words, BULLISH_WORDS);
  const bearish = countHits(words, BEARISH_WORDS);
  if (bullish > bearish) return "POSITIVE";
  if (bearish > bullish) return "NEGATIVE";
  return "NEUTRAL";
}
```

- We keep two word lists: **BULLISH_WORDS** (surge, rally, gain, approve…) and
  **BEARISH_WORDS** (crash, hack, ban, lawsuit…). "Bullish" = market slang for
  "expecting prices up"; "bearish" = "expecting prices down".
- `countHits` counts how many words from the story appear in each list.
- More happy words → POSITIVE. More sad words → NEGATIVE. A tie (or none) →
  NEUTRAL.

> **Better options?** Yes — real AI reads *meaning*, so it understands "not bad" is
> positive, which our word-counter gets wrong. That's exactly the upgrade the AI
> service will bring. For v1, counting is transparent and predictable.

## Judging importance (impact)

```ts
export function scoreImpact(text: string): number {
  const words = tokenize(text);
  const highImpact = countHits(words, HIGH_IMPACT_WORDS); // sec, etf, hack, ban...
  const charged = countHits(words, BULLISH_WORDS) + countHits(words, BEARISH_WORDS);
  const raw = highImpact * 30 + charged * 8;
  return Math.max(0, Math.min(100, raw));
}
```

- Some words mean "this is a big deal" no matter the direction — "SEC", "ETF",
  "hack", "ban", "halving". Each is worth a lot (30). Ordinary emotional words add
  a little (8).
- **`Math.max(0, Math.min(100, raw))`** — this is **clamping**: keep the number
  between 0 and 100. `Math.min(100, raw)` caps the top; `Math.max(0, …)` sets the
  floor. So the score is always a clean 0–100.

```ts
export function impactBucket(score: number): Impact {
  if (score >= 75) return "CRITICAL";
  if (score >= 50) return "HIGH";
  if (score >= 25) return "MEDIUM";
  return "LOW";
}
```

- Turns the 0–100 number into the four words from the requirements. The order
  matters: we check the **highest** threshold first and return early, so a score of
  90 becomes CRITICAL (not accidentally HIGH).

## Which coins? (symbol detection)

```ts
export function detectSymbols(text: string): string[] {
  const lower = text.toLowerCase();
  const words = new Set(tokenize(text));
  const found: string[] = [];
  for (const [symbol, aliases] of Object.entries(COIN_ALIASES)) {
    const bySymbol = words.has(symbol.toLowerCase());       // "BTC"
    const byAlias  = aliases.some((a) => lower.includes(a)); // "bitcoin"
    if (bySymbol || byAlias) found.push(symbol);
  }
  return found;
}
```

- `COIN_ALIASES` maps each symbol to its everyday names, e.g.
  `BTC → ["bitcoin"]`. Articles rarely say "BTC"; they say "Bitcoin".
- For each coin we check: did the story use the **symbol** as a whole word, or any
  **alias** anywhere in the text? If yes, tag it.
- **Why `new Set(...)` for the symbol check?** A **Set** answers "is this word in
  here?" instantly, and it also means we naturally match whole words (so "BTC"
  matches but "BTCUSD" wouldn't be split wrongly). For aliases we use
  `includes` because names like "binance coin" are two words.

> **Better option?** Real AI does "named entity recognition" and even knows
> "the world's biggest cryptocurrency" means Bitcoin. Our alias list is simpler but
> clear, and easy to extend by adding a coin to the map.

## Adding up the mood (aggregate)

```ts
export function aggregateSentiment(items): SentimentAggregate {
  const total = items.length;
  if (total === 0) return { bullish: 0, bearish: 0, neutral: 0, confidence: 0 };

  const positive = items.filter((i) => i.sentiment === "POSITIVE").length;
  const negative = items.filter((i) => i.sentiment === "NEGATIVE").length;
  const neutral  = total - positive - negative;

  const avgImpact = items.reduce((s, i) => s + i.impactScore, 0) / total;
  const confidence = Math.round(Math.min(100, 40 + total * 5 + avgImpact * 0.3));

  return {
    bullish: Math.round((positive / total) * 100),
    bearish: Math.round((negative / total) * 100),
    neutral: Math.round((neutral  / total) * 100),
    confidence,
  };
}
```

- Given a pile of analysed articles for one coin, this turns them into the
  percentages the API returns: what share are bullish / bearish / neutral.
- **The empty check first** — if there are no articles, everything is 0. Always
  handle "nothing here" before dividing, or you'd divide by zero.
- **`confidence`** — how much should you trust this reading? We start at 40 and add
  more the **more articles** we have (`total * 5`) and the **more impactful** they
  are (`avgImpact * 0.3`), capped at 100. Idea: an opinion based on 50 strong
  stories is more trustworthy than one based on a single tweet.
- **`Math.round`** everywhere so we return tidy whole numbers, not `31.4285…`.

## The tests

Because everything here is pure, the tests in `analysis.util.spec.ts` just feed in
sentences and check the answer — e.g. "Bitcoin rallies to record high on ETF
approval" must be POSITIVE, and strong SEC/hack/crash text must score higher impact
than a boring update. Simple and rock-solid.

Next: how we actually go and fetch the news →
[04-collecting-news.md](04-collecting-news.md)
