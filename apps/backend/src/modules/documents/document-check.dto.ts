import { ApiProperty } from '@nestjs/swagger';

export class DocumentCheckWarningDto {
  @ApiProperty() key!: string;
  @ApiProperty() label!: string;
  @ApiProperty({ enum: ['customer', 'order', 'shared', 'template'] }) source!:
    'customer' | 'order' | 'shared' | 'template';
}
export class DocumentCheckDto {
  @ApiProperty() orderVersion!: number;
  @ApiProperty() contractNumber!: string;
  @ApiProperty() customerName!: string;
  @ApiProperty() totalAmount!: string;
  @ApiProperty() prepayment!: string;
  @ApiProperty({ type: DocumentCheckWarningDto, isArray: true })
  warnings!: DocumentCheckWarningDto[];
}
