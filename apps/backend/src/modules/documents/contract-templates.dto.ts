import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class VersionDto {
  @ApiProperty({ minimum: 0, maximum: 2147483646 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(0)
  @Max(2147483646)
  version!: number;
}
export class EditContractVariableDto extends VersionDto {
  @ApiProperty({ maxLength: 255 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  label!: string;
  @ApiProperty({ maxLength: 10000 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  value!: string;
}
export class CreateContractVariableDto {
  @ApiProperty({ pattern: '^custom_[a-z][a-z0-9_]*$', maxLength: 64 })
  @Transform(trim)
  @IsString()
  @Matches(/^custom_[a-z][a-z0-9_]*$/)
  @MaxLength(64)
  key!: string;
  @ApiProperty({ maxLength: 255 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  label!: string;
  @ApiProperty({ enum: ['text', 'multiline', 'number'] })
  @IsIn(['text', 'multiline', 'number'])
  type!: 'text' | 'multiline' | 'number';
  @ApiProperty({ maxLength: 10000 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  value!: string;
}
export class ContractTemplateDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() filename!: string;
  @ApiProperty() version!: number;
}
export class ContractVariableDto {
  @ApiProperty() id!: string;
  @ApiProperty() key!: string;
  @ApiProperty() label!: string;
  @ApiProperty({ enum: ['builtin', 'factory', 'custom'] }) source!:
    'builtin' | 'factory' | 'custom';
  @ApiProperty({ enum: ['text', 'multiline', 'number'] }) type!:
    'text' | 'multiline' | 'number';
  @ApiProperty({ type: String, nullable: true }) value!: string | null;
  @ApiProperty({ type: Number, nullable: true }) version!: number | null;
  @ApiProperty({ type: [String] }) availableIn!: string[];
  @ApiProperty({ type: [String] }) usedBy!: string[];
}
export class TemplateCandidateDto {
  @ApiProperty() id!: string;
  @ApiProperty() templateId!: string;
  @ApiProperty() previewReady!: boolean;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
  @ApiProperty({ type: [String] }) variables!: string[];
  @ApiPropertyOptional({ type: [String] }) referenceVariables?: string[];
  @ApiPropertyOptional({ type: String, nullable: true }) originalFilename?:
    string | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) restoredFromVersion?:
    number | null;
}

export class PublishTemplateDto {
  @ApiPropertyOptional({ maxLength: 1000 })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  changeNote?: string;
}

export class TemplateHistoryQueryDto {
  @ApiPropertyOptional({ minimum: 0, maximum: 2147483647 })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(0)
  @Max(2147483647)
  beforeVersion?: number;
}
export class TemplateRevisionDto {
  @ApiProperty() version!: number;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  publishedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) recordedAt!: string;
  @ApiProperty({ type: String, nullable: true }) publisherName!: string | null;
  @ApiProperty({ type: String, nullable: true }) originalFilename!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) changeNote!: string | null;
  @ApiProperty({ type: Number, nullable: true }) restoredFromVersion!:
    number | null;
}
export class TemplateHistoryDto {
  @ApiProperty() currentVersion!: number;
  @ApiProperty({ type: TemplateRevisionDto, isArray: true })
  items!: TemplateRevisionDto[];
  @ApiProperty({ type: Number, nullable: true }) nextBeforeVersion!:
    number | null;
}
