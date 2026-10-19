import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import type { FactorySettings } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  FactorySettingsDto,
  UpdateFactorySettingsDto,
} from './settings.dto';

function publicSettings(settings: FactorySettings): FactorySettingsDto {
  return {
    sellerLegalName: settings.sellerLegalName,
    sellerDirectorName: settings.sellerDirectorName,
    prepaymentPercent: settings.prepaymentPercent?.toFixed(2) ?? null,
    installmentPrepaymentPercent:
      settings.installmentPrepaymentPercent?.toFixed(2) ?? null,
    assemblyPercent: settings.assemblyPercent?.toFixed(2) ?? null,
    liftingPercent: settings.liftingPercent.toFixed(2),
    installmentMaxValue: settings.installmentMaxValue.toFixed(2),
    version: settings.version,
    updatedAt: settings.updatedAt.toISOString(),
  };
}

@Injectable()
export class SettingsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async get() {
    const settings = await this.prisma.factorySettings.findUnique({
      where: { id: 1 },
    });
    if (!settings) throw new NotFoundException('Настройки фабрики не найдены.');
    return publicSettings(settings);
  }

  async getAssemblyPercent() {
    const settings = await this.prisma.factorySettings.findUnique({
      where: { id: 1 },
      select: { assemblyPercent: true },
    });
    if (!settings) throw new NotFoundException('Настройки фабрики не найдены.');
    return { assemblyPercent: settings.assemblyPercent?.toFixed(2) ?? null };
  }

  async getLiftingPercent() {
    const settings = await this.prisma.factorySettings.findUnique({
      where: { id: 1 },
      select: { liftingPercent: true },
    });
    if (!settings) throw new NotFoundException('Настройки фабрики не найдены.');
    return { liftingPercent: settings.liftingPercent.toFixed(2) };
  }

  async update(input: UpdateFactorySettingsDto) {
    for (const value of [
      input.prepaymentPercent,
      input.installmentPrepaymentPercent,
      input.assemblyPercent,
      input.liftingPercent,
    ]) {
      if (new Prisma.Decimal(value).greaterThan(100))
        throw new BadRequestException('Процент должен быть от 0 до 100.');
    }
    try {
      const settings = await this.prisma.factorySettings.update({
        where: { id: 1, version: input.version },
        data: {
          sellerLegalName: input.sellerLegalName,
          sellerDirectorName: input.sellerDirectorName,
          prepaymentPercent: input.prepaymentPercent,
          installmentPrepaymentPercent: input.installmentPrepaymentPercent,
          assemblyPercent: input.assemblyPercent,
          liftingPercent: input.liftingPercent,
          installmentMaxValue: input.installmentMaxValue,
          version: { increment: 1 },
        },
      });
      return publicSettings(settings);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      )
        throw new ConflictException(
          'Настройки уже изменены другим администратором.',
        );
      throw error;
    }
  }
}
