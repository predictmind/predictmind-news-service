# 1. What Is the News Service?

## The idea

Prices don't move in a vacuum. When good news lands ("a big company now accepts
Bitcoin"), people tend to buy; when bad news lands ("an exchange got hacked"),
people tend to sell. If our platform can *read the news* and measure the **mood**,
our strategies can make smarter decisions.

So this service does four jobs:

1. **Collect** — grab the latest stories from crypto news sites.
2. **Analyse** — decide if each story is POSITIVE, NEGATIVE or NEUTRAL, how
   **impactful** it is, and which **coins** it's about.
3. **Store** — save the results so we don't process the same story twice.
4. **Serve** — answer questions like "show me BTC news" or "what's the mood on ETH?"

## New word: RSS

**RSS** is a simple, free way websites publish their latest articles as a tidy
list a computer can read. Think of it as a newspaper that hands you a **clean list
of headlines + links** instead of a fancy web page you'd have to untangle.

> **Why RSS and not "scraping" the websites?** Scraping means downloading the full
> web page and trying to dig the article out of all the buttons and ads — messy and
> it breaks whenever the site changes its design. RSS is designed to be read by
> machines, needs **no API key**, and is stable. That's why we chose it. (Some paid
> news APIs exist and are richer, but they cost money and need keys; RSS is perfect
> for a free first version.)

## The important part: this is a TEAM of two services

Reading news and *truly understanding* language are different sized jobs:

- **This service (`news-service`, NestJS, port 3004)** does the **collecting,
  storing, and serving**. It's the librarian: fetch the papers, file them, hand
  them out.
- **The AI service (`predictmind-ai`, Python, port 8000)** will later do the
  **deep language understanding** — real sentiment and impact using machine
  learning. That's the professor who reads carefully and gives an expert opinion.

Why split them? Because heavy AI/math work is slow and memory-hungry. If it ran
inside this service, every news request could freeze while the AI thinks. Keeping
them separate means the librarian stays fast, and the professor can take their
time on their own machine. (This matches the platform's architecture doc.)

### So what does "analyse" mean *right now*?

The AI service doesn't do news yet. To make this service **useful today**, we
built a small **version-1 (v1)** analyser inside it: a simple **keyword** method
(explained in [lesson 3](03-analysis-heuristics.md)). It's not as smart as real
AI, but it's honest, fast, and testable. Later, the collector will call the AI
service instead, and the v1 method becomes the backup. We built it this way *on
purpose* so that swap is easy.

> This is a normal, healthy way to build: get a **simple working version first**,
> prove the whole pipeline (collect → analyse → store → serve) end-to-end, then
> upgrade the smartest part later. You'll see this story continue in lesson 3.

## What we built (the files)

```text
src/
  prisma/         → connection to the database (same pattern as other services)
  news/
    analysis.util.ts       → the v1 "is this good/bad news?" brain (pure functions)
    collector.service.ts   → fetches RSS feeds, analyses, stores, runs on a timer
    news.service.ts        → reads stored news back out
    news.controller.ts     → the /news/* web addresses
    sentiment.controller.ts→ the /sentiment/* web addresses
    dto/                   → rules for query parameters
  health/         → the "I'm alive" endpoint
```

Next: the database that remembers everything →
[02-database-and-prisma.md](02-database-and-prisma.md)
