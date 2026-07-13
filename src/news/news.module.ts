import { Module } from "@nestjs/common";
import { AiAnalysisClient } from "./ai-analysis.client";
import { CollectorService } from "./collector.service";
import { NewsController } from "./news.controller";
import { NewsService } from "./news.service";
import { SentimentController } from "./sentiment.controller";

@Module({
  controllers: [NewsController, SentimentController],
  providers: [NewsService, CollectorService, AiAnalysisClient],
})
export class NewsModule {}
