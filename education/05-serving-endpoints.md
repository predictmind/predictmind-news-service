# 5. Serving the News (the API)

Now we hand the stored news to whoever asks. Two small pieces: a **service** that
reads the database (`news.service.ts`) and **controllers** that map web addresses
to it (`news.controller.ts`, `sentiment.controller.ts`).

Reminder of the pattern (from the auth notes): **Controller** = the doors (URLs),
**Service** = the brain that does the work.

## The reader service (`news.service.ts`)

```ts
list(query: ListNewsQueryDto): Promise<NewsEvent[]> {
  const limit = query.limit ?? 50;
  return this.prisma.newsEvent.findMany({
    where: query.sentiment ? { sentiment: query.sentiment as NewsSentiment } : undefined,
    orderBy: { publishedAt: "desc" },
    take: limit,
  });
}
```

- **`findMany`** = "get many rows". `orderBy publishedAt desc` = newest first.
- **`take: limit`** = return at most `limit` rows (default 50). **Why a limit?**
  Without one, asking for "all news" could return thousands of rows and be slow.
  Always cap list endpoints.
- **`where: ... ? ... : undefined`** — if the caller asked for a sentiment, filter
  by it; otherwise (`undefined`) don't filter. One line, two behaviours.

```ts
listBySymbol(symbol: string, limit = 50): Promise<NewsEvent[]> {
  return this.prisma.newsEvent.findMany({
    where: { symbols: { has: symbol.toUpperCase() } },
    orderBy: { publishedAt: "desc" },
    take: limit,
  });
}
```

- Filters to articles whose `symbols` list **has** the coin. `toUpperCase()` so
  `/news/btc` and `/news/BTC` both work.

```ts
async sentimentForSymbol(symbol: string): Promise<SentimentAggregate> {
  const events = await this.prisma.newsEvent.findMany({
    where: { symbols: { has: symbol.toUpperCase() } },
    orderBy: { publishedAt: "desc" }, take: 50,
    select: { sentiment: true, impactScore: true },
  });
  return aggregateSentiment(events.map((e) => ({ sentiment: e.sentiment, impactScore: e.impactScore })));
}
```

- Grabs a coin's recent news and reuses `aggregateSentiment` (lesson 3) to return
  `{ bullish, bearish, neutral, confidence }`.
- **`select: { sentiment, impactScore }`** — we only fetch the two columns we need,
  not the whole article. Smaller, faster.
- **Note:** we compute this **live** from `news_events` rather than reading the
  saved snapshots. Live is always current; the snapshots (lesson 4) are for
  *history/charts*. Two valid uses of the same numbers.

## The controllers

### /news/* (`news.controller.ts`)

```ts
@Get()                    list(@Query() query)       → GET /api/v1/news
@Post("collect")          collect()                  → POST /api/v1/news/collect
@Get("sentiment/:symbol") sentiment(@Param ...)      → GET /api/v1/news/sentiment/:symbol
@Get(":symbol")           bySymbol(@Param ...)       → GET /api/v1/news/:symbol
```

- **`@Query()`** reads `?sentiment=POSITIVE&limit=10` from the URL; **`@Param`**
  reads the `:symbol` part of the path.
- **`@Post("collect")` with `@HttpCode(200)`** — a manual "collect now" button.
  It's a POST because it *does* something, but we return `200 OK` (not `201
  Created`) because it isn't creating one new thing to hand back.

#### The routing gotcha (important!)

Look at the order: `sentiment/:symbol` is declared **before** `:symbol`. Here's why
that matters:

- `:symbol` is a **wildcard** — it matches any single path piece. So `GET
  /news/sentiment/BTC`... wait, that's two pieces (`sentiment` then `BTC`), while
  `:symbol` is one piece, so they don't clash. But a request to `GET /news/anything`
  *would* be caught by `:symbol`.
- The rule of thumb: **specific routes must come before wildcard routes.** NestJS
  checks them in the order you write them. If `:symbol` came first and someone had
  a coin literally named "sentiment", it could swallow the wrong request. Declaring
  the specific `sentiment/:symbol` first keeps everything unambiguous.

> This is a classic beginner bug: a `/:id` route accidentally catching `/special`.
> Order your routes specific → general.

### /sentiment/* (`sentiment.controller.ts`)

```ts
@Controller("sentiment")
export class SentimentController {
  @Get(":symbol") forSymbol(@Param("symbol") symbol) { return this.news.sentimentForSymbol(symbol); }
}
```

- The API spec says this service owns **both** `/news/*` and `/sentiment/*`. Since
  `/sentiment` is a different top-level path, it gets its **own controller**. It
  reuses the same `NewsService` method — no duplicated logic.

## Checking the query input (the DTO)

```ts
export class ListNewsQueryDto {
  @IsOptional() @IsIn(["POSITIVE","NEGATIVE","NEUTRAL"]) sentiment?: string;
  @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(1) @Max(200) limit?: number;
}
```

- A **DTO** ("Data Transfer Object") describes the allowed input and its rules; the
  global `ValidationPipe` enforces them **before** our code runs.
- **`@IsIn([...])`** — sentiment must be one of the three words, or the request is
  rejected with a clear error. No garbage reaches the database query.
- **`@Transform(({value}) => Number(value))`** — everything in a URL is text, so
  `?limit=10` arrives as the string `"10"`. This turns it into the number `10` so
  `@IsInt/@Min/@Max` can check it. Then `@Max(200)` stops someone asking for a
  million rows.

> **Why validate at all?** Never trust input from the outside world. Validation is
> a friendly bouncer: it turns bad requests into tidy 400 errors instead of weird
> crashes or slow queries deep inside.

Next: running the whole thing in Docker and the real test →
[06-running-and-testing.md](06-running-and-testing.md)
