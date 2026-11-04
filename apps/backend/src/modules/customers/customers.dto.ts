import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsDefined,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  Min,
  Max,
  ValidateIf,
} from 'class-validator';
import { transformPhone } from '../../common/phone';

export const CUSTOMER_TYPES = ['individual', 'legalEntity'] as const;
export type CustomerType = (typeof CUSTOMER_TYPES)[number];

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const trimOptional = ({ value }: { value: unknown }) => {
  const trimmed = trim({ value });
  return trimmed === '' ? null : trimmed;
};

export class CreateCustomerDto {
  @ApiProperty({ type: String, enum: CUSTOMER_TYPES, default: 'individual' })
  @IsIn(CUSTOMER_TYPES)
  type: CustomerType = 'individual';

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 255,
  })
  @Transform(trim)
  @ValidateIf((input: CreateCustomerDto) => input.type === 'individual')
  @IsDefined()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  firstName?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 255,
  })
  @Transform(trim)
  @ValidateIf((input: CreateCustomerDto) => input.type === 'individual')
  @IsDefined()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  lastName?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 255,
  })
  @Transform(trim)
  @ValidateIf((input: CreateCustomerDto) => input.type === 'individual')
  @IsOptional()
  @IsString()
  @MaxLength(255)
  middleName?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 12,
  })
  @Transform(transformPhone)
  @ValidateIf((input: CreateCustomerDto) => input.type === 'individual')
  @IsDefined()
  @IsString()
  @MaxLength(12)
  @Matches(/^\+7\d{10}$/)
  phoneNumber?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 254,
  })
  @Transform(trimOptional)
  @ValidateIf((input: CreateCustomerDto) => input.type === 'individual')
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string | null;

  @ApiProperty({ type: String, required: false, nullable: true, maxLength: 32 })
  @Transform(trim)
  @ValidateIf((input: CreateCustomerDto) => input.type === 'individual')
  @IsOptional()
  @IsString()
  @MaxLength(32)
  passportNumber?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 255,
  })
  @Transform(trim)
  @ValidateIf((input: CreateCustomerDto) => input.type === 'individual')
  @IsOptional()
  @IsString()
  @MaxLength(255)
  passportIssuedBy?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 255,
  })
  @Transform(trim)
  @ValidateIf((input: CreateCustomerDto) => input.type === 'legalEntity')
  @IsDefined()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  legalName?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    pattern: '^\\d{10}$',
  })
  @Transform(trim)
  @ValidateIf((input: CreateCustomerDto) => input.type === 'legalEntity')
  @IsDefined()
  @Matches(/^\d{10}$/)
  inn?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    pattern: '^\\d{9}$',
  })
  @Transform(trim)
  @ValidateIf((input: CreateCustomerDto) => input.type === 'legalEntity')
  @IsDefined()
  @Matches(/^\d{9}$/)
  kpp?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    pattern: '^\\d{13}$',
  })
  @Transform(trim)
  @ValidateIf((input: CreateCustomerDto) => input.type === 'legalEntity')
  @IsDefined()
  @Matches(/^\d{13}$/)
  ogrn?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    pattern: '^\\d{9}$',
  })
  @Transform(trim)
  @ValidateIf((input: CreateCustomerDto) => input.type === 'legalEntity')
  @IsDefined()
  @Matches(/^\d{9}$/)
  bik?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    pattern: '^\\d{20}$',
  })
  @Transform(trim)
  @ValidateIf((input: CreateCustomerDto) => input.type === 'legalEntity')
  @IsDefined()
  @Matches(/^\d{20}$/)
  settlementAccount?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 255,
  })
  @Transform(trim)
  @ValidateIf((input: CreateCustomerDto) => input.type === 'legalEntity')
  @IsDefined()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  bankName?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 255,
  })
  @Transform(trim)
  @ValidateIf((input: CreateCustomerDto) => input.type === 'legalEntity')
  @IsDefined()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  directorName?: string | null;
}

// The edit form submits the complete customer record, with explicit nulls for
// cleared optional fields. Required contact fields retain creation validation.
export class UpdateCustomerDto extends CreateCustomerDto {
  @ApiProperty({ type: Number, minimum: 0, maximum: 2147483646 })
  @IsInt()
  @Min(0)
  @Max(2147483646)
  version!: number;
}

export class ListCustomersDto {
  @ApiProperty({ type: String, required: false, maxLength: 255 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  search?: string;
}

export class CustomerDto {
  @ApiProperty({ type: String, enum: CUSTOMER_TYPES }) type!: CustomerType;
  @ApiProperty({ type: String, nullable: true }) passportNumber!: string | null;
  @ApiProperty({ type: String, nullable: true }) passportIssuedBy!:
    string | null;
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String, nullable: true }) firstName!: string | null;
  @ApiProperty({ type: String, nullable: true }) lastName!: string | null;
  @ApiProperty({ type: String, nullable: true }) middleName!: string | null;
  @ApiProperty({ type: String, nullable: true }) phoneNumber!: string | null;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ type: String, nullable: true }) legalName!: string | null;
  @ApiProperty({ type: String, nullable: true }) inn!: string | null;
  @ApiProperty({ type: String, nullable: true }) kpp!: string | null;
  @ApiProperty({ type: String, nullable: true }) ogrn!: string | null;
  @ApiProperty({ type: String, nullable: true }) bik!: string | null;
  @ApiProperty({ type: String, nullable: true }) settlementAccount!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) bankName!: string | null;
  @ApiProperty({ type: String, nullable: true }) directorName!: string | null;
  @ApiProperty({ type: Boolean }) canChangeType!: boolean;
  @ApiProperty({ type: Number }) version!: number;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: string;
}

export class CustomerListDto {
  @ApiProperty({ type: [CustomerDto] }) data!: CustomerDto[];
}

export class CustomerPageQueryDto {
  @ApiProperty({ type: String, required: false, maxLength: 767 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(767)
  fullName?: string;

  @ApiProperty({ type: String, required: false, maxLength: 64 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(64)
  phone?: string;

  @ApiProperty({ type: String, required: false, maxLength: 32 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(32)
  passportNumber?: string;

  @ApiProperty({ type: String, required: false, maxLength: 10 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(10)
  inn?: string;

  @ApiProperty({ type: String, required: false, maxLength: 9 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(9)
  kpp?: string;

  @ApiProperty({ type: String, required: false, enum: CUSTOMER_TYPES })
  @IsOptional()
  @IsIn(CUSTOMER_TYPES)
  type?: CustomerType;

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
}

export class CustomerPageDto extends CustomerListDto {
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: Number }) page!: number;
  @ApiProperty({ type: Number }) pageSize!: number;
}
