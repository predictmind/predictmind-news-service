import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NewsImpact, NewsSentiment } from "@prisma/client";

/** Shape returned by the AI service's /internal/ai/news/analyze endpoint. */
export interface AiNewsAnalysis {
  sentiment: "positive" | "negative" | "neutral";
  impact: number;
  impact_level: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  symbols: string[];
  compound: number;
}

/** The stored form our database columns use. */
export interface StoredAnalysis {
  symbols: string[];
  sentiment: NewsSentiment;
  impact: NewsImpact;
  impactScore: number;
}

/** Pure map from the AI response to our Prisma enum shape (easy to unit-test). */
export function mapAiResponse(ai: AiNewsAnalysis): StoredAnalysis {
  return {
    symbols: ai.symbols ?? [],
    sentiment: ai.sentiment.toUpperCase() as NewsSentiment,
    impact: ai.impact_level as NewsImpact,
    impactScore: ai.impact,
  };
}

/**
 * Talks to the Python AI service for real sentiment/impact (S7.2/S7.3).
 * Returns `null` on any problem (disabled, unset URL, timeout, bad response) so
 * the collector can fall back to its v1 heuristic — news collection must never
 * stop just because the AI service is down.
 */
@Injectable()
export class AiAnalysisClient {
  private readonly logger = new Logger(AiAnalysisClient.name);

  constructor(private readonly config: ConfigService) {}

  isEnabled(): boolean {
    return (
      this.config.get<string>("AI_ANALYSIS_ENABLED", "true") === "true" &&
      !!this.config.get<string>("AI_SERVICE_URL", "")
    );
  }

  /**
   * Quick one-off availability check (2s). Called once per collection run so we
   * don't wait on a per-article timeout for every article when the AI service
   * is down — that would make a whole run painfully slow.
   */
  async ping(): Promise<boolean> {
    if (!this.isEnabled()) return false;
    const baseUrl = this.config.get<string>("AI_SERVICE_URL", "");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    try {
      const res = await fetch(`${baseUrl}/health`, { signal: controller.signal });
      return res.ok;
    } catch {
      return false;
    } finally {
      clearTimeout(timeout);
    }
  }

  async analyzeArticle(
    title: string,
    summary: string | null,
  ): Promise<AiNewsAnalysis | null> {
    if (!this.isEnabled()) return null;

    const baseUrl = this.config.get<string>("AI_SERVICE_URL", "");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(`${baseUrl}/internal/ai/news/analyze`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title, summary }),
        signal: controller.signal,
      });
      if (!res.ok) {
        this.logger.warn(`AI analyze returned ${res.status}; using fallback`);
        return null;
      }
      return (await res.json()) as AiNewsAnalysis;
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown error";
      this.logger.warn(`AI analyze failed (${message}); using fallback`);
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }
}
