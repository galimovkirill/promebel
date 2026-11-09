import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';
import { MyStatisticsQueryDto, StatisticsPeriodDto } from './statistics.dto';

export const COMPARISON_MODES = ['previous', 'year', 'none'] as const;
export type ComparisonMode = (typeof COMPARISON_MODES)[number];
const asArray = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? [value] : value;

export class CompanyStatisticsQueryDto extends MyStatisticsQueryDto {
  @ApiProperty({
    type: Boolean,
    required: false,
    description:
      'All recorded order/payment dates through today in Moscow. Omit dateFrom/dateTo; comparison must be none or omitted.',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  allTime?: boolean;

  @ApiProperty({ enum: COMPARISON_MODES, required: false, default: 'previous' })
  @IsOptional()
  @IsIn(COMPARISON_MODES)
  comparison?: ComparisonMode;

  @ApiProperty({
    type: [String],
    required: false,
    description:
      'Repeated showroomIds parameters; UUIDs or unassigned. Maximum 50.',
  })
  @IsOptional()
  @Transform(asArray)
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(
    /^(?:unassigned|[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i,
    { each: true },
  )
  showroomIds?: string[];

  @ApiProperty({
    type: [String],
    required: false,
    description:
      'Repeated creatorIds parameters; positive PostgreSQL BIGINT IDs. Maximum 50.',
  })
  @IsOptional()
  @Transform(asArray)
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @Matches(/^[1-9]\d{0,18}$/, { each: true })
  creatorIds?: string[];
}

export class CompanyStatisticsScopeDto {
  @ApiProperty({ type: Boolean, required: false }) allTime?: boolean;
  @ApiProperty({ type: StatisticsPeriodDto }) period!: StatisticsPeriodDto;
  @ApiProperty({ type: StatisticsPeriodDto, nullable: true })
  comparisonPeriod!: StatisticsPeriodDto | null;
  @ApiProperty({ enum: COMPARISON_MODES }) comparison!: ComparisonMode;
  @ApiProperty({ type: [String] }) showroomIds!: string[];
  @ApiProperty({ type: [String] }) creatorIds!: string[];
}

export class AnalyticsShowroomOptionDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() code!: string;
  @ApiProperty() isActive!: boolean;
}

export class AnalyticsCreatorOptionDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ enum: ['admin', 'designer'] }) role!: string;
}

export class AnalyticsFilterOptionsDto {
  @ApiProperty({ type: [AnalyticsShowroomOptionDto] })
  showrooms!: AnalyticsShowroomOptionDto[];
  @ApiProperty({ type: [AnalyticsCreatorOptionDto] })
  creators!: AnalyticsCreatorOptionDto[];
}

export class CompanyAnalyticsContextDto {
  @ApiProperty({ type: CompanyStatisticsScopeDto })
  scope!: CompanyStatisticsScopeDto;
  @ApiProperty({ type: AnalyticsFilterOptionsDto })
  options!: AnalyticsFilterOptionsDto;
}
