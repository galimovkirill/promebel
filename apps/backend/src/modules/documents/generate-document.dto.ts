import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, Max, Min, ValidateIf } from 'class-validator';

export class GenerateDocumentDto {
  @ApiPropertyOptional({ minimum: 0, maximum: 2147483647 })
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  expectedOrderVersion?: number;
}
