import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { contractBaseNumber } from '../../common/contract-number';
import { normalizePhoneSearch } from '../../common/phone';
import { USER_NAME_SELECT, userDisplayName } from '../../common/user-name';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import type {
  CreateBlacklistEntryDto,
  ListBlacklistEntriesDto,
  UpdateBlacklistEntryDto,
} from './blacklist.dto';

const CUSTOMER_NAME_SELECT = {
  type: true,
  firstName: true,
  lastName: true,
  middleName: true,
  phoneNumber: true,
} as const;

const ENTRY_INCLUDE = {
  createdBy: { select: { id: true, ...USER_NAME_SELECT } },
} satisfies Prisma.BlacklistEntryInclude;

type StoredEntry = Prisma.BlacklistEntryGetPayload<{
  include: typeof ENTRY_INCLUDE;
}>;

function publicEntry(entry: StoredEntry) {
  const fullName = [entry.lastName, entry.firstName, entry.middleName]
    .filter(Boolean)
    .join(' ');
  return {
    id: entry.id,
    customerId: entry.customerId,
    fullName,
    lastName: entry.lastName,
    firstName: entry.firstName,
    middleName: entry.middleName,
    phoneNumber: entry.phoneNumber,
    address: entry.address,
    orderNumber: entry.orderNumber,
    reason: entry.reason,
    createdBy: {
      id: entry.createdBy.id.toString(),
      name: userDisplayName(entry.createdBy),
    },
    createdAt: entry.createdAt.toISOString(),
  };
}

@Injectable()
export class BlacklistService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async orderOptions() {
    const entries = await this.prisma.blacklistEntry.findMany({
      where: { orderNumber: { not: null } },
      select: { orderNumber: true },
      distinct: ['orderNumber'],
      orderBy: { orderNumber: 'asc' },
    });
    return {
      data: entries.flatMap(({ orderNumber }) =>
        orderNumber === null ? [] : [orderNumber],
      ),
    };
  }

  async list(query: ListBlacklistEntriesDto) {
    if (
      query.createdFrom &&
      query.createdTo &&
      query.createdFrom > query.createdTo
    ) {
      throw new BadRequestException('Invalid blacklist date range.');
    }
    const nameParts = query.fullName?.split(/\s+/).filter(Boolean) ?? [];
    const where = {
      ...(query.fullName
        ? {
            AND: nameParts.map((part) => ({
              OR: [
                { lastName: { contains: part, mode: 'insensitive' as const } },
                {
                  firstName: { contains: part, mode: 'insensitive' as const },
                },
                {
                  middleName: { contains: part, mode: 'insensitive' as const },
                },
              ],
            })),
          }
        : {}),
      ...(query.phone
        ? {
            phoneNumber: {
              contains: normalizePhoneSearch(query.phone),
            },
          }
        : {}),
      ...(query.orderNumber
        ? {
            orderNumber: {
              contains: query.orderNumber,
              mode: 'insensitive' as const,
            },
          }
        : {}),
      ...(query.createdFrom || query.createdTo
        ? {
            createdAt: {
              ...(query.createdFrom
                ? { gte: new Date(`${query.createdFrom}T00:00:00+03:00`) }
                : {}),
              ...(query.createdTo
                ? { lte: new Date(`${query.createdTo}T23:59:59.999+03:00`) }
                : {}),
            },
          }
        : {}),
    } satisfies Prisma.BlacklistEntryWhereInput;
    const [entries, total] = await this.prisma.$transaction([
      this.prisma.blacklistEntry.findMany({
        where,
        include: ENTRY_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.blacklistEntry.count({ where }),
    ]);
    return {
      data: entries.map(publicEntry),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async create(input: CreateBlacklistEntryDto, createdById: string) {
    const customer = input.customerId
      ? await this.prisma.customer.findUnique({
          where: { id: input.customerId },
          select: CUSTOMER_NAME_SELECT,
        })
      : null;
    if (input.customerId && !customer)
      throw new BadRequestException('Invalid customer assignment.');
    if (customer?.type === 'legalEntity')
      throw new BadRequestException(
        'Only individual customers can be blacklisted.',
      );
    if (input.orderId && !input.customerId)
      throw new BadRequestException('An order requires a customer.');
    const order = input.orderId
      ? await this.prisma.order.findFirst({
          where: { id: input.orderId, customerId: input.customerId },
          select: {
            address: true,
            contracts: { select: { kind: true, number: true } },
          },
        })
      : null;
    if (input.orderId && !order)
      throw new BadRequestException('Invalid order assignment.');
    const lastName = customer ? customer.lastName! : input.lastName!;
    const firstName = customer ? customer.firstName! : input.firstName!;
    const middleName = customer
      ? customer.middleName
      : (input.middleName ?? null);
    const phoneNumber = customer
      ? customer.phoneNumber
      : (input.phoneNumber ?? null);
    const address = order?.address ?? null;
    const orderNumber = order ? contractBaseNumber(order.contracts) : null;
    return publicEntry(
      await this.prisma.blacklistEntry.create({
        data: {
          id: randomUUID(),
          customerId: input.customerId ?? null,
          lastName,
          firstName,
          middleName,
          phoneNumber,
          address,
          orderNumber,
          reason: input.reason,
          createdById: BigInt(createdById),
        },
        include: ENTRY_INCLUDE,
      }),
    );
  }

  async update(id: string, input: UpdateBlacklistEntryDto) {
    try {
      return publicEntry(
        await this.prisma.blacklistEntry.update({
          where: { id },
          data: {
            lastName: input.lastName,
            firstName: input.firstName,
            middleName: input.middleName,
            phoneNumber: input.phoneNumber,
            reason: input.reason,
          },
          include: ENTRY_INCLUDE,
        }),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Blacklist entry not found.');
      }
      throw error;
    }
  }

  async delete(id: string) {
    try {
      await this.prisma.blacklistEntry.delete({ where: { id } });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Blacklist entry not found.');
      }
      throw error;
    }
  }
}
