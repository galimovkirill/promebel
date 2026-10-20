import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { SUPPORTED_ROLES } from '../../common/roles';
import type { Role } from '../../common/roles';

export const PAYMENT_METHODS = ['Наличные', 'Безналичные', 'QR-код'] as const;
export const PAYMENT_PURPOSES = ['Предоплата', 'Доплата'] as const;

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateContractPaymentDto {
  @ApiProperty({ type: String, pattern: '^\\d{1,10}(\\.\\d{1,2})?$' })
  @IsString()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/)
  amount!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  @IsDateString({ strict: true })
  receivedAt!: string;

  @ApiProperty({ type: String, required: false, enum: PAYMENT_METHODS })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsIn(PAYMENT_METHODS)
  method?: (typeof PAYMENT_METHODS)[number];

  @ApiProperty({ type: String, required: false, enum: PAYMENT_PURPOSES })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsIn(PAYMENT_PURPOSES)
  purpose?: (typeof PAYMENT_PURPOSES)[number];

  @ApiProperty({ type: String, required: false, pattern: '^\\d+$' })
  @IsOptional()
  @IsString()
  @Matches(/^\d+$/)
  recordedById?: string;

  @ApiProperty({ type: String, required: false, maxLength: 2000 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class ReverseContractPaymentDto {
  @ApiProperty({ type: String, format: 'date-time' })
  @IsDateString({ strict: true })
  receivedAt!: string;

  @ApiProperty({ type: String, required: false, maxLength: 2000 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class PaymentRecipientDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: String, enum: [...SUPPORTED_ROLES] }) role!: Role;
}

export class PaymentRecipientListDto {
  @ApiProperty({ type: [PaymentRecipientDto] }) data!: PaymentRecipientDto[];
}

export class ContractPaymentDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) contractId!: string;
  @ApiProperty({ type: String }) amount!: string;
  @ApiProperty({ enum: ['receipt', 'refund'] })
  direction!: 'receipt' | 'refund';
  @ApiProperty({ type: String, format: 'date-time' }) receivedAt!: string;
  @ApiProperty({ type: String, nullable: true }) method!: string | null;
  @ApiProperty({ type: String, nullable: true }) purpose!: string | null;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
  @ApiProperty({ type: String, nullable: true }) reversesId!: string | null;
  @ApiProperty({ type: String }) recordedById!: string;
  @ApiProperty({ type: PaymentRecipientDto }) recordedBy!: PaymentRecipientDto;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: string;
}

export class ContractPaymentListDto {
  @ApiProperty({ type: [ContractPaymentDto] }) data!: ContractPaymentDto[];
  @ApiProperty({ type: String }) paidAmount!: string;
}
