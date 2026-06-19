import { Module } from "@nestjs/common";
import { HealthController } from "./health/health.controller";
import { NewsController } from "./news/news.controller";

@Module({
  imports: [],
  controllers: [HealthController, NewsController],
  providers: [],
})
export class AppModule {}