import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { normalizePhoneSearch } from '../../common/phone';
import type {
  CreateCustomerDto,
  CustomerDto,
  CustomerPageQueryDto,
  ListCustomersDto,
  UpdateCustomerDto,
} from './customers.dto';

export const CUSTOMER_SELECT = {
  id: true,
  type: true,
  firstName: true,
  lastName: true,
  middleName: true,
  phoneNumber: true,
  email: true,
  passportNumber: true,
  passportIssuedBy: true,
  legalName: true,
  inn: true,
  kpp: true,
  ogrn: true,
  bik: true,
  settlementAccount: true,
  bankName: true,
  directorName: true,
  version: true,
  updatedAt: true,
  _count: { select: { orders: true } },
} as const;
type StoredCustomer = Prisma.CustomerGetPayload<{
  select: typeof CUSTOMER_SELECT;
}>;
type RawCustomer = Omit<StoredCustomer, 'updatedAt' | '_count'> & {
  updatedAt: Date;
  linkedOrderCount: bigint;
};

const CUSTOMER_RAW_COLUMNS = Prisma.sql`id,
        CASE WHEN type = 'legal_entity' THEN 'legalEntity' ELSE 'individual' END AS type,
        customer_first_name AS "firstName", customer_last_name AS "lastName",
        customer_middle_name AS "middleName", phone_number AS "phoneNumber",
        email,
        passport_number AS "passportNumber", passport_issued_by AS "passportIssuedBy",
        legal_name AS "legalName", inn, kpp, ogrn, bik,
        settlement_account AS "settlementAccount", bank_name AS "bankName",
        director_name AS "directorName", version, updated_at AS "updatedAt",
        (SELECT count(*) FROM orders WHERE customer_id = customers.id) AS "linkedOrderCount"`;

export function publicCustomer(customer: StoredCustomer): CustomerDto {
  const { _count, ...data } = customer;
  return {
    ...data,
    canChangeType: _count.orders === 0,
    updatedAt: customer.updatedAt.toISOString(),
  };
}

function publicRawCustomer(customer: RawCustomer): CustomerDto {
  const { linkedOrderCount, ...data } = customer;
  return {
    ...data,
    canChangeType: linkedOrderCount === 0n,
    updatedAt: customer.updatedAt.toISOString(),
  };
}

function customerData(input: CreateCustomerDto) {
  if (input.type === 'legalEntity') {
    return {
      type: input.type,
      firstName: null,
      lastName: null,
      middleName: null,
      phoneNumber: null,
      email: null,
      passportNumber: null,
      passportIssuedBy: null,
      legalName: input.legalName!,
      inn: input.inn!,
      kpp: input.kpp!,
      ogrn: input.ogrn!,
      bik: input.bik!,
      settlementAccount: input.settlementAccount!,
      bankName: input.bankName!,
      directorName: input.directorName!,
    };
  }
  return {
    type: input.type,
    firstName: input.firstName!,
    lastName: input.lastName!,
    phoneNumber: input.phoneNumber!,
    middleName: input.middleName || null,
    ...(input.email !== undefined ? { email: input.email || null } : {}),
    ...(input.passportNumber !== undefined
      ? { passportNumber: input.passportNumber || null }
      : {}),
    ...(input.passportIssuedBy !== undefined
      ? { passportIssuedBy: input.passportIssuedBy || null }
      : {}),
    legalName: null,
    inn: null,
    kpp: null,
    ogrn: null,
    bik: null,
    settlementAccount: null,
    bankName: null,
    directorName: null,
  };
}

