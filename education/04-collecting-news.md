# 4. Collecting the News (`collector.service.ts`)

This is the worker that goes out to the news sites, reads the latest stories, runs
each through our v1 brain (lesson 3), and saves the new ones.

## The feed list

```ts
const DEFAULT_FEEDS = [
  "https://www.coindesk.com/arc/outboundfeeds/rss/",
  "https://cointelegraph.com/rss",
  "https://bitcoinmagazine.com/feed",
  "https://decrypt.co/feed",
];
```

- These are four well-known crypto news sites' **RSS feeds** — free, no key needed.
- But look how they're used:

```ts
private feeds(): string[] {
  const raw = this.config.get<string>("NEWS_FEEDS", "");
  const list = raw.split(",").map((f) => f.trim()).filter((f) => f.length > 0);
  return list.length > 0 ? list : DEFAULT_FEEDS;
}
```

- If someone sets a `NEWS_FEEDS` **setting** (comma-separated URLs), we use those;
  otherwise we fall back to the defaults. **Why?** So we can change which sites we
  read **without editing code** — just change a setting. Great for testing (point
  it at a fake feed) or adding sources later.

## The reader tool

```ts
private readonly parser = new Parser({ timeout: 10000 });
```

- **`Parser`** comes from the `rss-parser` library. RSS is written in **XML** (a
  tag-based text format); this library downloads a feed and hands us a tidy list of
  articles, so we don't have to untangle XML ourselves.
- **`timeout: 10000`** — give up on a feed after 10 seconds. **Why?** If one site
  is slow or down, we don't want our whole collection to hang forever waiting.

> **Why a library instead of writing our own?** Parsing XML correctly (there are
> several RSS variants) is fiddly and already solved. `rss-parser` is popular and
> battle-tested. Reinventing it would be slow and buggy for no benefit.

## Doing one collection run

```ts
async collectOnce(): Promise<CollectSummary> {
  const feeds = this.feeds();
  let fetched = 0;
  let stored = 0;

  for (const url of feeds) {
    try {
      const feed = await this.parser.parseURL(url);
      const sourceName = feed.title ?? url;
      for (const item of feed.items) {
        if (!item.link || !item.title) continue;
        fetched += 1;
        const created = await this.storeItem(sourceName, item);
        if (created) stored += 1;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown error";
      this.logger.warn(`Feed failed ${url}: ${message}`);
    }
  }

  await this.snapshotAllSymbols();
  this.logger.log(`Collection complete: ${stored} new of ${fetched} fetched ...`);
  return { feeds: feeds.length, fetched, stored };
}
```

- **Loop feeds, then loop the articles inside each feed.**
- **`if (!item.link || !item.title) continue;`** — skip junk entries with no link
  or title. `continue` means "skip to the next one".
- **`try/catch` around each feed** — if CoinDesk is down, we log a warning and move
  on to the next site. One broken feed must not stop the others. (Same
  **fault-tolerant** idea as the market sync.)
- **We count two things:** `fetched` (how many we looked at) and `stored` (how many
  were actually *new*). Returning both makes testing and monitoring clear.
- After saving, **`snapshotAllSymbols()`** records each coin's current mood (see
  below).

## Saving one article (and not twice)

```ts
private async storeItem(source, item): Promise<boolean> {
  const title = item.title as string;
  const url = item.link as string;
  const summary = item.contentSnippet ?? null;
  const text = `${title} ${summary ?? ""}`;

  const symbols     = detectSymbols(text);
  const sentiment   = classifySentiment(text);
  const impactScore = scoreImpact(text);
  const impact      = impactBucket(impactScore);
  const publishedAt = item.isoDate ? new Date(item.isoDate) : new Date();

  const existing = await this.prisma.newsEvent.findUnique({
    where: { url }, select: { id: true },
  });

  await this.prisma.newsEvent.upsert({
    where: { url },
    update: { symbols, sentiment, impact, impactScore },
    create: { title, summary, source, url, symbols, sentiment, impact, impactScore, publishedAt },
  });

  return existing === null;
}
```

- We build the **text** to analyse from the title + summary, then run our three v1
  functions from lesson 3.
- **`upsert`** = "update if it exists, otherwise insert". The key is the **`url`**
  (which we made `@unique`). So:
  - First time we see a story → it's created.
  - Next run, same story → it's updated (re-analysed), **not duplicated**.
- This makes collection **idempotent**: run it 100 times, you won't get duplicate
  articles. (We proved this in testing — the second run stored 0 new rows.)
- **Why check `existing` first?** `upsert` alone won't tell us whether it created or
  updated. We peek beforehand just so we can **count** genuinely new articles for
  the summary. (A tiny extra read; fine here. If we needed max speed we could rely
  on database return values instead.)

## Recording the mood over time

```ts
private async snapshotAllSymbols(): Promise<void> {
  for (const symbol of Object.keys(COIN_ALIASES)) {
    const events = await this.prisma.newsEvent.findMany({
      where: { symbols: { has: symbol } },
      orderBy: { publishedAt: "desc" },
      take: 50,
      select: { sentiment: true, impactScore: true },
    });
    if (events.length === 0) continue;

    const agg = aggregateSentiment(events);
    await this.prisma.sentimentScore.create({ data: { coinSymbol: symbol, source: "news",
      bullishPercent: agg.bullish, bearishPercent: agg.bearish,
      neutralPercent: agg.neutral, confidenceScore: agg.confidence } });
  }
}
```

- For each coin, grab its **50 most recent** articles, aggregate them (lesson 3),
  and save one **snapshot row**. Over days this builds a history we can chart.
- **`{ has: symbol }`** is how Prisma asks "does this article's `symbols` list
  contain BTC?".
- **`take: 50`** — only recent news matters for "today's mood"; ancient stories
  shouldn't drag the number around.

## Doing it automatically (the timer)

```ts
@Cron(CronExpression.EVERY_30_MINUTES)
async scheduledCollect(): Promise<void> {
  if (this.config.get<string>("COLLECT_ENABLED", "true") !== "true") return;
  await this.collectOnce();
}
```

- **`@Cron(...EVERY_30_MINUTES)`** — same scheduler idea as the market service's
  sync: every 30 minutes, fetch fresh news automatically. News doesn't change every
  second, so 30 minutes is plenty (and polite to the news sites).
- **`COLLECT_ENABLED`** — an on/off switch read from settings, compared to the exact
  text `"true"` (settings arrive as strings). We keep it off in tests so nothing
  hits the internet unexpectedly; the manual `POST /news/collect` still works
  regardless.

Next: how the outside world reads this data →
[05-serving-endpoints.md](05-serving-endpoints.md)
