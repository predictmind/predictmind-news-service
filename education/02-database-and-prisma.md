# 2. The Database (Prisma Schema)

We remember news in a database so it survives restarts and other services can read
it. We describe our tables in `prisma/schema.prisma`, and **Prisma** turns that
description into real tables plus a typed helper for our code. (Prisma basics are
in the auth notes; here we focus on *our* tables.)

## Setting the scene

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}
```

- **`provider = "postgresql"`** — we use PostgreSQL, same as every service.
- **`url = env("DATABASE_URL")`** — the address of the database is read from a
  setting, not hard-coded. Our setting ends with `?schema=news`, which means this
  service keeps its tables in its **own private drawer** called `news`, separate
  from the market service's `market` drawer. One database, many labelled drawers.

## Two "labels" for news (enums)

```prisma
enum NewsSentiment { POSITIVE  NEGATIVE  NEUTRAL }
enum NewsImpact    { LOW  MEDIUM  HIGH  CRITICAL }
```

- An **enum** is a **fixed list of allowed values**. Sentiment can only ever be one
  of those three words — you can't accidentally save "happyish". This matches the
  requirements (FR-010 sentiment classes, FR-011 impact levels).
- **Why an enum and not just text?** It stops typos and nonsense values, and the
  database can store it compactly. If we used free text, one service might write
  "positive" and another "Positive" and our counts would break.

## Table 1: news_events (one row per article)

```prisma
model NewsEvent {
  id          String        @id @default(uuid()) @db.Uuid
  title       String
  summary     String?
  source      String
  url         String        @unique
  symbols     String[]
  sentiment   NewsSentiment @default(NEUTRAL)
  impact      NewsImpact    @default(LOW)
  impactScore Int           @default(0)
  publishedAt DateTime
  createdAt   DateTime      @default(now())

  @@index([publishedAt])
  @@index([sentiment])
  @@map("news_events")
}
```

Field by field:

- **`id ... @default(uuid())`** — a long random unique ID for each article. UUIDs
  are hard to guess and don't clash even across machines.
- **`title`** — the headline.
- **`summary String?`** — a short blurb. The **`?`** means it's **optional** (some
  feeds don't include one), so it can be empty.
- **`source`** — which site it came from (e.g. "Cointelegraph").
- **`url String @unique`** — the article's web link. **`@unique`** is the star of
  this table: it means no two rows can have the same URL. That's how we avoid
  saving the same story twice — the URL is our "have we seen this?" fingerprint.
- **`symbols String[]`** — the list of coins the article mentions, e.g.
  `["BTC","ETH"]`. The `[]` makes it a **list** (Postgres text array).
- **`sentiment` / `impact` / `impactScore`** — the results of our analysis
  (good/bad, how big, and a 0–100 number). Defaults are the calm values
  (NEUTRAL / LOW / 0) so a row is always valid even before analysis.
- **`publishedAt`** — when the *article* was published (from the feed).
- **`createdAt @default(now())`** — when *we* saved it. Two different times!
- **`@@index([publishedAt])` and `@@index([sentiment])`** — an **index** is like
  the tabs in a phone book; it makes "newest first" and "only positive" queries
  fast. We add indexes on the columns we sort/filter by.
- **`@@map("news_events")`** — call the real table `news_events` (snake_case is the
  usual database style) even though our code uses `NewsEvent`.

### The interesting decision: why `symbols` (a list) and not a foreign key?

The design doc's `sentiment_scores` table has a `coin_id` that points at the coins
table. But the **coins table lives in the *market* service's drawer**, and our
microservices rule is: **each service owns its own data; no shared tables, no
cross-service foreign keys.** If the news service pointed a foreign key at the
market service's table, the two services would be glued together — you couldn't
deploy or change one without the other.

So instead we store the coin **symbol as text** (`"BTC"`). It's a tiny, stable
label everyone agrees on. `GET /news/BTC` then just asks "which articles have
`BTC` in their `symbols` list?" — no join across services needed.

> **Trade-off:** a plain string isn't checked by the database the way a foreign key
> is (nothing stops us writing a symbol that no longer exists). We accept that in
> exchange for keeping the services independent — the right call for microservices.
> We document this as a deliberate deviation from the doc's single-database sketch.

## Table 2: sentiment_scores (mood snapshots over time)

```prisma
model SentimentScore {
  id              String   @id @default(uuid()) @db.Uuid
  coinSymbol      String
  source          String   @default("news")
  bullishPercent  Decimal  @db.Decimal(5, 2)
  bearishPercent  Decimal  @db.Decimal(5, 2)
  neutralPercent  Decimal  @db.Decimal(5, 2)
  confidenceScore Decimal  @db.Decimal(5, 2)
  createdAt       DateTime @default(now())

  @@index([coinSymbol, createdAt])
  @@map("sentiment_scores")
}
```

- This stores a **snapshot** of a coin's mood at a moment in time (e.g. "BTC at
  9am: 60% bullish"). We write one every time collection runs, so later we can draw
  a **chart of mood over time**.
- **`Decimal @db.Decimal(5, 2)`** — a number with up to 5 digits and 2 after the
  dot (so 0.00–100.00). **Why Decimal and not a normal float?** Floats can be
  slightly wrong (0.1 + 0.2 ≠ 0.3 exactly). For percentages we want exact, tidy
  numbers, so we use Decimal.
- **`@@index([coinSymbol, createdAt])`** — makes "BTC's mood history, newest first"
  fast.

## How these tables get created

Prisma reads this file and creates the tables with `prisma migrate deploy` (or
`prisma db push` for quick local dev). **Important:** the tables must exist *before*
the service tries to use them — more on that ordering in
[lesson 6](06-running-and-testing.md).

Next: the little brain that reads a headline and judges it →
[03-analysis-heuristics.md](03-analysis-heuristics.md)
