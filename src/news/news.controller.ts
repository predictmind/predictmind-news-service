import { Controller, Get } from "@nestjs/common";

// News and social sentiment intelligence
@Controller("news")
export class NewsController {
  @Get()
  info(): { service: string; description: string } {
    return {
      service: "news",
      description: "News and social sentiment intelligence",
    };
  }
}