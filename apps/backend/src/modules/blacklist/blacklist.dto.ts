import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsDefined,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { transformPhone } from '../../common/phone';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const trimNullable = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

export class CreateBlacklistEntryDto {
  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    format: 'uuid',
  })
  @IsOptional()
  @IsUUID('4')
  customerId?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    format: 'uuid',
  })
  @IsOptional()
  @IsUUID('4')
  orderId?: string | null;

  @ApiProperty({ type: String, required: false, maxLength: 255 })
  @Transform(trim)
  @ValidateIf((input: CreateBlacklistEntryDto) => !input.customerId)
  @IsDefined()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  lastName?: string;

  @ApiProperty({ type: String, required: false, maxLength: 255 })
  @Transform(trim)
  @ValidateIf((input: CreateBlacklistEntryDto) => !input.customerId)
  @IsDefined()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  firstName?: string;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 255,
  })
  @Transform(trimNullable)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  middleName?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 12,
    pattern: '^\\+7\\d{10}$',
  })
  @Transform(transformPhone)
  @ValidateIf((input: CreateBlacklistEntryDto) => !input.customerId)
  @IsDefined()
  @IsString()
  @Matches(/^\+7\d{10}$/)
  @MaxLength(12)
  phoneNumber?: string | null;

  @ApiProperty({ type: String, maxLength: 4000 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  reason!: string;
}

export class UpdateBlacklistEntryDto {
  @ApiProperty({ type: String, maxLength: 255 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  lastName!: string;

  @ApiProperty({ type: String, maxLength: 255 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  firstName!: string;

  @ApiProperty({ type: String, nullable: true, maxLength: 255 })
  @Transform(trimNullable)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  middleName!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    maxLength: 12,
    pattern: '^\\+7\\d{10}$',
  })
  @Transform(transformPhone)
  @IsOptional()
  @IsString()
  @Matches(/^\+7\d{10}$/)
  @MaxLength(12)
  phoneNumber!: string | null;

  @ApiProperty({ type: String, maxLength: 4000 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  reason!: string;
}

export class ListBlacklistEntriesDto {
  @ApiProperty({ type: Number, required: false, default: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page = 1;

  @ApiProperty({
    type: Number,
    required: false,
    default: 25,
    minimum: 1,
    maximum: 100,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 25;

  @ApiProperty({ type: String, required: false, maxLength: 767 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(767)
  fullName?: string;

  @ApiProperty({ type: String, required: false, maxLength: 255 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  phone?: string;

  @ApiProperty({ type: String, required: false, maxLength: 255 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  orderNumber?: string;

  @ApiProperty({ type: String, required: false, format: 'date' })
  @IsOptional()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  createdFrom?: string;

  @ApiProperty({ type: String, required: false, format: 'date' })
  @IsOptional()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  createdTo?: string;
}

export class BlacklistCreatorDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) name!: string;
}

export class BlacklistEntryDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) customerId!:
    string | null;
  @ApiProperty({ type: String }) fullName!: string;
  @ApiProperty({ type: String }) lastName!: string;
  @ApiProperty({ type: String }) firstName!: string;
  @ApiProperty({ type: String, nullable: true }) middleName!: string | null;
  @ApiProperty({ type: String, nullable: true }) phoneNumber!: string | null;
  @ApiProperty({ type: String, nullable: true }) address!: string | null;
  @ApiProperty({ type: String, nullable: true }) orderNumber!: string | null;
  @ApiProperty({ type: String }) reason!: string;
  @ApiProperty({ type: BlacklistCreatorDto }) createdBy!: BlacklistCreatorDto;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: string;
}

export class BlacklistEntryListDto {
  @ApiProperty({ type: [BlacklistEntryDto] }) data!: BlacklistEntryDto[];
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: Number }) page!: number;
  @ApiProperty({ type: Number }) pageSize!: number;
}

export class BlacklistOrderOptionsDto {
  @ApiProperty({ type: [String] }) data!: string[];
}
