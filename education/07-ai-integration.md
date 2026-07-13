# 7. Calling the Real AI (and Falling Back Safely)

Remember the promise from [lesson 3](03-analysis-heuristics.md)? The v1 keyword
counter was always meant to be temporary. Now the AI service has a **real**
sentiment brain (VADER, in `predictmind-ai`), so this step **wires the two
together**: the collector asks the AI service to analyse each article, and only
uses the v1 heuristic if the AI service can't answer.

This is the moment the journey completes: **v1 keyword (here) → v2 VADER (AI
service) → the news service now calls the AI service, with v1 as a safety net.**

## Why call another service at all?

Because the smart language work lives in the Python AI service (it has the right
tools). Services talk to each other over the network — this is called an
**east-west** call (service-to-service), as opposed to **north-south** (a user
coming in through the gateway). The news service is the AI service's *customer*.

## The client (`ai-analysis.client.ts`)

This little class knows how to phone the AI service.

```ts
async analyzeArticle(title, summary): Promise<AiNewsAnalysis | null> {
  if (!this.isEnabled()) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(`${baseUrl}/internal/ai/news/analyze`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, summary }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as AiNewsAnalysis;
  } catch { return null; }
  finally { clearTimeout(timeout); }
}
```

- **`fetch`** is the built-in way to make an HTTP request (Node has it built in
  now, so no extra library needed).
- **`AbortController` + `setTimeout(..., 3000)`** — a **timeout**. If the AI
  service takes longer than 3 seconds, we give up. Without this, one slow reply
  could freeze collection. `controller.abort()` cancels the request; the
  `signal` connects the controller to `fetch`.
- **Returns `null` on *any* problem** (disabled, bad status, timeout, crash).
  That `null` is the signal to the collector: "I couldn't get a real answer — use
  your backup." This is the heart of a **graceful fallback**: a dependency being
  down must never break us.
- **`finally { clearTimeout(timeout) }`** — always clean up the timer, whether the
  call succeeded or failed, so we don't leave stray timers running.

### Translating the answer (`mapAiResponse`)

The AI service speaks slightly differently from our database: it says
`"positive"` (lowercase) and gives `impact_level` separately. This tiny **pure**
function converts its reply into our stored shape (uppercase enum values):

```ts
export function mapAiResponse(ai) {
  return {
    symbols: ai.symbols ?? [],
    sentiment: ai.sentiment.toUpperCase(),   // "positive" -> "POSITIVE"
    impact: ai.impact_level,                 // "HIGH"
    impactScore: ai.impact,                  // 0-100
  };
}
```

Being pure, it's easy to unit-test (we check "positive" → "POSITIVE", and that a
missing `symbols` becomes `[]`).

## The collector change

```ts
const ai = aiAvailable ? await this.ai.analyzeArticle(title, summary) : null;
const analysis = ai ? mapAiResponse(ai) : this.fallbackAnalysis(text);
```

- If we have an AI answer, use it; otherwise use `fallbackAnalysis` (the old v1
  functions). Same storing code either way.
- We also **count** how many articles were analysed by AI vs fallback and return
  it in the summary — so a quick look at `POST /news/collect` tells us whether the
  AI path is working.

## The bug we hit: slow when the AI is down 🐢

First version of this called `analyzeArticle` for **every** article. That's fine
when the AI service is up. But when we **tested with the AI service stopped**,
each of ~100 articles waited the full 3-second timeout — collection would have
taken *minutes*, and our test request timed out. A dependency being down made us
**slow**, not just "fall back".

### The fix: check once, not per-article

```ts
const aiAvailable = await this.ai.ping();   // one quick 2s health check per run
if (this.ai.isEnabled() && !aiAvailable) {
  this.logger.warn("AI service unavailable; using v1 fallback for this run");
}
// ...then per article:
const ai = aiAvailable ? await this.ai.analyzeArticle(...) : null;
```

- **`ping()`** does a single quick `GET /health` (2-second timeout) at the **start**
  of a run. If the AI service is down, we learn it **once** and skip AI for the
  whole run — instead of discovering it 100 times.
- This is a simple version of a **circuit breaker**: notice a dependency is down
  and stop hammering it. Result: a run with the AI down now takes a few seconds,
  not minutes.

> **Lesson:** "handle failure" isn't only about *correctness* (we did fall back)
> — it's also about *speed*. Always test the **unhappy path** (dependency down),
> not just the happy one. We only found this because we stopped the AI container
> and tried.

## Config + wiring

`.env.example`:
```
AI_SERVICE_URL=http://localhost:8000
AI_ANALYSIS_ENABLED=true
```

`docker-compose.yml` (so the containers can find each other):
```yaml
news:
  environment:
    AI_SERVICE_URL: http://ai:8000      # service name "ai", not localhost
    AI_ANALYSIS_ENABLED: "true"
  depends_on:
    ai:
      condition: service_started
```

- Inside compose, the news container reaches the AI container at **`http://ai:8000`**
  (the service's name on the shared network) — the same "not localhost" rule from
  the market/AI notes.
- **`depends_on: ai`** — start the AI container before news. (It only waits for
  *start*, not *ready*; that's exactly why we also have the `ping()` + fallback —
  belt and suspenders.)

## What we verified ✅

Live, via `docker compose up postgres ai news`:
- **AI up:** `POST /news/collect` → `{ fetched: 100, analyzedByAi: 100,
  analyzedByFallback: 0 }` in ~2s. Every article got real VADER analysis.
- **AI down** (stopped the container): `{ fetched: 90, analyzedByAi: 0,
  analyzedByFallback: 90 }` in ~4s — fast fallback to v1, no hanging.
- Build + lint + 13 unit tests green.

The pipeline is now: **collect → ask AI (VADER) → fall back to v1 if needed →
store → serve.** Epic E7 (News Intelligence) is functionally complete.

Next: the [glossary](08-glossary.md).
