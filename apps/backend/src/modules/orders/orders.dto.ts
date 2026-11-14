import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsBoolean,
  IsInt,
  Min,
  Max,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  IsDateString,
  ValidateIf,
  IsDefined,
  IsUUID,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, OmitType, PickType } from '@nestjs/swagger';
import { ListUsersDto } from '../users/users.dto';
import { CustomerDto } from '../customers/customers.dto';
import { SUPPORTED_ROLES } from '../../common/roles';
import type { Role } from '../../common/roles';

export const PRODUCT_TYPES = ['cabinetFurniture', 'bed'] as const;

export const ELEVATOR_TYPES = ['none', 'freight', 'passenger'] as const;

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const optionalBoolean = ({ value }: { value: unknown }) => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
};

export class MattressInputDto {
  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 255,
    readOnly: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  modelName?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 5000,
    readOnly: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  modelDescription?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    format: 'uuid',
    description:
      'Required for a new mattress line; existing contracts retain their snapshots.',
  })
  @IsOptional()
  @IsUUID('4')
  catalogueVariantId?: string;

  @ApiProperty({ type: String, required: false, format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  id?: string;

  @ApiProperty({ type: String, maxLength: 255 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  series!: string;

  @ApiProperty({ type: Number, minimum: 1, maximum: 10000 })
  @IsInt()
  @Min(1)
  @Max(10000)
  widthMm!: number;

  @ApiProperty({ type: Number, minimum: 1, maximum: 10000 })
  @IsInt()
  @Min(1)
  @Max(10000)
  lengthMm!: number;

  @ApiProperty({ type: String, maxLength: 255 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  cover!: string;

  @ApiProperty({ type: Number, minimum: 1, maximum: 1000 })
  @IsInt()
  @Min(1)
  @Max(1000)
  quantity!: number;

  @ApiProperty({ type: String, pattern: '^\\d{1,10}(\\.\\d{1,2})?$' })
  @IsString()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/)
  unitPrice!: string;

  @ApiProperty({ type: String, pattern: '^\\d{1,10}(\\.\\d{1,2})?$' })
  @IsString()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/)
  requiredPrepayment!: string;
}

export class CreateOrderDto {
  @ApiProperty({ type: String, enum: [...PRODUCT_TYPES] })
  @IsIn(PRODUCT_TYPES, {
    message: 'Выберите тип изделия: «Корпусная мебель» или «Кровать».',
  })
  productType!: (typeof PRODUCT_TYPES)[number];

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 5000,
  })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  comment?: string | null;

  @ApiProperty({ type: Boolean, default: true, required: false })
  @IsBoolean()
  hasFurniture = true;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 1000,
  })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  address?: string | null;

  @ApiProperty({
    type: Number,
    required: false,
    nullable: true,
    minimum: -2147483648,
    maximum: 2147483647,
  })
  @IsOptional()
  @IsInt()
  @Min(-2147483648)
  @Max(2147483647)
  floor?: number | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    enum: [...ELEVATOR_TYPES],
  })
  @IsOptional()
  @IsIn(ELEVATOR_TYPES)
  elevator?: (typeof ELEVATOR_TYPES)[number] | null;

  @ApiProperty({
    type: String,
    format: 'date',
    required: false,
    description:
      'Order date, defaults to the current calendar date in Europe/Moscow.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  orderDate?: string;

  @ApiProperty({ type: String, format: 'date' })
  @IsDefined()
  @IsString()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  deliveryDateFrom!: string;

  @ApiProperty({ type: String, format: 'date' })
  @IsDefined()
  @IsString()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  deliveryDateTo!: string;

  @ApiProperty({
    type: Number,
    required: false,
    default: 25,
    minimum: 1,
    maximum: 365,
    description: 'Production period in working days.',
  })
  @IsInt()
  @Min(1)
  @Max(365)
  productionDays = 25;

  @ApiProperty({ type: String, format: 'uuid' })
  @Transform(trim)
  @IsDefined()
  @IsUUID('4')
  customerId!: string;

  @ApiProperty({ type: String, format: 'uuid' })
  @IsDefined()
  @IsUUID('4')
  showroomId!: string;

  @ApiProperty({ type: String, maxLength: 255 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  contractNumber!: string;

  @ApiProperty({
    type: String,
    required: false,
    pattern: '^\\d{1,10}(\\.\\d{1,2})?$',
    example: '125000.50',
  })
  @ValidateIf((input: CreateOrderDto) => input.hasFurniture)
  @IsDefined()
  @IsString()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/)
  productCost?: string;

  @ApiProperty({
    type: String,
    required: false,
    pattern: '^\\d{1,10}(\\.\\d{1,2})?$',
    example: '62500.25',
  })
  @ValidateIf((input: CreateOrderDto) => input.hasFurniture)
  @IsDefined()
  @IsString()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/)
  prepayment?: string;

  @ApiProperty({
    type: String,
    pattern: '^\\d{1,10}(\\.\\d{1,2})?$',
    example: '12500.00',
  })
  @IsString()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/)
  deliveryCost!: string;

  @ApiProperty({
    type: String,
    pattern: '^\\d{1,10}(\\.\\d{1,2})?$',
    example: '5000.00',
  })
  @IsString()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/)
  assemblyCost!: string;

  @ApiProperty({
    type: String,
    required: false,
    default: '0',
    pattern: '^\\d{1,10}(\\.\\d{1,2})?$',
    example: '1500.00',
  })
  @IsString()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/)
  liftingCost = '0';

  @ApiProperty({ type: Boolean, default: false, required: false })
  @IsBoolean()
  hasInstallment = false;

  @ApiProperty({
    type: Number,
    required: false,
    nullable: true,
    minimum: 2,
    maximum: 8,
  })
  @ValidateIf((input: CreateOrderDto) => input.hasInstallment)
  @IsDefined()
  @IsInt()
  @Min(2)
  @Max(8)
  installmentPeriod?: number | null;

  @ApiProperty({ type: [MattressInputDto], required: false, default: [] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MattressInputDto)
  mattresses?: MattressInputDto[];
}

