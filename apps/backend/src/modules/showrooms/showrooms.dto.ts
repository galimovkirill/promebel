import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsByteLength,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { transformPhone } from '../../common/phone';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const trimNullable = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;
const normalizeCode = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export class CreateShowroomDto {
  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 2048,
    description: 'Permanent HTTP(S) payment URL, at most 2048 UTF-8 bytes.',
  })
  @Transform(trimNullable)
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @IsByteLength(0, 2048)
  @IsUrl({
    protocols: ['http', 'https'],
    require_protocol: true,
    disallow_auth: true,
  })
  paymentUrl?: string | null;

  @ApiProperty({ type: String, maxLength: 32, example: 'MSK-01' })
  @Transform(normalizeCode)
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  @Matches(/^[A-ZА-ЯЁ0-9][A-ZА-ЯЁ0-9_-]*$/u)
  code!: string;

  @ApiProperty({ type: String, maxLength: 255 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name!: string;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 1000,
  })
  @Transform(trimNullable)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  address?: string | null;

  @ApiProperty({ type: String, required: false, nullable: true, maxLength: 12 })
  @Transform(transformPhone)
  @IsOptional()
  @IsString()
  @MaxLength(12)
  @Matches(/^\+7\d{10}$/)
  phoneNumber?: string | null;
}

export class UpdateShowroomDto extends PartialType(CreateShowroomDto) {
  @ApiProperty({ type: Boolean, required: false })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({ type: Number, minimum: 0, maximum: 2147483646 })
  @IsInt()
  @Min(0)
  @Max(2147483646)
  version!: number;
}

export class ListShowroomsDto {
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

export class ShowroomDto {
  @ApiProperty({ type: String, nullable: true }) paymentUrl!: string | null;
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String }) code!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: String, nullable: true }) address!: string | null;
  @ApiProperty({ type: String, nullable: true }) phoneNumber!: string | null;
  @ApiProperty({ type: Boolean }) isActive!: boolean;
  @ApiProperty({ type: Number }) version!: number;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: string;
}

export class ShowroomListDto {
  @ApiProperty({ type: [ShowroomDto] }) data!: ShowroomDto[];
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: Number }) page!: number;
  @ApiProperty({ type: Number }) pageSize!: number;
}
