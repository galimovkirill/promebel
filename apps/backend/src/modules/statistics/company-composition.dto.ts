import { ApiProperty } from '@nestjs/swagger';
import { CompanyAnalyticsContextDto } from './company-statistics.dto';

export class CompanyBuyerSummaryDto {
  @ApiProperty() orderCount!: number;
  @ApiProperty() linkedOrderCount!: number;
  @ApiProperty() withoutCustomerOrderCount!: number;
  @ApiProperty() buyerCount!: number;
  @ApiProperty() firstBuyerCount!: number;
  @ApiProperty() repeatBuyerCount!: number;
  @ApiProperty() individualBuyerCount!: number;
  @ApiProperty() legalEntityBuyerCount!: number;
  @ApiProperty() mattressOrderCount!: number;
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
export class CompanyCompositionDto extends CompanyAnalyticsContextDto {
  @ApiProperty({ type: CompanyBuyerSummaryDto })
  summary!: CompanyBuyerSummaryDto;
  @ApiProperty({ type: [CompanyMattressSeriesDto] })
  mattressSeries!: CompanyMattressSeriesDto[];
}