@Injectable()
export class CustomersService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async page(query: CustomerPageQueryDto) {
    const filters: Prisma.Sql[] = [];
    if (query.type) {
      filters.push(
        Prisma.sql`type = ${query.type === 'legalEntity' ? 'legal_entity' : 'individual'}::customer_type`,
      );
    }
    // Use the same explicit Cyrillic folding as customer lookup, including on
    // PostgreSQL clusters with the C locale. LIKE metacharacters stay literal.
    for (const term of query.fullName?.split(/\s+/).filter(Boolean) ?? []) {
      const pattern = `%${term.toLowerCase().replace(/[\\%_]/g, '\\$&')}%`;
      filters.push(Prisma.sql`lower(translate(
        coalesce(customer_last_name, '') || ' ' ||
        coalesce(customer_first_name, '') || ' ' ||
        coalesce(customer_middle_name, ''),
        'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ',
        'абвгдеёжзийклмнопрстуфхцчшщъыьэюя')) LIKE ${pattern}`);
    }
    if (query.phone) {
      const phone = normalizePhoneSearch(query.phone);
      filters.push(
        phone
          ? Prisma.sql`phone_number LIKE ${`%${phone}%`}`
          : Prisma.sql`FALSE`,
      );
    }
    for (const [column, value] of [
      [Prisma.sql`passport_number`, query.passportNumber],
      [Prisma.sql`inn`, query.inn],
      [Prisma.sql`kpp`, query.kpp],
    ] as const) {
      if (value) {
        const pattern = `%${value.replace(/[\\%_]/g, '\\$&')}%`;
        filters.push(Prisma.sql`${column} LIKE ${pattern}`);
      }
    }
    const where = filters.length
      ? Prisma.sql`WHERE ${Prisma.join(filters, ' AND ')}`
      : Prisma.empty;
    const [data, counts] = await this.prisma.$transaction([
      this.prisma.$queryRaw<RawCustomer[]>(Prisma.sql`
        SELECT ${CUSTOMER_RAW_COLUMNS} FROM customers ${where}
        ORDER BY type, legal_name, customer_last_name, customer_first_name, id
        LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}
      `),
      this.prisma.$queryRaw<{ total: bigint }[]>(Prisma.sql`
        SELECT count(*) AS total FROM customers ${where}
      `),
    ]);
    return {
      data: data.map(publicRawCustomer),
      total: Number(counts[0].total),
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async list(query: ListCustomersDto) {
    const terms = query.search?.split(/\s+/).filter(Boolean) ?? [];
    // Fold Russian letters explicitly: PostgreSQL clusters using the C locale
    // do not case-fold Cyrillic. All search text remains bound SQL parameters.
    const filters = terms.map((term) => {
      const escapedTerm = term.toLowerCase().replace(/[\\%_]/g, '\\$&');
      const phoneTerm = /\d/.test(term) ? normalizePhoneSearch(term) : '';
      return Prisma.sql`(
      lower(translate(
        coalesce(customer_last_name, '') || ' ' ||
        coalesce(customer_first_name, '') || ' ' ||
        coalesce(customer_middle_name, '') || ' ' ||
        coalesce(phone_number, '') || ' ' ||
        coalesce(email, '') || ' ' ||
        coalesce(legal_name, '') || ' ' || coalesce(inn, '') || ' ' ||
        coalesce(kpp, '') || ' ' || coalesce(ogrn, '') || ' ' ||
        coalesce(bik, '') || ' ' || coalesce(settlement_account, '') || ' ' ||
        coalesce(bank_name, '') || ' ' || coalesce(director_name, ''),
        'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ',
        'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'))
      LIKE ${`%${escapedTerm}%`}
      ${phoneTerm ? Prisma.sql`OR phone_number LIKE ${`%${phoneTerm}%`}` : Prisma.empty}
    )`;
    });
    const data = await this.prisma.$queryRaw<RawCustomer[]>(Prisma.sql`
      SELECT ${CUSTOMER_RAW_COLUMNS}
      FROM customers
      ${filters.length ? Prisma.sql`WHERE ${Prisma.join(filters, ' AND ')}` : Prisma.empty}
      ORDER BY type, legal_name, customer_last_name, customer_first_name, id LIMIT 50
    `);
    return { data: data.map(publicRawCustomer) };
  }

  async create(input: CreateCustomerDto) {
    const customer = await this.prisma.customer.create({
      data: {
        ...customerData(input),
        id: randomUUID(),
      },
      select: CUSTOMER_SELECT,
    });
    return publicCustomer(customer);
  }

  async update(id: string, input: UpdateCustomerDto) {
    try {
      const existing = await this.prisma.customer.findUnique({
        where: { id },
        select: { type: true, _count: { select: { orders: true } } },
      });
      if (!existing) throw new NotFoundException('Customer not found.');
      if (existing.type !== input.type && existing._count.orders > 0) {
        throw new ConflictException(
          'Customer type cannot change after an order is linked.',
        );
      }
      const updated = await this.prisma.customer.updateMany({
        where: { id, version: input.version },
        data: {
          ...customerData(input),
          version: { increment: 1 },
        },
      });
      if (updated.count !== 1) {
        const exists = await this.prisma.customer.findUnique({
          where: { id },
          select: { id: true },
        });
        if (!exists) throw new NotFoundException('Customer not found.');
        throw new ConflictException(
          'Customer has changed. Reload before editing.',
        );
      }
      const customer = await this.prisma.customer.findUniqueOrThrow({
        where: { id },
        select: CUSTOMER_SELECT,
      });
      return publicCustomer(customer);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Customer not found.');
      }
      throw error;
    }
  }

  async delete(id: string) {
    try {
      // The existing FK uses RESTRICT. Let PostgreSQL enforce it atomically,
      // including an order attached concurrently with a deletion request.
      await this.prisma.customer.delete({ where: { id } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025')
          throw new NotFoundException('Customer not found.');
        if (error.code === 'P2003')
          throw new ConflictException('Customer has linked orders.');
      }
      throw error;
    }
  }
}
