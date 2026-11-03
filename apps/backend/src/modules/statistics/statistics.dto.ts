import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, Matches } from 'class-validator';

export class MyStatisticsQueryDto {
  @ApiProperty({ type: String, format: 'date', required: false })
  @IsOptional()
  @IsString()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  dateFrom?: string;

  @ApiProperty({ type: String, format: 'date', required: false })
  @IsOptional()
  @IsString()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  dateTo?: string;
}

export class StatisticsPeriodDto {
  @ApiProperty({ type: String, format: 'date' }) dateFrom!: string;
  @ApiProperty({ type: String, format: 'date' }) dateTo!: string;
}

export class StatisticsSummaryDto {
  @ApiProperty({ type: Number }) orderCount!: number;
  @ApiProperty({ type: String }) salesAmount!: string;
  @ApiProperty({ type: String }) averageOrderAmount!: string;
  @ApiProperty({ type: String }) productAmount!: string;
  @ApiProperty({ type: String }) serviceAmount!: string;
}

export class DailyStatisticsDto {
  @ApiProperty({ type: String, format: 'date' }) date!: string;
  @ApiProperty({ type: Number }) orderCount!: number;
  @ApiProperty({ type: String }) salesAmount!: string;
}

export class MyStatisticsDto {
  @ApiProperty({ type: StatisticsPeriodDto }) period!: StatisticsPeriodDto;
  @ApiProperty({ type: StatisticsSummaryDto }) summary!: StatisticsSummaryDto;
  @ApiProperty({ type: [DailyStatisticsDto] }) daily!: DailyStatisticsDto[];
}
