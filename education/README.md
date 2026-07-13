# 📚 PredictMind News Service — Learn It Like You're 10

Hello! 👋 This service is the platform's **ears**. It listens to crypto news
websites, works out whether each story sounds good or bad for a coin, and remembers
it all so the rest of PredictMind can ask "what's the mood around Bitcoin today?"

These notes are your **textbook**. Read them in order and you'll understand every
line — **what** it does, **how** to write it, **why** we wrote it that way, and
what **other options** we could have picked.

> New to words like *server*, *API*, *database*, *Prisma*, *module*, *DTO*,
> *decorator*, *Docker*? The auth service's notes teach those from scratch
> (`predictmind-auth-service/education/`). This folder builds on them and only
> re-explains the **news-specific** parts.

## What does this service do?

1. **Collect** news from public crypto websites (via their RSS feeds).
2. **Analyse** each story: is it POSITIVE/NEGATIVE/NEUTRAL, how big is its impact,
   and which coins does it mention?
3. **Store** it so nothing is fetched twice.
4. **Serve** it: list news, news per coin, and a coin's overall "mood" (sentiment).

```text
 Crypto news sites          This service (port 3004)
 ┌───────────────┐  RSS   ┌───────────────────────────┐   saves   ┌──────────┐
 │ CoinDesk       │ ─────▶ │ Collector → Analyse (v1)  │ ────────▶ │ Database │
 │ Cointelegraph  │        │ ↑ later: ask the AI svc   │           │  (news)  │
 │ Decrypt ...    │        └──────────┬────────────────┘           └────┬─────┘
 └───────────────┘                    │ serves                          │
                                       ▼                                 │
                    GET /news, /news/:symbol, /sentiment/:symbol ◀───────┘
```

## Read in order

| # | File | What you'll learn |
| --- | --- | --- |
| 1 | [01-overview.md](01-overview.md) | What news intelligence is, and why it's split across TWO services |
| 2 | [02-database-and-prisma.md](02-database-and-prisma.md) | The tables (news_events, sentiment_scores) and why we store symbols, not a foreign key |
| 3 | [03-analysis-heuristics.md](03-analysis-heuristics.md) | The v1 keyword sentiment/impact engine — and why it's only "version 1" |
| 4 | [04-collecting-news.md](04-collecting-news.md) | Fetching RSS feeds, avoiding duplicates, and the timer |
| 5 | [05-serving-endpoints.md](05-serving-endpoints.md) | The API: listing, per-coin, sentiment, and a routing gotcha |
| 6 | [06-running-and-testing.md](06-running-and-testing.md) | Running it in Docker and the real end-to-end test |
| 7 | [07-ai-integration.md](07-ai-integration.md) | Calling the AI service for real sentiment, with a safe v1 fallback |
| 8 | [08-glossary.md](08-glossary.md) | Dictionary of every news-specific word |

Start with [01-overview.md](01-overview.md). 🚀
