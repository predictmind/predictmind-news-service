import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron, CronExpression } from "@nestjs/schedule";
import Parser from "rss-parser";
import { PrismaService } from "../prisma/prisma.service";
import {
  aggregateSentiment,
  classifySentiment,
  COIN_ALIASES,
  detectSymbols,
  impactBucket,
  scoreImpact,
} from "./analysis.util";

// Free, no-API-key crypto news RSS feeds. Override with the NEWS_FEEDS env var.
const DEFAULT_FEEDS = [
  "https://www.coindesk.com/arc/outboundfeeds/rss/",
  "https://cointelegraph.com/rss",
  "https://bitcoinmagazine.com/feed",
  "https://decrypt.co/feed",
];

export interface CollectSummary {
  feeds: number;
  fetched: number;
  stored: number;
}

@Injectable()
export class CollectorService {
  private readonly logger = new Logger(CollectorService.name);
  private readonly parser = new Parser({ timeout: 10000 });

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private feeds(): string[] {
    const raw = this.config.get<string>("NEWS_FEEDS", "");
    const list = raw
      .split(",")
      .map((f) => f.trim())
      .filter((f) => f.length > 0);
    return list.length > 0 ? list : DEFAULT_FEEDS;
  }

  /** Scheduled collection every 30 minutes when enabled. */
  @Cron(CronExpression.EVERY_30_MINUTES)
  async scheduledCollect(): Promise<void> {
    if (this.config.get<string>("COLLECT_ENABLED", "true") !== "true") {
      return;
    }
    await this.collectOnce();
  }

  /** Fetch every feed, analyse each article, store new ones, snapshot sentiment. */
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
    this.logger.log(
      `Collection complete: ${stored} new of ${fetched} fetched across ${feeds.length} feed(s)`,
    );
    return { feeds: feeds.length, fetched, stored };
  }

  /** Analyse and upsert one article. Returns true if it was newly created. */
  private async storeItem(
    source: string,
    item: Parser.Item,
  ): Promise<boolean> {
    const title = item.title as string;
    const url = item.link as string;
    const summary = item.contentSnippet ?? null;
    const text = `${title} ${summary ?? ""}`;

    const symbols = detectSymbols(text);
    const sentiment = classifySentiment(text);
    const impactScore = scoreImpact(text);
    const impact = impactBucket(impactScore);
    const publishedAt = item.isoDate
      ? new Date(item.isoDate)
      : new Date();

    const existing = await this.prisma.newsEvent.findUnique({
      where: { url },
      select: { id: true },
    });

    await this.prisma.newsEvent.upsert({
      where: { url },
      update: { symbols, sentiment, impact, impactScore },
      create: {
        title,
        summary,
        source,
        url,
        symbols,
        sentiment,
        impact,
        impactScore,
        publishedAt,
      },
    });

    return existing === null;
  }

  /** Write a fresh sentiment snapshot for every coin we track. */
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
      await this.prisma.sentimentScore.create({
        data: {
          coinSymbol: symbol,
          source: "news",
          bullishPercent: agg.bullish,
          bearishPercent: agg.bearish,
          neutralPercent: agg.neutral,
          confidenceScore: agg.confidence,
        },
      });
    }
  }
}
