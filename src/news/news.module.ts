import { Module } from "@nestjs/common";
import { CollectorService } from "./collector.service";
import { NewsController } from "./news.controller";
import { NewsService } from "./news.service";
import { SentimentController } from "./sentiment.controller";

@Module({
  controllers: [NewsController, SentimentController],
  providers: [NewsService, CollectorService],
})
export class NewsModule {}
