import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { CompanyStatisticsQueryDto } from './company-statistics.dto';

export class CompanyTeamExportQueryDto extends CompanyStatisticsQueryDto {
  @ApiProperty({
    enum: ['showrooms', 'creators'],
    required: false,
    default: 'showrooms',
  })
  @IsOptional()
  @IsIn(['showrooms', 'creators'])
  table?: 'showrooms' | 'creators';
  @ApiProperty({ required: false, maxLength: 767 })
  @IsOptional()
  @IsString()
  @MaxLength(767)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  search?: string;
  @ApiProperty({
    enum: ['name', 'count', 'amount', 'average', 'showroomCount'],
    required: false,
    default: 'amount',
  })
  @IsOptional()
  @IsIn(['name', 'count', 'amount', 'average', 'showroomCount'])
  sort?: 'name' | 'count' | 'amount' | 'average' | 'showroomCount';
  @ApiProperty({ enum: ['asc', 'desc'], required: false, default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  direction?: 'asc' | 'desc';
}
export class CompanyCompositionExportQueryDto extends CompanyStatisticsQueryDto {
  @ApiProperty({
    enum: ['contracts', 'services', 'mattressSeries'],
    required: false,
    default: 'mattressSeries',
  })
  @IsOptional()
  @IsIn(['contracts', 'services', 'mattressSeries'])
  table?: 'contracts' | 'services' | 'mattressSeries';
}
