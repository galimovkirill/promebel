import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Role } from '../../common/roles';
import type {
  BlacklistRequestStatus,
  ListBlacklistRequestsDto,
} from './blacklist-request.dto';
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

const REQUEST_INCLUDE = {
  ...ENTRY_INCLUDE,
  reviewedBy: { select: { id: true, ...USER_NAME_SELECT } },
} satisfies Prisma.BlacklistRequestInclude;

type StoredRequest = Prisma.BlacklistRequestGetPayload<{
  include: typeof REQUEST_INCLUDE;
}>;
type Actor = { id: string; role: Role };
function publicRequest(request: StoredRequest) {
  return {
    ...publicEntry(request),
    status: request.status as BlacklistRequestStatus,
    reviewedBy: request.reviewedBy
      ? {
          id: request.reviewedBy.id.toString(),
          name: userDisplayName(request.reviewedBy),
        }
      : null,
    reviewedAt: request.reviewedAt?.toISOString() ?? null,
    rejectionReason: request.rejectionReason,
    entryId: request.entryId,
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

  private listWhere(query: ListBlacklistEntriesDto) {
    if (
      query.createdFrom &&
      query.createdTo &&
      query.createdFrom > query.createdTo
    ) {
      throw new BadRequestException('Invalid blacklist date range.');
    }
    const nameParts = query.fullName?.split(/\s+/).filter(Boolean) ?? [];
    return {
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
    };
  }

  async list(query: ListBlacklistEntriesDto) {
    const where = this.listWhere(query);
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

  private async snapshot(
    input: CreateBlacklistEntryDto,
    tx: Prisma.TransactionClient,
  ) {
    const customer = input.customerId
      ? await tx.customer.findUnique({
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
      ? await tx.order.findFirst({
          where: { id: input.orderId, customerId: input.customerId! },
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
    return {
      customerId: input.customerId ?? null,
      lastName,
      firstName,
      middleName,
      phoneNumber,
      address,
      orderNumber,
      reason: input.reason,
    };
  }

  async create(input: CreateBlacklistEntryDto, createdById: string) {
    return this.prisma.$transaction(async (tx) => {
      const snapshot = await this.snapshot(input, tx);
      const now = new Date();
      const entry = await tx.blacklistEntry.create({
        data: {
          id: randomUUID(),
          ...snapshot,
          createdById: BigInt(createdById),
          createdAt: now,
        },
        include: ENTRY_INCLUDE,
      });
      await tx.blacklistRequest.create({
        data: {
          id: randomUUID(),
          ...snapshot,
          status: 'approved',
          createdById: BigInt(createdById),
          createdAt: now,
          reviewedById: BigInt(createdById),
          reviewedAt: now,
          entryId: entry.id,
        },
      });
      return publicEntry(entry);
    });
  }

  async submitRequest(input: CreateBlacklistEntryDto, createdById: string) {
    return this.prisma.$transaction(async (tx) => {
      const snapshot = await this.snapshot(input, tx);
      return publicRequest(
        await tx.blacklistRequest.create({
          data: {
            id: randomUUID(),
            ...snapshot,
            createdById: BigInt(createdById),
          },
          include: REQUEST_INCLUDE,
        }),
      );
    });
  }

  private requestScope(actor: Actor) {
    return actor.role === 'admin' ? {} : { createdById: BigInt(actor.id) };
  }

  async requestSummary(actor: Actor) {
    return {
      pending: await this.prisma.blacklistRequest.count({
        where: { ...this.requestScope(actor), status: 'pending' },
      }),
    };
  }

  async listRequests(query: ListBlacklistRequestsDto, actor: Actor) {
    const where = {
      ...this.listWhere(query),
      ...this.requestScope(actor),
      ...(query.status ? { status: query.status } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.blacklistRequest.findMany({
        where,
        include: REQUEST_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.blacklistRequest.count({ where }),
    ]);
    return {
      data: rows.map(publicRequest),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async reviewRequest(
    id: string,
    reviewerId: string,
    rejectionReason?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const reviewedAt = new Date();
      // The conditional update takes the row lock. A concurrent review can only
      // proceed after this transaction and will then find no pending row.
      const changed = await tx.blacklistRequest.updateMany({
        where: { id, status: 'pending' },
        data: {
          status: rejectionReason === undefined ? 'approved' : 'rejected',
          reviewedById: BigInt(reviewerId),
          reviewedAt,
          rejectionReason: rejectionReason ?? null,
        },
      });
      if (changed.count !== 1) {
        const existing = await tx.blacklistRequest.findUnique({
          where: { id },
          select: { id: true },
        });
        if (!existing) throw new NotFoundException('Заявка не найдена.');
        throw new ConflictException('Заявка уже рассмотрена. Обновите список.');
      }
      const request = await tx.blacklistRequest.findUniqueOrThrow({
        where: { id },
        include: REQUEST_INCLUDE,
      });
      if (rejectionReason !== undefined) return publicRequest(request);
      const entry = await tx.blacklistEntry.create({
        data: {
          id: randomUUID(),
          customerId: request.customerId,
          lastName: request.lastName,
          firstName: request.firstName,
          middleName: request.middleName,
          phoneNumber: request.phoneNumber,
          address: request.address,
          orderNumber: request.orderNumber,
          reason: request.reason,
          createdById: BigInt(reviewerId),
          createdAt: reviewedAt,
        },
      });
      return publicRequest(
        await tx.blacklistRequest.update({
          where: { id },
          data: { entryId: entry.id },
          include: REQUEST_INCLUDE,
        }),
      );
    });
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
