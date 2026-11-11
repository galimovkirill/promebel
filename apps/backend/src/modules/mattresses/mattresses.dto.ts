import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CatalogueEntryInputDto {
  @ApiProperty({ maxLength: 255 })
  @Transform(trim)
  @IsString({ message: 'Введите текст.' })
  @MinLength(1, { message: 'Поле обязательно.' })
  @MaxLength(255, { message: 'Слишком длинный текст.' })
  name!: string;

  @ApiProperty({ minimum: 0, maximum: 2147483647 })
  @IsInt({ message: 'Введите целое число.' })
  @Min(0, { message: 'Значение меньше допустимого.' })
  @Max(2147483647, { message: 'Значение больше допустимого.' })
  sortOrder!: number;

  @ApiProperty()
  @IsBoolean({ message: 'Выберите доступность записи.' })
  isActive!: boolean;
}

export class UpdateCatalogueEntryDto extends CatalogueEntryInputDto {
  @ApiProperty({ minimum: 0, maximum: 2147483646 })
  @IsInt({ message: 'Введите целое число.' })
  @Min(0, { message: 'Значение меньше допустимого.' })
  @Max(2147483646, { message: 'Значение больше допустимого.' })
  version!: number;
}

export class MattressVariantInputDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4', { message: 'Некорректный идентификатор.' })
  coverId!: string;

  @ApiProperty({ minimum: 1, maximum: 10000 })
  @IsInt({ message: 'Введите целое число.' })
  @Min(1, { message: 'Значение меньше допустимого.' })
  @Max(10000, { message: 'Значение больше допустимого.' })
  widthMm!: number;

  @ApiProperty({ minimum: 1, maximum: 10000 })
  @IsInt({ message: 'Введите целое число.' })
  @Min(1, { message: 'Значение меньше допустимого.' })
  @Max(10000, { message: 'Значение больше допустимого.' })
  lengthMm!: number;

  @ApiProperty({ example: '46000.00', pattern: '^\\d{1,10}(\\.\\d{1,2})?$' })
  @IsString({ message: 'Введите текст.' })
  @Matches(/^\d{1,10}(\.\d{1,2})?$/, {
    message: 'Введите цену в рублях с точностью до двух знаков.',
  })
  unitPrice!: string;

  @ApiProperty()
  @IsBoolean({ message: 'Выберите доступность записи.' })
  isActive!: boolean;
}

export class MattressModelInputDto extends CatalogueEntryInputDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4', { message: 'Некорректный идентификатор.' })
  seriesId!: string;

  @ApiProperty({ maxLength: 5000 })
  @Transform(trim)
  @IsString({ message: 'Введите текст.' })
  @MinLength(1, { message: 'Поле обязательно.' })
  @MaxLength(5000, { message: 'Слишком длинный текст.' })
  description!: string;

  @ApiProperty({ type: [MattressVariantInputDto], maxItems: 2000 })
  @IsArray({ message: 'Передайте список вариантов.' })
  @ArrayMaxSize(2000, {
    message: 'Допускается не более 2000 вариантов модели.',
  })
  @ValidateNested({ each: true })
  @Type(() => MattressVariantInputDto)
  variants!: MattressVariantInputDto[];
}

export class UpdateMattressModelDto extends MattressModelInputDto {
  @ApiProperty({ minimum: 0, maximum: 2147483646 })
  @IsInt({ message: 'Введите целое число.' })
  @Min(0, { message: 'Значение меньше допустимого.' })
  @Max(2147483646, { message: 'Значение больше допустимого.' })
  version!: number;
}

export class CatalogueEntryDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() sortOrder!: number;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() version!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}

export class MattressVariantDto extends MattressVariantInputDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}

export class MattressModelDto extends CatalogueEntryDto {
  @ApiProperty({ format: 'uuid' }) seriesId!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ type: [MattressVariantDto] }) variants!: MattressVariantDto[];
}

export class MattressCatalogueDto {
  @ApiProperty({ type: [CatalogueEntryDto] }) series!: CatalogueEntryDto[];
  @ApiProperty({ type: [CatalogueEntryDto] }) covers!: CatalogueEntryDto[];
  @ApiProperty({ type: [MattressModelDto] }) models!: MattressModelDto[];
}
