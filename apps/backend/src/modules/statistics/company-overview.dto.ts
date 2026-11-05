import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  Max,
  Min,
} from 'class-validator';
import {
  CompanyAnalyticsFoundationDto,
  CompanyStatisticsQueryDto,
  CompanyStatisticsScopeDto,
} from './company-statistics.dto';

export class CompanySummaryDto {
  @ApiProperty() orderCount!: number;
  @ApiProperty() salesAmount!: string;
  @ApiProperty({ type: String, nullable: true }) averageOrderAmount!:
    string | null;
  @ApiProperty() receiptsAmount!: string;
  @ApiProperty() refundsAmount!: string;
  @ApiProperty() netReceiptsAmount!: string;
}
export class CompanyDailyDto {
  @ApiProperty({ format: 'date' }) date!: string;
  @ApiProperty() orderCount!: number;
  @ApiProperty() salesAmount!: string;
}
export class CompanyShowroomDto {
  @ApiProperty({ type: String, nullable: true }) id!: string | null;
  @ApiProperty() name!: string;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() orderCount!: number;
  @ApiProperty() salesAmount!: string;
}
export class CompanyMixDto {
  @ApiProperty() furniture!: string;
  @ApiProperty() mattress!: string;
  @ApiProperty() services!: string;
}
export class CompanyExposureDto {
  @ApiProperty({ format: 'date' }) asOfDate!: string;
  @ApiProperty() balanceAmount!: string;
  @ApiProperty() balanceOrderCount!: number;
  @ApiProperty() overdueAmount!: string;
  @ApiProperty() overdueOrderCount!: number;
  @ApiProperty() upcomingAmount!: string;
  @ApiProperty() upcomingOrderCount!: number;
  @ApiProperty() withoutSchedule!: number;
  @ApiProperty() installmentPlanCount!: number;
  @ApiProperty() overpaidContractCount!: number;
}
export class CompanyOverviewDto extends CompanyAnalyticsFoundationDto {
  @ApiProperty({ type: CompanySummaryDto }) summary!: CompanySummaryDto;
  @ApiProperty({ type: CompanySummaryDto, nullable: true })
  comparisonSummary!: CompanySummaryDto | null;
  @ApiProperty({ type: [CompanyDailyDto] }) daily!: CompanyDailyDto[];
  @ApiProperty({ type: [CompanyDailyDto] }) comparisonDaily!: CompanyDailyDto[];
  @ApiProperty({ type: [CompanyShowroomDto] }) showrooms!: CompanyShowroomDto[];
  @ApiProperty({ type: CompanyMixDto }) mix!: CompanyMixDto;
  @ApiProperty({ type: CompanyExposureDto }) exposure!: CompanyExposureDto;
}

export const DETAIL_VIEWS = [
  'orders',
  'payments',
  'balance',
  'overdue',
  'upcoming',
  'withoutShowroom',
  'withoutCustomer',
  'withoutSchedule',
] as const;
export type CompanyDetailView = (typeof DETAIL_VIEWS)[number];
export class CompanyDetailsQueryDto extends CompanyStatisticsQueryDto {
  @ApiProperty({ enum: DETAIL_VIEWS, required: false, default: 'orders' })
  @IsOptional()
  @IsIn(DETAIL_VIEWS)
  view?: CompanyDetailView;
  @ApiProperty({
    enum: ['furniture', 'mattress', 'services'],
    required: false,
    description:
      'Only supported for the orders view; amounts include this kind only.',
  })
  @IsOptional()
  @IsIn(['furniture', 'mattress', 'services'])
  kind?: 'furniture' | 'mattress' | 'services';
  @ApiProperty({ required: false, format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  customerId?: string;
  @ApiProperty({
    required: false,
    enum: ['delivery', 'assembly', 'lifting', 'other'],
  })
  @IsOptional()
  @IsIn(['delivery', 'assembly', 'lifting', 'other'])
  serviceKind?: 'delivery' | 'assembly' | 'lifting' | 'other';
  @ApiProperty({ required: false, maxLength: 255 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  mattressSeries?: string;
  @ApiProperty({ required: false, enum: ['unknown'] })
  @IsOptional()
  @IsIn(['unknown'])
  mattressDetails?: 'unknown';
  @ApiProperty({ required: false, default: 1, minimum: 1, maximum: 1000000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page?: number;
  @ApiProperty({ required: false, default: 25, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}
export class CompanyDetailRowDto {
  @ApiProperty() id!: string;
  @ApiProperty() orderId!: string;
  @ApiProperty() number!: string;
  @ApiProperty({ format: 'date' }) date!: string;
  @ApiProperty({ type: String, nullable: true }) showroomName!: string | null;
  @ApiProperty() creatorName!: string;
  @ApiProperty() amount!: string;
  @ApiProperty({ enum: ['receipt', 'refund'], nullable: true, type: String })
  direction!: 'receipt' | 'refund' | null;
}
export class CompanyDetailsDto {
  @ApiProperty({ type: CompanyStatisticsScopeDto })
  scope!: CompanyStatisticsScopeDto;
  @ApiProperty({ enum: DETAIL_VIEWS }) view!: CompanyDetailView;
  @ApiProperty({ format: 'date' }) asOfDate!: string;
  @ApiProperty({ enum: ['orderDate', 'paymentDate', 'current'] }) basis!:
    'orderDate' | 'paymentDate' | 'current';
  @ApiProperty({ type: [CompanyDetailRowDto] }) data!: CompanyDetailRowDto[];
  @ApiProperty() total!: number;
  @ApiProperty() totalAmount!: string;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}
