import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsIn, IsInt, IsOptional, Max, Min } from "class-validator";

export class ListNewsQueryDto {
  @ApiPropertyOptional({
    description: "Filter by sentiment class",
    enum: ["POSITIVE", "NEGATIVE", "NEUTRAL"],
  })
  @IsOptional()
  @IsIn(["POSITIVE", "NEGATIVE", "NEUTRAL"])
  sentiment?: string;

  @ApiPropertyOptional({
    description: "Max articles to return (1-200)",
    default: 50,
  })
  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
