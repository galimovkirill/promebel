import { ApiProperty } from '@nestjs/swagger';
import { CompanyAnalyticsContextDto } from './company-statistics.dto';

export class CompanyDailyDto {
  @ApiProperty({ format: 'date' }) date!: string;
  @ApiProperty() orderCount!: number;
  @ApiProperty() salesAmount!: string;
}

export class CompanyOrderMetricsDto {
  @ApiProperty() orderCount!: number;
  @ApiProperty() salesAmount!: string;
  @ApiProperty({ type: String, nullable: true }) averageOrderAmount!:
    string | null;
}
export class CompanyTeamShowroomDto {
  @ApiProperty({ type: String, nullable: true }) id!: string | null;
  @ApiProperty() name!: string;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ type: CompanyOrderMetricsDto })
  metrics!: CompanyOrderMetricsDto;
  @ApiProperty({ type: CompanyOrderMetricsDto, nullable: true })
  comparison!: CompanyOrderMetricsDto | null;
}
export class CompanyTeamCreatorDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ enum: ['admin', 'designer'] }) role!: 'admin' | 'designer';
  @ApiProperty() showroomCount!: number;
  @ApiProperty({ type: CompanyOrderMetricsDto })
  metrics!: CompanyOrderMetricsDto;
  @ApiProperty({ type: CompanyOrderMetricsDto, nullable: true })
  comparison!: CompanyOrderMetricsDto | null;
}
export class CompanyTeamDto extends CompanyAnalyticsContextDto {
  @ApiProperty({ type: CompanyOrderMetricsDto })
  summary!: CompanyOrderMetricsDto;
  @ApiProperty({ type: CompanyOrderMetricsDto, nullable: true })
  comparisonSummary!: CompanyOrderMetricsDto | null;
  @ApiProperty({ type: [CompanyTeamShowroomDto] })
  showrooms!: CompanyTeamShowroomDto[];
  @ApiProperty({ type: [CompanyTeamCreatorDto] })
  creators!: CompanyTeamCreatorDto[];
  @ApiProperty({ type: [CompanyDailyDto] }) daily!: CompanyDailyDto[];
  @ApiProperty({ type: [CompanyDailyDto] }) comparisonDaily!: CompanyDailyDto[];
}
