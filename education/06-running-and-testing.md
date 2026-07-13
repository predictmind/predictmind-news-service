# 6. Running It and Testing It for Real

Writing code isn't enough — we run it the way it will really run (in a **Docker
container**, talking to a real database) and prove it works end-to-end with real
news. (Docker basics are in the auth/market notes; here's what's specific to us.)

## The Dockerfile fix we needed

The scaffold's `Dockerfile` didn't copy the `prisma` folder — but this service now
uses Prisma, and the build step `prisma generate` needs `prisma/schema.prisma` to
exist. So we updated it to the same working pattern the market service uses:

```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma          # bring the schema in BEFORE install
RUN npm install               # postinstall runs "prisma generate" — now it works
COPY . .
RUN npm run build

FROM node:20-alpine AS runner
...
COPY prisma ./prisma
RUN npm install --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma  # reuse generated client
COPY --from=builder /app/dist ./dist
EXPOSE 3004
USER node
CMD ["node", "dist/main.js"]
```

Same lessons as before: **two stages** (build fat, ship slim), **`USER node`** so
it doesn't run as the all-powerful root, and **EXPOSE 3004** matching our port
everywhere.

## Starting it with docker compose

From `predictmind-infra`:

```bash
docker compose up --build postgres news
```

- Brings up the database **and** our service together on one private network.
- Inside that network the service reaches the DB at host **`postgres`** (the
  service name), never `localhost` — see the market notes for why that trips
  everyone up once.
- The compose entry passes our settings: `DATABASE_URL` (with `?schema=news`),
  `COLLECT_ENABLED`, etc.

## The ordering rule: create tables first

A brand-new database has no tables. Unlike the market service, our news service
doesn't seed anything on startup, so it boots fine even with empty tables — but any
query would fail until the tables exist. So the order is:

1. Database up.
2. Apply the schema: `npx prisma db push` (dev) or `prisma migrate deploy` (prod).
3. Use the service.

In production this is a small **migration job** that runs once before the service
starts — migrations don't belong inside every running copy of the service.

## The real end-to-end test ✅

Running against the live container + Postgres, with **real** crypto RSS feeds:

1. **`POST /api/v1/news/collect`** → `{ feeds: 4, fetched: 100, stored: 100 }`.
   It really reached CoinDesk/Cointelegraph/Decrypt/Bitcoin Magazine and saved 100
   fresh articles.
2. **`GET /api/v1/news?limit=2`** → real headlines came back, each tagged with a
   sentiment, an impact level, and the coins it mentions.
3. **`GET /api/v1/news/BTC`** → 39 articles that mention Bitcoin.
4. **`GET /api/v1/sentiment/BTC`** → `{ bullish: 31, bearish: 5, neutral: 64,
   confidence: 100 }` — a real mood reading computed from those articles.
5. **`POST /api/v1/news/collect` again** → `{ ..., stored: 0 }`. Nothing new was
   duplicated — proof the `@unique` URL + `upsert` makes collection **idempotent**.

That last step is the important one: it shows we can run collection over and over
(which the 30-minute timer will do) without ever piling up duplicates.

## What the automated tests cover

`analysis.util.spec.ts` tests the v1 brain (sentiment, impact, symbol detection,
aggregation) with fixed sentences — 11 tests, all pure and fast. Build + lint +
tests all pass in CI on every push.

> **Why not test the collector against real feeds in CI?** Real feeds change every
> hour and need the internet, so a test using them would be **flaky** (sometimes
> pass, sometimes fail for no code reason). We keep the *logic* (pure functions)
> well-tested, and verify the *live* fetching by hand, as above. If we wanted an
> automated collector test, we'd feed it a fake local RSS file instead of the real
> internet.

Next: the dictionary →
[07-glossary.md](07-glossary.md)
