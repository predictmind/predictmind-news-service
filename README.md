# predictmind-news-service

PredictMind **news** microservice — News and social sentiment intelligence (Epic E7).

Part of the PredictMind platform (microservices architecture). Product and
architecture documentation lives in the private
[`predictmind/app`](https://github.com/predictmind/app) repository. Beginner-friendly
walkthroughs are in [`education/`](education/README.md).

## Tech stack

- NestJS + TypeScript
- Prisma → PostgreSQL (own `news` schema)
- Collects news from public crypto RSS feeds (`rss-parser`)
- v1 keyword sentiment/impact analysis (the Python AI service replaces this later)
- Default port `3004`, routed by the gateway under `/api/v1/news` and `/api/v1/sentiment`

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/v1/news?sentiment=&limit=` | List recent news (optional sentiment filter) |
| POST | `/api/v1/news/collect` | Manually run one collection from all feeds (also runs every 30 min when `COLLECT_ENABLED=true`) |
| GET | `/api/v1/news/sentiment/:symbol` | News-derived sentiment for a coin |
| GET | `/api/v1/news/:symbol` | News mentioning a specific coin |
| GET | `/api/v1/sentiment/:symbol` | Aggregated sentiment `{ bullish, bearish, neutral, confidence }` |
| GET | `/api/v1/health` | Health check |

Sentiment classes: `POSITIVE, NEGATIVE, NEUTRAL`. Impact levels: `LOW, MEDIUM, HIGH, CRITICAL`.

## Getting started

```bash
cp .env.example .env          # set DATABASE_URL
npm install                   # also runs `prisma generate`
npm run prisma:migrate        # create tables (needs Postgres)
npm run start:dev
```

Interactive API docs (Swagger UI): `http://localhost:3004/api/docs`.

### Configuration

- `NEWS_FEEDS` — comma-separated RSS URLs; blank uses built-in crypto defaults.
- `COLLECT_ENABLED` — when `true`, a cron job collects news every 30 minutes.
- `AI_SERVICE_URL` / `AI_ANALYSIS_ENABLED` — the Python AI service used for real sentiment/impact (S7.2/S7.3). If unset or unreachable, collection falls back to the built-in v1 heuristic.

### Run with Docker (recommended)

The whole stack runs via the compose file in
[`predictmind-infra`](https://github.com/predictmind/predictmind-infra):

```bash
docker compose up --build postgres news
```

Inside the compose network the service reaches the database at host `postgres`.
On a fresh database, apply the schema before first use (`prisma migrate deploy` /
`prisma db push`).

## Quality & security

CI (lint + test + build), CodeQL code scanning, and Dependabot run on every push and PR.

## License

Proprietary — © PredictMind. All rights reserved.