export class ListOrdersDto extends PickType(ListUsersDto, [
  'page',
  'pageSize',
] as const) {
  @ApiProperty({ type: String, required: false, maxLength: 255 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  number?: string;

  @ApiProperty({ type: String, required: false, format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  customerId?: string;

  @ApiProperty({ type: String, required: false, format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  showroomId?: string;

  @ApiProperty({ type: String, required: false, pattern: '^\\d+$' })
  @IsOptional()
  @Matches(/^\d+$/)
  createdById?: string;

  @ApiProperty({ type: Boolean, required: false })
  @IsOptional()
  @Transform(optionalBoolean)
  @IsBoolean()
  hasInstallment?: boolean;

  @ApiProperty({ type: String, required: false, format: 'date' })
  @IsOptional()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  orderDateFrom?: string;

  @ApiProperty({ type: String, required: false, format: 'date' })
  @IsOptional()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  orderDateTo?: string;

  @ApiProperty({
    type: String,
    required: false,
    format: 'date',
    description: 'Inclusive delivery-window overlap boundary.',
  })
  @IsOptional()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  deliveryDateFrom?: string;

  @ApiProperty({
    type: String,
    required: false,
    format: 'date',
    description: 'Inclusive delivery-window overlap boundary.',
  })
  @IsOptional()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  deliveryDateTo?: string;

  @ApiProperty({ type: String, required: false, format: 'date' })
  @IsOptional()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  installmentPaymentDateFrom?: string;

  @ApiProperty({ type: String, required: false, format: 'date' })
  @IsOptional()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  installmentPaymentDateTo?: string;
}

export class OrderFilterCreatorDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) name!: string;
}

export class OrderFilterCustomerDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String }) name!: string;
}

export class OrderFilterShowroomDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String }) code!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: Boolean }) isActive!: boolean;
}

export class OrderFilterOptionsDto {
  @ApiProperty({ type: () => [OrderFilterCustomerDto] })
  customers!: OrderFilterCustomerDto[];

  @ApiProperty({ type: () => [OrderFilterShowroomDto] })
  showrooms!: OrderFilterShowroomDto[];

  @ApiProperty({ type: () => [OrderFilterCreatorDto] })
  creators!: OrderFilterCreatorDto[];
}

export class UpdateOrderDto extends OmitType(CreateOrderDto, [
  'deliveryDateFrom',
  'deliveryDateTo',
  'liftingCost',
  'productionDays',
  'customerId',
  'showroomId',
] as const) {
  @ApiProperty({ type: String, format: 'date', required: false })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  deliveryDateFrom?: string;

  @ApiProperty({ type: String, format: 'date', required: false })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  deliveryDateTo?: string;

  @ApiProperty({ type: String, format: 'uuid', required: false })
  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID('4')
  customerId?: string;

  @ApiProperty({ type: String, format: 'uuid', required: false })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID('4')
  showroomId?: string;

  @ApiProperty({
    type: String,
    required: false,
    pattern: '^\\d{1,10}(\\.\\d{1,2})?$',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/)
  liftingCost?: string;

  @ApiProperty({
    type: Number,
    required: false,
    minimum: 1,
    maximum: 365,
    description: 'Production period in working days.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(365)
  productionDays?: number;

  @ApiProperty({ type: Number, minimum: 0, maximum: 2147483646 })
  @IsInt()
  @Min(0)
  @Max(2147483646)
  version!: number;
}

export class OrderCreatorDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: String, enum: [...SUPPORTED_ROLES] }) role!: Role;
}

export class OrderShowroomDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String }) code!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: Boolean }) isActive!: boolean;
}

export class OrderDto {
  @ApiProperty({ type: String, enum: [...PRODUCT_TYPES], nullable: true })
  productType!: (typeof PRODUCT_TYPES)[number] | null;

