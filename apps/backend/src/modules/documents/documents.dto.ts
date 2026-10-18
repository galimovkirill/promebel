import { ApiProperty } from '@nestjs/swagger';

export class ContractDocumentDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String, format: 'uuid' }) contractId!: string;
  @ApiProperty({ enum: ['main', 'mandatory'] })
  kind!: 'main' | 'mandatory';
  @ApiProperty({ type: Number }) revision!: number;
  @ApiProperty({ type: String }) templateVersion!: string;
  @ApiProperty({ type: String, format: 'date-time' }) generatedAt!: string;
}
