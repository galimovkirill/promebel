import { ApiProperty } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  CompanyAnalyticsFoundationDto,
  CompanyStatisticsQueryDto,
  CompanyStatisticsScopeDto,
} from './company-statistics.dto';

export class CompanyBuyerSummaryDto {
  @ApiProperty() orderCount!: number;
  @ApiProperty() salesAmount!: string;
  @ApiProperty() linkedOrderCount!: number;
  @ApiProperty() withoutCustomerOrderCount!: number;
  @ApiProperty() buyerCount!: number;
  @ApiProperty() firstBuyerCount!: number;
  @ApiProperty() repeatBuyerCount!: number;
  @ApiProperty() individualBuyerCount!: number;
  @ApiProperty() legalEntityBuyerCount!: number;
  @ApiProperty() mattressOrderCount!: number;
  @ApiProperty() mattressContractCount!: number;
  @ApiProperty() mattressKnownQuantity!: number;
  @ApiProperty() mattressMissingDetailsCount!: number;
  @ApiProperty() serviceOrderCount!: number;
}
export class CompanyContractMixDto {
  @ApiProperty({ enum: ['furniture', 'mattress', 'services'] }) kind!:
    'furniture' | 'mattress' | 'services';
  @ApiProperty() amount!: string;
  @ApiProperty() orderCount!: number;
  @ApiProperty() contractCount!: number;
}
export class CompanyServiceMixDto {
  @ApiProperty({ enum: ['delivery', 'assembly', 'lifting', 'other'] }) kind!:
    'delivery' | 'assembly' | 'lifting' | 'other';
  @ApiProperty() amount!: string;
  @ApiProperty() orderCount!: number;
}
export class CompanyServiceCoverageDto {
  @ApiProperty() contractAmount!: string;
  @ApiProperty() lineAmount!: string;
  @ApiProperty() differenceAmount!: string;
  @ApiProperty() mismatchContractCount!: number;
}
export class CompanyMattressSeriesDto {
  @ApiProperty({ type: String, nullable: true }) series!: string | null;
  @ApiProperty() amount!: string;
  @ApiProperty() contractCount!: number;
  @ApiProperty() orderCount!: number;
  @ApiProperty() knownQuantity!: number;
  @ApiProperty({ type: Number, nullable: true }) quantity!: number | null;
  @ApiProperty() missingDetailsCount!: number;
  @ApiProperty({ type: String, nullable: true }) averageUnitAmount!:
    string | null;
}
export class CompanyCompositionDto extends CompanyAnalyticsFoundationDto {
  @ApiProperty({ type: CompanyBuyerSummaryDto })
  summary!: CompanyBuyerSummaryDto;
  @ApiProperty({ type: CompanyBuyerSummaryDto, nullable: true })
  comparisonSummary!: CompanyBuyerSummaryDto | null;
  @ApiProperty({ type: [CompanyContractMixDto] }) mix!: CompanyContractMixDto[];
  @ApiProperty({ type: [CompanyServiceMixDto] })
  services!: CompanyServiceMixDto[];
  @ApiProperty({ type: CompanyServiceCoverageDto })
  serviceCoverage!: CompanyServiceCoverageDto;
  @ApiProperty({ type: [CompanyMattressSeriesDto] })
  mattressSeries!: CompanyMattressSeriesDto[];
}
export class CompanyBuyersQueryDto extends CompanyStatisticsQueryDto {
  @ApiProperty({ enum: ['first', 'repeat'], required: false })
  @IsOptional()
  @IsIn(['first', 'repeat'])
  segment?: 'first' | 'repeat';
  @ApiProperty({ enum: ['individual', 'legalEntity'], required: false })
  @IsOptional()
  @IsIn(['individual', 'legalEntity'])
  type?: 'individual' | 'legalEntity';
  @ApiProperty({ required: false, maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  search?: string;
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
export class CompanyBuyerRowDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ enum: ['individual', 'legalEntity'] }) type!:
    'individual' | 'legalEntity';
  @ApiProperty({ enum: ['first', 'repeat'] }) segment!: 'first' | 'repeat';
  @ApiProperty({ format: 'date' }) firstOrderDate!: string;
  @ApiProperty({ format: 'date' }) lastOrderDate!: string;
  @ApiProperty() orderCount!: number;
  @ApiProperty() salesAmount!: string;
  @ApiProperty({ type: String, nullable: true }) averageOrderAmount!:
    string | null;
}
export class CompanyBuyersDto {
  @ApiProperty({ type: CompanyStatisticsScopeDto })
  scope!: CompanyStatisticsScopeDto;
  @ApiProperty({ type: [CompanyBuyerRowDto] }) data!: CompanyBuyerRowDto[];
  @ApiProperty() total!: number;
  @ApiProperty() totalAmount!: string;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}
