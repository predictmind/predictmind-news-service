import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { CollectorService } from "./collector.service";
import { ListNewsQueryDto } from "./dto/list-news-query.dto";
import { NewsService } from "./news.service";

@ApiTags("news")
@Controller("news")
export class NewsController {
  constructor(
    private readonly news: NewsService,
    private readonly collector: CollectorService,
  ) {}

  @Get()
  @ApiOperation({ summary: "List recent news (optionally filter by sentiment)" })
  list(@Query() query: ListNewsQueryDto) {
    return this.news.list(query);
  }

  @Post("collect")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Manually trigger one collection run from all feeds" })
  collect() {
    return this.collector.collectOnce();
  }

  // Registered before ":symbol" so "sentiment" is never treated as a symbol.
  @Get("sentiment/:symbol")
  @ApiOperation({ summary: "News-derived sentiment for a coin" })
  sentiment(@Param("symbol") symbol: string) {
    return this.news.sentimentForSymbol(symbol);
  }

  @Get(":symbol")
  @ApiOperation({ summary: "News mentioning a specific coin" })
  bySymbol(@Param("symbol") symbol: string) {
    return this.news.listBySymbol(symbol);
  }
}
