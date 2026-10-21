import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

const SAFE_DISPLAY_NAME = /^[^/\\]+$/u;

export class UploadAttachmentDto {
  @ApiProperty({
    required: false,
    description: 'Optional employee-defined display name.',
    example: 'Утверждённый дизайн кухни',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Matches(SAFE_DISPLAY_NAME)
  displayName?: string;
}

export class RenameAttachmentDto {
  @ApiProperty({ example: 'Утверждённый дизайн кухни' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Matches(SAFE_DISPLAY_NAME)
  displayName!: string;
}

export class AttachmentUploaderDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty()
  name!: string;
}

export class OrderAttachmentDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orderId!: string;

  @ApiProperty()
  displayName!: string;

  @ApiProperty()
  originalName!: string;

  @ApiProperty({ type: String, nullable: true, required: false })
  mediaType!: string | null;

  @ApiProperty({ type: String, example: '18423120' })
  sizeBytes!: string;

  @ApiProperty({ type: AttachmentUploaderDto })
  uploadedBy!: AttachmentUploaderDto;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}
