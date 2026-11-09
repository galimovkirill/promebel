import { StatisticsPeriodDto } from './statistics.dto';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import {
  CompanyAnalyticsContextDto,
  CompanyStatisticsQueryDto,
  CompanyStatisticsScopeDto,
} from './company-statistics.dto';

export const AGING_BUCKETS = ['1-7', '8-30', '31-60', '61+'] as const;
export type AgingBucket = (typeof AGING_BUCKETS)[number];
export const PAYMENT_VIEWS = [
  'ledger',
  'balance',
  'overdue',
  'currentMonth',
] as const;
export type PaymentView = (typeof PAYMENT_VIEWS)[number];

export class CompanyCashSummaryDto {
  @ApiProperty() paymentCount!: number;
  @ApiProperty() receiptsAmount!: string;
}
export class CompanyCashDayDto extends CompanyCashSummaryDto {
  @ApiProperty({ format: 'date' }) date!: string;
}
export class CompanyPaymentExposureDto {
  @ApiProperty({ format: 'date' }) asOfDate!: string;
  @ApiProperty() balanceAmount!: string;
  @ApiProperty() balanceOrderCount!: number;
  @ApiProperty() overdueAmount!: string;
  @ApiProperty() overdueOrderCount!: number;
  @ApiProperty() currentMonthAmount!: string;
  @ApiProperty() currentMonthOrderCount!: number;
  @ApiProperty() withoutSchedule!: number;
  @ApiProperty() installmentPlanCount!: number;
  @ApiProperty() overpaidContractCount!: number;
}
export class CompanyAgingDto {
  @ApiProperty({ enum: AGING_BUCKETS }) bucket!: AgingBucket;
  @ApiProperty() amount!: string;
  @ApiProperty() orderCount!: number;
  @ApiProperty() itemCount!: number;
}
export class CompanyScheduledDayDto {
  @ApiProperty({ format: 'date' }) date!: string;
  @ApiProperty() amount!: string;
  @ApiProperty() orderCount!: number;
}
export class CompanyPaymentsDto extends CompanyAnalyticsContextDto {
  @ApiProperty({ type: CompanyCashSummaryDto }) summary!: CompanyCashSummaryDto;
  @ApiProperty({ type: CompanyCashSummaryDto, nullable: true })
  comparisonSummary!: CompanyCashSummaryDto | null;
  @ApiProperty({ type: [CompanyCashDayDto] }) daily!: CompanyCashDayDto[];
  @ApiProperty({ type: [CompanyCashDayDto] })
  comparisonDaily!: CompanyCashDayDto[];
  @ApiProperty({ type: CompanyPaymentExposureDto })
  exposure!: CompanyPaymentExposureDto;
  @ApiProperty({ type: [CompanyAgingDto] }) aging!: CompanyAgingDto[];
  @ApiProperty({ type: [CompanyScheduledDayDto] })
  currentMonthDaily!: CompanyScheduledDayDto[];
  @ApiProperty({ type: StatisticsPeriodDto })
  currentMonthPeriod!: StatisticsPeriodDto;
}
export class CompanyPaymentDetailsQueryDto extends CompanyStatisticsQueryDto {
  @ApiProperty({ enum: PAYMENT_VIEWS, required: false, default: 'ledger' })
  @IsOptional()
  @IsIn(PAYMENT_VIEWS)
  view?: PaymentView;
  @ApiProperty({ enum: AGING_BUCKETS, required: false })
  @IsOptional()
  @IsIn(AGING_BUCKETS)
  bucket?: AgingBucket;
  @ApiProperty({ format: 'date', required: false })
  @IsOptional()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  dueDate?: string;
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
export class CompanyPaymentRowDto {
  @ApiProperty() id!: string;
  @ApiProperty() orderId!: string;
  @ApiProperty() contractId!: string;
  @ApiProperty() number!: string;
  @ApiProperty({ format: 'date' }) date!: string;
  @ApiProperty({ type: String, nullable: true }) customerName!: string | null;
  @ApiProperty({ type: String, nullable: true }) showroomName!: string | null;
  @ApiProperty() creatorName!: string;
  @ApiProperty() amount!: string;
  @ApiProperty({ type: String, nullable: true }) scheduledAmount!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) paidAmount!: string | null;
  @ApiProperty({ type: Number, nullable: true }) daysOverdue!: number | null;
  @ApiProperty({ type: String, nullable: true }) purpose!: string | null;
}
export class CompanyPaymentDetailsDto {
  @ApiProperty({ type: CompanyStatisticsScopeDto })
  scope!: CompanyStatisticsScopeDto;
  @ApiProperty({ enum: PAYMENT_VIEWS }) view!: PaymentView;
  @ApiProperty({ format: 'date' }) asOfDate!: string;
  @ApiProperty({ type: StatisticsPeriodDto, required: false })
  currentMonthPeriod?: StatisticsPeriodDto;
  @ApiProperty({ type: [CompanyPaymentRowDto] }) data!: CompanyPaymentRowDto[];
  @ApiProperty() total!: number;
  @ApiProperty() totalAmount!: string;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}