  @ApiProperty({ type: String, nullable: true }) comment!: string | null;
  @ApiProperty({ type: String, nullable: true }) address!: string | null;
  @ApiProperty({ type: Number, nullable: true }) floor!: number | null;
  @ApiProperty({ type: String, nullable: true, enum: [...ELEVATOR_TYPES] })
  elevator!: (typeof ELEVATOR_TYPES)[number] | null;
  @ApiProperty({ type: String }) liftingCost!: string;
  @ApiProperty({ type: String, format: 'date' }) orderDate!: string;
  @ApiProperty({ type: String, format: 'date' }) deliveryDateFrom!: string;
  @ApiProperty({ type: String, format: 'date' }) deliveryDateTo!: string;
  @ApiProperty({ type: Number, minimum: 1, maximum: 365 })
  productionDays!: number;
  @ApiProperty({ type: CustomerDto })
  customer!: CustomerDto;
  @ApiProperty({ type: OrderShowroomDto })
  showroom!: OrderShowroomDto;
  @ApiProperty({ type: OrderCreatorDto }) createdBy!: OrderCreatorDto;
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({
    type: String,
    description: 'Base number derived from the order contracts',
  })
  number!: string;
  @ApiProperty({ type: Number }) version!: number;
  @ApiProperty({ type: Boolean }) hasFurniture!: boolean;
  @ApiProperty({ type: String }) contractNumber!: string;
  @ApiProperty({ type: String }) productCost!: string;
  @ApiProperty({ type: String }) prepayment!: string;
  @ApiProperty({ type: String }) deliveryCost!: string;
  @ApiProperty({ type: String }) assemblyCost!: string;
  @ApiProperty({ type: Boolean }) hasInstallment!: boolean;
  @ApiProperty({ type: Number, nullable: true }) installmentPeriod!:
    number | null;
  @ApiProperty({ type: String, nullable: true }) installmentSum!: string | null;
  @ApiProperty({ type: String, nullable: true }) installmentMonthlyPayment!:
    string | null;
  @ApiProperty({ type: String }) totalCost!: string;
  @ApiProperty({ type: String }) paidAmount!: string;
  @ApiProperty({ type: String }) balance!: string;
  @ApiProperty({ type: () => [ContractDto] }) contracts!: ContractDto[];
}

export class MattressDetailsDto {
  @ApiProperty({ type: String, nullable: true, format: 'uuid' })
  catalogueVariantId!: string | null;
  @ApiProperty({ type: String, nullable: true }) modelName!: string | null;
  @ApiProperty({ type: String, nullable: true }) modelDescription!:
    string | null;
  @ApiProperty({ type: String }) series!: string;
  @ApiProperty({ type: Number }) widthMm!: number;
  @ApiProperty({ type: Number }) lengthMm!: number;
  @ApiProperty({ type: String }) cover!: string;
  @ApiProperty({ type: Number }) quantity!: number;
  @ApiProperty({ type: String }) unitPrice!: string;
}

export class InstallmentPlanDto {
  @ApiProperty({ type: Boolean }) isLocked!: boolean;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  firstPaymentDate!: string | null;
  @ApiProperty({ type: () => [InstallmentScheduleItemDto] })
  schedule!: InstallmentScheduleItemDto[];
}

export class InstallmentScheduleItemDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: Number }) sequence!: number;
  @ApiProperty({ type: String, format: 'date' }) dueDate!: string;
  @ApiProperty({ type: String }) amount!: string;
  @ApiProperty({ type: String }) paidAmount!: string;
  @ApiProperty({ type: String }) balance!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  lastPaymentAt!: string | null;
  @ApiProperty({
    enum: ['upcoming', 'partial', 'due_today', 'overdue', 'paid'],
  })
  status!: 'upcoming' | 'partial' | 'due_today' | 'overdue' | 'paid';
}

export class LatestContractDocumentDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: Number }) revision!: number;
  @ApiProperty({ type: String, format: 'date-time' }) generatedAt!: string;
  @ApiProperty({ type: String }) templateVersion!: string;
}

export class ContractDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ enum: ['furniture', 'mattress', 'services'] })
  kind!: 'furniture' | 'mattress' | 'services';
  @ApiProperty({ type: String }) number!: string;
  @ApiProperty({ type: String }) totalAmount!: string;
  @ApiProperty({ type: String }) requiredPrepayment!: string;
  @ApiProperty({ enum: ['regular', 'installment'] })
  paymentScheme!: 'regular' | 'installment';
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  issuedAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  mandatoryIssuedAt!: string | null;
  @ApiProperty({ type: LatestContractDocumentDto, nullable: true })
  latestDocument!: LatestContractDocumentDto | null;
  @ApiProperty({ type: LatestContractDocumentDto, nullable: true })
  latestMandatoryDocument!: LatestContractDocumentDto | null;
  @ApiProperty({ type: String }) paidAmount!: string;
  @ApiProperty({ type: MattressDetailsDto, nullable: true })
  mattressDetails!: MattressDetailsDto | null;
  @ApiProperty({ type: InstallmentPlanDto, nullable: true })
  installmentPlan!: InstallmentPlanDto | null;
}

export class OrderListDto {
  @ApiProperty({ type: [OrderDto] }) data!: OrderDto[];
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: Number }) page!: number;
  @ApiProperty({ type: Number }) pageSize!: number;
}
