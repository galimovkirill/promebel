import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  CreateShowroomDto,
  ListShowroomsDto,
  ShowroomDto,
  UpdateShowroomDto,
} from './showrooms.dto';

const publicShowroom = (showroom: {
  id: string;
  code: string;
  name: string;
  address: string | null;
  phoneNumber: string | null;
  paymentUrl: string | null;
  isActive: boolean;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}): ShowroomDto => ({
  ...showroom,
  createdAt: showroom.createdAt.toISOString(),
  updatedAt: showroom.updatedAt.toISOString(),
});

@Injectable()
export class ShowroomsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(query: ListShowroomsDto) {
    const [showrooms, total] = await this.prisma.$transaction([
      this.prisma.showroom.findMany({
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.showroom.count(),
    ]);
    return {
      data: showrooms.map(publicShowroom),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async create(input: CreateShowroomDto) {
    try {
      return publicShowroom(
        await this.prisma.showroom.create({
          data: {
            id: randomUUID(),
            code: input.code,
            name: input.name,
            address: input.address ?? null,
            phoneNumber: input.phoneNumber ?? null,
            paymentUrl: input.paymentUrl ?? null,
          },
        }),
      );
    } catch (error) {
      this.rethrowKnownError(error);
    }
  }

  async get(id: string) {
    const showroom = await this.prisma.showroom.findUnique({ where: { id } });
    if (!showroom) throw new NotFoundException('Салон не найден.');
    return publicShowroom(showroom);
  }

  async update(id: string, input: UpdateShowroomDto) {
    try {
      const { version, ...data } = input;
      const updated = await this.prisma.showroom.updateMany({
        where: { id, version },
        data: { ...data, version: { increment: 1 } },
      });
      if (updated.count !== 1) {
        const exists = await this.prisma.showroom.findUnique({
          where: { id },
          select: { id: true },
        });
        if (!exists) throw new NotFoundException('Салон не найден.');
        throw new ConflictException(
          'Салон уже изменён другим администратором.',
        );
      }
      return publicShowroom(
        await this.prisma.showroom.findUniqueOrThrow({ where: { id } }),
      );
    } catch (error) {
      this.rethrowKnownError(error);
    }
  }

  private rethrowKnownError(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('Салон с таким кодом уже существует.');
    }
    throw error;
  }
}
