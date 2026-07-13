import { Injectable } from "@nestjs/common";
import { NewsEvent, NewsSentiment } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { aggregateSentiment, SentimentAggregate } from "./analysis.util";
import { ListNewsQueryDto } from "./dto/list-news-query.dto";

@Injectable()
export class NewsService {
  constructor(private readonly prisma: PrismaService) {}

  /** List recent news, newest first, optionally filtered by sentiment. */
  list(query: ListNewsQueryDto): Promise<NewsEvent[]> {
    const limit = query.limit ?? 50;
    return this.prisma.newsEvent.findMany({
      where: query.sentiment
        ? { sentiment: query.sentiment as NewsSentiment }
        : undefined,
      orderBy: { publishedAt: "desc" },
      take: limit,
    });
  }

  /** News mentioning a specific coin symbol, newest first. */
  listBySymbol(symbol: string, limit = 50): Promise<NewsEvent[]> {
    return this.prisma.newsEvent.findMany({
      where: { symbols: { has: symbol.toUpperCase() } },
      orderBy: { publishedAt: "desc" },
      take: limit,
    });
  }

  /**
   * Live aggregated sentiment for a coin, computed from its recent news.
   * Returns { bullish, bearish, neutral, confidence } as in the API spec.
   */
  async sentimentForSymbol(symbol: string): Promise<SentimentAggregate> {
    const events = await this.prisma.newsEvent.findMany({
      where: { symbols: { has: symbol.toUpperCase() } },
      orderBy: { publishedAt: "desc" },
      take: 50,
      select: { sentiment: true, impactScore: true },
    });
    return aggregateSentiment(
      events.map((e) => ({ sentiment: e.sentiment, impactScore: e.impactScore })),
    );
  }
}
