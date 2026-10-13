import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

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

  @ApiProperty({ type: String, required: false, maxLength: 100 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  method?: string;

  @ApiProperty({ type: String, required: false, maxLength: 255 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  purpose?: string;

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
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: string;
}

export class ContractPaymentListDto {
  @ApiProperty({ type: [ContractPaymentDto] }) data!: ContractPaymentDto[];
  @ApiProperty({ type: String }) paidAmount!: string;
}
