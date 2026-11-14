import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const percentPattern = '^\\d{1,3}(\\.\\d{1,2})?$';
const moneyPattern = '^\\d{1,10}(\\.\\d{1,2})?$';
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateSellerSettingsDto {
  @ApiProperty({
    type: String,
    maxLength: 255,
    example: 'ООО «Мебельная фабрика»',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  sellerLegalName!: string;

  @ApiProperty({
    type: String,
    maxLength: 255,
    example: 'Иванов Иван Иванович',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  sellerDirectorName!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 255 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(255)
  sellerInnKpp?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 255 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(255)
  sellerOgrn?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 255 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(255)
  sellerBik?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 255 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(255)
  sellerCorrespondentAccount?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 255 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(255)
  sellerSettlementAccount?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 255 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(255)
  sellerBankName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 1000 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  sellerLegalAddress?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 255 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(255)
  sellerPhoneNumbers?: string | null;

  @ApiProperty({ type: Number, minimum: 0, maximum: 2147483646 })
  @IsInt()
  @Min(0)
  @Max(2147483646)
  version!: number;
}

export class UpdateFactorySettingsDto extends PartialType(
  OmitType(UpdateSellerSettingsDto, ['version'] as const),
  { skipNullProperties: false },
) {
  @ApiProperty({
    type: String,
    pattern: percentPattern,
    example: '70.00',
    description: 'Процент от 0 до 100 включительно.',
  })
  @Transform(trim)
  @IsString()
  @Matches(/^\d{1,3}(\.\d{1,2})?$/)
  prepaymentPercent!: string;

  @ApiProperty({
    type: String,
    pattern: percentPattern,
    example: '50.00',
    description: 'Процент от 0 до 100 включительно.',
  })
  @Transform(trim)
  @IsString()
  @Matches(/^\d{1,3}(\.\d{1,2})?$/)
  installmentPrepaymentPercent!: string;

  @ApiProperty({
    type: String,
    pattern: percentPattern,
    example: '8.00',
    description: 'Процент от 0 до 100 включительно.',
  })
  @Transform(trim)
  @IsString()
  @Matches(/^\d{1,3}(\.\d{1,2})?$/)
  assemblyPercent!: string;

  @ApiProperty({
    type: String,
    pattern: percentPattern,
    example: '1.00',
    description: 'Процент от 0 до 100 включительно.',
  })
  @Transform(trim)
  @IsString()
  @Matches(/^\d{1,3}(\.\d{1,2})?$/)
  liftingPercent!: string;

  @ApiProperty({
    type: String,
    pattern: moneyPattern,
    example: '300000.00',
    description: 'Максимальная сумма рассрочки в рублях.',
  })
  @Transform(trim)
  @IsString()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/)
  installmentMaxValue!: string;

  @ApiProperty({ type: Number, minimum: 0, maximum: 2147483646 })
  @IsInt()
  @Min(0)
  @Max(2147483646)
  version!: number;
}

export class FactorySettingsDto {
  @ApiProperty({ type: String }) sellerLegalName!: string;
  @ApiProperty({ type: String }) sellerDirectorName!: string;
  @ApiProperty({ type: String, nullable: true }) sellerInnKpp!: string | null;
  @ApiProperty({ type: String, nullable: true }) sellerOgrn!: string | null;
  @ApiProperty({ type: String, nullable: true }) sellerBik!: string | null;
  @ApiProperty({ type: String, nullable: true }) sellerCorrespondentAccount!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) sellerSettlementAccount!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) sellerBankName!: string | null;
  @ApiProperty({ type: String, nullable: true }) sellerLegalAddress!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) sellerPhoneNumbers!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) prepaymentPercent!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) installmentPrepaymentPercent!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) assemblyPercent!:
    string | null;
  @ApiProperty({ type: String }) liftingPercent!: string;
  @ApiProperty({ type: String }) installmentMaxValue!: string;
  @ApiProperty({ type: Number }) version!: number;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: string;
}

export class AssemblySettingsDto {
  @ApiProperty({ type: String, nullable: true }) assemblyPercent!:
    string | null;
}

export class LiftingSettingsDto {
  @ApiProperty({ type: String }) liftingPercent!: string;
}
