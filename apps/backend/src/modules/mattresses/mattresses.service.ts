import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { isPrismaError } from '../../common/prisma-transaction';
import { Prisma } from '../../generated/prisma/client';
import type {
  CatalogueEntryInputDto,
  UpdateCatalogueEntryDto,
  MattressModelInputDto,
  UpdateMattressModelDto,
  MattressCatalogueDto,
} from './mattresses.dto';

const orderBy = [{ sortOrder: 'asc' as const }, { id: 'asc' as const }];
const dates = <T extends { createdAt: Date; updatedAt: Date }>(row: T) => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});
const key = (v: { coverId: string; widthMm: number; lengthMm: number }) =>
  `${v.widthMm}|${v.lengthMm}|${v.coverId.toLowerCase()}`;

@Injectable()
export class MattressesService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async get(includeArchived = false): Promise<MattressCatalogueDto> {
    // A repeatable-read snapshot prevents mixed parent/child state in a response.
    return this.prisma.$transaction(
      async (tx) => {
        const active = includeArchived ? {} : { isActive: true };
        const series = await tx.mattressSeries.findMany({
          where: active,
          orderBy,
        });
        const covers = await tx.mattressCover.findMany({
          where: active,
          orderBy,
        });
        const models = await tx.mattressModel.findMany({
          where: { ...active, seriesId: { in: series.map((s) => s.id) } },
          orderBy,
          include: {
            variants: {
              where: { ...active, coverId: { in: covers.map((c) => c.id) } },
              orderBy: [
                { widthMm: 'asc' },
                { lengthMm: 'asc' },
                { coverId: 'asc' },
              ],
            },
          },
        });
        return {
          series: series.map(dates),
          covers: covers.map(dates),
          models: models.map((m) => ({
            ...dates(m),
            variants: m.variants.map((v) => ({
              ...dates(v),
              unitPrice: v.unitPrice.toFixed(2),
            })),
          })),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  private async write(operation: () => Promise<unknown>) {
    try {
      await operation();
    } catch (error) {
      if (isPrismaError(error, 'P2025', 'P2034'))
        throw new ConflictException(
          'Каталог уже изменён. Загрузите актуальные данные.',
        );
      if (isPrismaError(error, 'P2002'))
        throw new ConflictException(
          'Запись с таким названием или сочетанием характеристик уже существует.',
        );
      if (isPrismaError(error, 'P2003'))
        throw new BadRequestException('Выбранная серия или чехол не найдены.');
      throw error;
    }
    return this.get(true);
  }

  createEntry(kind: 'series' | 'covers', input: CatalogueEntryInputDto) {
    const data = { id: randomUUID(), ...input };
    return this.write(() =>
      kind === 'series'
        ? this.prisma.mattressSeries.create({ data })
        : this.prisma.mattressCover.create({ data }),
    );
  }

  updateEntry(
    kind: 'series' | 'covers',
    id: string,
    input: UpdateCatalogueEntryDto,
  ) {
    const { version, ...fields } = input;
    const args = {
      where: { id, version },
      data: { ...fields, version: { increment: 1 } },
    };
    return this.write(() =>
      kind === 'series'
        ? this.prisma.mattressSeries.update(args)
        : this.prisma.mattressCover.update(args),
    );
  }

  saveModel(
    input: MattressModelInputDto | UpdateMattressModelDto,
    id?: string,
  ) {
    const keys = new Set<string>();
    for (const variant of input.variants) {
      if (keys.has(key(variant)))
        throw new BadRequestException(
          'Размер и чехол повторяются в таблице цен.',
        );
      keys.add(key(variant));
      if (!new Prisma.Decimal(variant.unitPrice).greaterThan(0))
        throw new BadRequestException('Цена должна быть больше нуля.');
    }
    const { name, seriesId, description, sortOrder, isActive, variants } =
      input;
    const modelId = id ?? randomUUID();
    return this.write(() =>
      this.prisma.$transaction(async (tx) => {
        // Guard the parent first. Every matrix mutation shares this revision token.
        const fields = { name, seriesId, description, sortOrder, isActive };
        if (id)
          await tx.mattressModel.update({
            where: { id, version: (input as UpdateMattressModelDto).version },
            data: { ...fields, version: { increment: 1 } },
          });
        else
          await tx.mattressModel.create({ data: { id: modelId, ...fields } });
        const existing = await tx.mattressVariant.findMany({
          where: { modelId },
        });
        const omitted = existing.filter((v) => !keys.has(key(v)) && v.isActive);
        if (omitted.length)
          await tx.mattressVariant.updateMany({
            where: { id: { in: omitted.map((v) => v.id) } },
            data: { isActive: false, version: { increment: 1 } },
          });
        for (const variant of variants) {
          await tx.mattressVariant.upsert({
            where: {
              modelId_widthMm_lengthMm_coverId: {
                modelId,
                widthMm: variant.widthMm,
                lengthMm: variant.lengthMm,
                coverId: variant.coverId,
              },
            },
            create: { id: randomUUID(), modelId, ...variant },
            update: {
              unitPrice: variant.unitPrice,
              isActive: variant.isActive,
              version: { increment: 1 },
            },
          });
        }
      }),
    );
  }
}
