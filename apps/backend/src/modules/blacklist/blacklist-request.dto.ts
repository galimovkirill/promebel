import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  BlacklistCreatorDto,
  BlacklistEntryDto,
  ListBlacklistEntriesDto,
} from './blacklist.dto';

export const BLACKLIST_REQUEST_STATUSES = [
  'pending',
  'approved',
  'rejected',
] as const;
export type BlacklistRequestStatus =
  (typeof BLACKLIST_REQUEST_STATUSES)[number];

export class ListBlacklistRequestsDto extends ListBlacklistEntriesDto {
  @ApiProperty({ enum: BLACKLIST_REQUEST_STATUSES, required: false })
  @IsOptional()
  @IsIn(BLACKLIST_REQUEST_STATUSES)
  status?: BlacklistRequestStatus;
}

export class RejectBlacklistRequestDto {
  @ApiProperty({ type: String, maxLength: 4000 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  reason!: string;
}

export class BlacklistRequestDto extends BlacklistEntryDto {
  @ApiProperty({ enum: BLACKLIST_REQUEST_STATUSES })
  status!: BlacklistRequestStatus;
  @ApiProperty({ type: BlacklistCreatorDto, nullable: true })
  reviewedBy!: BlacklistCreatorDto | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  reviewedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) rejectionReason!:
    string | null;
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) entryId!:
    string | null;
}

export class BlacklistRequestListDto {
  @ApiProperty({ type: [BlacklistRequestDto] }) data!: BlacklistRequestDto[];
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: Number }) page!: number;
  @ApiProperty({ type: Number }) pageSize!: number;
}

export class BlacklistRequestSummaryDto {
  @ApiProperty({ type: Number }) pending!: number;
}
