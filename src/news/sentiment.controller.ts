import { Controller, Get, Param } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { NewsService } from "./news.service";

// Owns the /sentiment/* routes (see API spec §16 service boundaries).
@ApiTags("sentiment")
@Controller("sentiment")
export class SentimentController {
  constructor(private readonly news: NewsService) {}

  @Get(":symbol")
  @ApiOperation({ summary: "Aggregated sentiment for a coin { bullish, bearish, neutral, confidence }" })
  forSymbol(@Param("symbol") symbol: string) {
    return this.news.sentimentForSymbol(symbol);
  }
}
