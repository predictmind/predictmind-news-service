# 8. Glossary (the dictionary)

News-specific words used in these notes. General coding words (server, API,
database, Prisma, module, controller, service, DTO, decorator, async/await, Docker,
port, CI, upsert, cron, idempotent...) are defined in the auth and market service
glossaries:
- [auth glossary](../../predictmind-auth-service/education/09-glossary.md)
- [market glossary](../../predictmind-market-service/education/08-glossary.md)

| Word | Simple meaning |
| --- | --- |
| **News event** | One collected news article (a row in `news_events`). |
| **RSS** | A free, machine-readable list of a website's latest articles. |
| **Feed** | One RSS source (e.g. CoinDesk's RSS URL). |
| **rss-parser** | The library that downloads a feed and hands us tidy article objects. |
| **XML** | A tag-based text format RSS is written in. |
| **Scraping** | Pulling data out of a full web page (messy); we use RSS instead. |
| **Sentiment** | Whether a story sounds good, bad, or neutral for prices. |
| **Bullish / Bearish** | Market slang for "expecting prices up" / "expecting prices down". |
| **Impact** | How market-moving a story is: LOW / MEDIUM / HIGH / CRITICAL. |
| **Impact score** | A 0–100 number behind the impact level. |
| **Heuristic** | A simple rule-of-thumb method (our v1 keyword counting). |
| **Keyword method** | Judging text by counting known good/bad words. |
| **Pure function** | A function whose output depends only on its input; easy to test. |
| **Tokenize** | Chop text into individual lowercase words. |
| **Regex** | A pattern for matching text (we use one to grab words). |
| **Clamp** | Force a number to stay within a range (0–100 here). |
| **Alias** | An everyday name for a coin (e.g. "bitcoin" for BTC). |
| **Symbol** | A coin's short code (BTC, ETH). Stored as text, not a foreign key. |
| **Aggregate** | Combine many articles into one summary (the % mood). |
| **Confidence** | How much to trust a mood reading (more/stronger news → higher). |
| **Enum** | A fixed list of allowed values (sentiment, impact). |
| **Text array (`String[]`)** | A list stored in one column (the coins an article mentions). |
| **`@unique` (on url)** | Rule that no two rows share a URL — our duplicate blocker. |
| **Snapshot** | A saved mood reading at one moment, for building history/charts. |
| **Decimal** | An exact decimal number type (used for percentages). |
| **Fault-tolerant** | If one feed fails, the rest still work. |
| **Fallback** | The backup used when the preferred option is unavailable (v1 heuristic when the AI service is absent). |
| **east-west call** | One service calling another service directly (vs a user coming in through the gateway = north-south). |
| **fetch** | The built-in way to make an HTTP request from Node. |
| **Timeout** | Giving up on a slow call after a set time (3s for analyze, 2s for ping). |
| **AbortController** | The tool used to cancel a `fetch` when the timeout fires. |
| **ping / health check** | A quick "are you alive?" call before relying on a service. |
| **Circuit breaker** | Noticing a dependency is down and stopping calls to it (our once-per-run check). |
| **Graceful fallback** | Keep working (with a backup) when a dependency fails. |
| **Happy / unhappy path** | The case where things work / where a dependency is down. Test both. |

Back to the [index](README.md).
