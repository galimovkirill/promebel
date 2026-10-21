import { ApiProperty } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsOptional,
  IsUUID,
  Matches,
} from 'class-validator';

const DATE_PATTERN = /^(?!0000)\d{4}-\d{2}-\d{2}$/;

export class StatisticsQueryDto {
  @ApiProperty({ type: String, format: 'date', required: false })
  @IsOptional()
  @Matches(DATE_PATTERN)
  @IsDateString({ strict: true })
  dateFrom?: string;

  @ApiProperty({ type: String, format: 'date', required: false })
  @IsOptional()
  @Matches(DATE_PATTERN)
  @IsDateString({ strict: true })
  dateTo?: string;

  @ApiProperty({ type: String, format: 'uuid', required: false })
  @IsOptional()
  @IsUUID('4')
  showroomId?: string;

  @ApiProperty({ type: String, required: false, pattern: '^\\d+$' })
  @IsOptional()
  @Matches(/^\d+$/)
  createdById?: string;

  @ApiProperty({
    type: String,
    required: false,
    enum: ['individual', 'legalEntity'],
  })
  @IsOptional()
  @IsIn(['individual', 'legalEntity'])
  customerType?: 'individual' | 'legalEntity';

  @ApiProperty({
    type: String,
    required: false,
    enum: ['regular', 'installment'],
  })
  @IsOptional()
  @IsIn(['regular', 'installment'])
  paymentScheme?: 'regular' | 'installment';
}

export class StatisticsPeriodDto {
  @ApiProperty({ type: String, nullable: true }) dateFrom!: string | null;
  @ApiProperty({ type: String, nullable: true }) dateTo!: string | null;
  @ApiProperty({ type: String, nullable: true })
  previousDateFrom!: string | null;
  @ApiProperty({ type: String, nullable: true })
  previousDateTo!: string | null;
  @ApiProperty({ enum: ['day', 'week', 'month'] })
  bucket!: 'day' | 'week' | 'month';
}

export class StatisticsOrdersDto {
  @ApiProperty() count!: number;
  @ApiProperty() totalAmount!: string;
  @ApiProperty() paidAmount!: string;
  @ApiProperty() balance!: string;
  @ApiProperty() averageAmount!: string;
  @ApiProperty() installmentShare!: string;
}

export class StatisticsComparisonDto {
  @ApiProperty({ type: String, nullable: true })
  orderCountPercent!: string | null;
  @ApiProperty({ type: String, nullable: true })
  totalAmountPercent!: string | null;
  @ApiProperty({ type: String, nullable: true })
  averageAmountPercent!: string | null;
  @ApiProperty({ type: String, nullable: true })
  netReceiptsPercent!: string | null;
}

export class StatisticsAmountGroupDto {
  @ApiProperty() key!: string;
  @ApiProperty() label!: string;
  @ApiProperty() amount!: string;
}

export class StatisticsCashFlowDto {
  @ApiProperty() receipts!: string;
  @ApiProperty() refunds!: string;
  @ApiProperty() netReceipts!: string;
  @ApiProperty({ type: [StatisticsAmountGroupDto] })
  byMethod!: StatisticsAmountGroupDto[];
  @ApiProperty({ type: [StatisticsAmountGroupDto] })
  byPurpose!: StatisticsAmountGroupDto[];
  @ApiProperty({ type: [StatisticsAmountGroupDto] })
  byRecipient!: StatisticsAmountGroupDto[];
}

export class StatisticsTrendPointDto {
  @ApiProperty() date!: string;
  @ApiProperty() orderAmount!: string;
  @ApiProperty() netReceipts!: string;
}

export class StatisticsBreakdownRowDto {
  @ApiProperty() key!: string;
  @ApiProperty() label!: string;
  @ApiProperty() orderCount!: number;
  @ApiProperty() totalAmount!: string;
  @ApiProperty() paidAmount!: string;
  @ApiProperty() balance!: string;
  @ApiProperty() averageAmount!: string;
  @ApiProperty() share!: string;
}

export class StatisticsOrderBalanceDto {
  @ApiProperty() id!: string;
  @ApiProperty() number!: string;
  @ApiProperty() customer!: string;
  @ApiProperty() showroom!: string;
  @ApiProperty() orderDate!: string;
  @ApiProperty() totalAmount!: string;
  @ApiProperty() paidAmount!: string;
  @ApiProperty() balance!: string;
}

export class StatisticsFilterOptionDto {
  @ApiProperty() id!: string;
  @ApiProperty() label!: string;
}

export class StatisticsFiltersDto {
  @ApiProperty({ type: [StatisticsFilterOptionDto] })
  showrooms!: StatisticsFilterOptionDto[];
  @ApiProperty({ type: [StatisticsFilterOptionDto] })
  creators!: StatisticsFilterOptionDto[];
}

export class StatisticsDto {
  @ApiProperty({ type: StatisticsPeriodDto }) period!: StatisticsPeriodDto;
  @ApiProperty({ type: StatisticsOrdersDto }) orders!: StatisticsOrdersDto;
  @ApiProperty({ type: StatisticsComparisonDto })
  comparison!: StatisticsComparisonDto;
  @ApiProperty({ type: StatisticsCashFlowDto })
  cashFlow!: StatisticsCashFlowDto;
  @ApiProperty({ type: [StatisticsTrendPointDto] })
  trend!: StatisticsTrendPointDto[];
  @ApiProperty({ type: [StatisticsBreakdownRowDto] })
  byShowroom!: StatisticsBreakdownRowDto[];
  @ApiProperty({ type: [StatisticsBreakdownRowDto] })
  byCreator!: StatisticsBreakdownRowDto[];
  @ApiProperty({ type: [StatisticsOrderBalanceDto] })
  largestBalances!: StatisticsOrderBalanceDto[];
  @ApiProperty({ type: StatisticsFiltersDto }) filters!: StatisticsFiltersDto;
}
