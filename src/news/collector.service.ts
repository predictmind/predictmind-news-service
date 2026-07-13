import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron, CronExpression } from "@nestjs/schedule";
import Parser from "rss-parser";
import { PrismaService } from "../prisma/prisma.service";
import { AiAnalysisClient, mapAiResponse, StoredAnalysis } from "./ai-analysis.client";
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
  analyzedByAi: number;
  analyzedByFallback: number;
}

@Injectable()
export class CollectorService {
  private readonly logger = new Logger(CollectorService.name);
  private readonly parser = new Parser({ timeout: 10000 });

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly ai: AiAnalysisClient,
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
    let analyzedByAi = 0;
    let analyzedByFallback = 0;

    // One health check per run: if the AI service is down we skip it entirely
    // and use the v1 fallback, instead of timing out on every single article.
    const aiAvailable = await this.ai.ping();
    if (this.ai.isEnabled() && !aiAvailable) {
      this.logger.warn("AI service unavailable; using v1 fallback for this run");
    }

    for (const url of feeds) {
      try {
        const feed = await this.parser.parseURL(url);
        const sourceName = feed.title ?? url;
        for (const item of feed.items) {
          if (!item.link || !item.title) continue;
          fetched += 1;
          const result = await this.storeItem(sourceName, item, aiAvailable);
          if (result.created) stored += 1;
          if (result.usedAi) analyzedByAi += 1;
          else analyzedByFallback += 1;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "unknown error";
        this.logger.warn(`Feed failed ${url}: ${message}`);
      }
    }

    await this.snapshotAllSymbols();
    this.logger.log(
      `Collection complete: ${stored} new of ${fetched} fetched across ${feeds.length} feed(s) ` +
        `(AI: ${analyzedByAi}, fallback: ${analyzedByFallback})`,
    );
    return { feeds: feeds.length, fetched, stored, analyzedByAi, analyzedByFallback };
  }

  /**
   * Analyse one article (AI service first, v1 heuristic as fallback) and upsert.
   * Returns whether it was newly created and which analyser produced the result.
   */
  private async storeItem(
    source: string,
    item: Parser.Item,
    aiAvailable: boolean,
  ): Promise<{ created: boolean; usedAi: boolean }> {
    const title = item.title as string;
    const url = item.link as string;
    const summary = item.contentSnippet ?? null;
    const text = `${title} ${summary ?? ""}`;
    const publishedAt = item.isoDate ? new Date(item.isoDate) : new Date();

    // Prefer the AI service's real analysis; fall back to the local v1 heuristic.
    const ai = aiAvailable ? await this.ai.analyzeArticle(title, summary) : null;
    const usedAi = ai !== null;
    const analysis: StoredAnalysis = ai
      ? mapAiResponse(ai)
      : this.fallbackAnalysis(text);

    const existing = await this.prisma.newsEvent.findUnique({
      where: { url },
      select: { id: true },
    });

    await this.prisma.newsEvent.upsert({
      where: { url },
      update: {
        symbols: analysis.symbols,
        sentiment: analysis.sentiment,
        impact: analysis.impact,
        impactScore: analysis.impactScore,
      },
      create: {
        title,
        summary,
        source,
        url,
        symbols: analysis.symbols,
        sentiment: analysis.sentiment,
        impact: analysis.impact,
        impactScore: analysis.impactScore,
        publishedAt,
      },
    });

    return { created: existing === null, usedAi };
  }

  /** V1 keyword analysis, used when the AI service is unavailable. */
  private fallbackAnalysis(text: string): StoredAnalysis {
    const impactScore = scoreImpact(text);
    return {
      symbols: detectSymbols(text),
      sentiment: classifySentiment(text),
      impact: impactBucket(impactScore),
      impactScore,
    };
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
