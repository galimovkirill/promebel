import { Transform, Type } from 'class-transformer';
import {
  IsByteLength,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { SUPPORTED_ROLES } from '../../common/roles';
import type { Role } from '../../common/roles';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;
const optionalTrim = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed || undefined;
};

export class CreateUserDto {
  @ApiProperty({ type: String, maxLength: 255 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  firstName!: string;

  @ApiProperty({ type: String, maxLength: 255 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  lastName!: string;

  @ApiProperty({ type: String, required: false, maxLength: 255 })
  @Transform(optionalTrim)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  middleName?: string;

  @ApiProperty({ type: String, format: 'email', maxLength: 254 })
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ type: String, minLength: 8, maxLength: 72, writeOnly: true })
  @IsString()
  @MinLength(8)
  @IsByteLength(8, 72)
  password!: string;

  @ApiProperty({ type: String, enum: [...SUPPORTED_ROLES] })
  @IsIn(SUPPORTED_ROLES)
  role!: Role;
}

export class UpdateUserDto extends PartialType(CreateUserDto) {}

export class ListUsersDto {
  @ApiProperty({ type: String, required: false, maxLength: 767 })
  @Transform(optionalTrim)
  @IsOptional()
  @IsString()
  @MaxLength(767)
  fullName?: string;

  @ApiProperty({ type: String, required: false, maxLength: 254 })
  @Transform(optionalTrim)
  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;

  @ApiProperty({ type: String, required: false, enum: [...SUPPORTED_ROLES] })
  @IsOptional()
  @IsIn(SUPPORTED_ROLES)
  role?: Role;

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

export class UserDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: String }) firstName!: string;
  @ApiProperty({ type: String }) lastName!: string;
  @ApiProperty({ type: String, nullable: true }) middleName!: string | null;
  @ApiProperty({ type: String, format: 'email' }) email!: string;
  @ApiProperty({ type: String, enum: [...SUPPORTED_ROLES] }) role!: Role;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: string;
}

export class UserListDto {
  @ApiProperty({ type: [UserDto] }) data!: UserDto[];
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: Number }) page!: number;
  @ApiProperty({ type: Number }) pageSize!: number;
}
