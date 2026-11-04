import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { isRole } from '../../common/roles';
import { hash } from 'bcryptjs';
import type {
  CreateUserDto,
  ListUsersDto,
  UpdateUserDto,
  UserDto,
} from './users.dto';
import { USER_NAME_SELECT, userDisplayName } from '../../common/user-name';

export const PUBLIC_USER_SELECT = {
  id: true,
  ...USER_NAME_SELECT,
  email: true,
  role: true,
  createdAt: true,
} as const;
type PublicUser = Prisma.UserGetPayload<{ select: typeof PUBLIC_USER_SELECT }>;

export function publicUser(user: PublicUser): UserDto {
  if (!isRole(user.role))
    throw new ForbiddenException('This role is not enabled.');
  return {
    id: user.id.toString(),
    name: userDisplayName(user),
    firstName: user.firstName,
    lastName: user.lastName,
    middleName: user.middleName,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

@Injectable()
export class UsersService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(query: ListUsersDto) {
    const literal = (value: string) => value.replace(/[\\%_]/g, '\\$&');
    const where: Prisma.UserWhereInput = {
      ...(query.fullName && {
        AND: query.fullName.split(/\s+/).map((part) => ({
          OR: ['firstName', 'lastName', 'middleName'].map((field) => ({
            [field]: { contains: literal(part), mode: 'insensitive' },
          })),
        })),
      }),
      ...(query.email && {
        email: { contains: literal(query.email), mode: 'insensitive' },
      }),
      ...(query.role && { role: query.role }),
    };
    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: PUBLIC_USER_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);
    return {
      data: users.map(publicUser),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async create(input: CreateUserDto) {
    const passwordHash = await hash(input.password, 12);
    try {
      const user = await this.prisma.user.create({
        data: {
          firstName: input.firstName,
          lastName: input.lastName,
          middleName: input.middleName ?? null,
          email: input.email,
          passwordHash,
          role: input.role,
        },
        select: PUBLIC_USER_SELECT,
      });
      return publicUser(user);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Пользователь с такой почтой уже существует.',
        );
      }
      throw error;
    }
  }

  async update(id: string, input: UpdateUserDto, currentUserId: string) {
    const userId = this.parseId(id);
    if (
      userId === BigInt(currentUserId) &&
      input.role &&
      input.role !== 'admin'
    ) {
      throw new ConflictException(
        'Нельзя изменить роль текущего администратора.',
      );
    }
    const passwordHash = input.password
      ? await hash(input.password, 12)
      : undefined;
    try {
      const user = await this.prisma.user.update({
        where: { id: userId },
        data: {
          firstName: input.firstName,
          lastName: input.lastName,
          middleName:
            input.middleName === undefined
              ? undefined
              : (input.middleName ?? null),
          email: input.email,
          role: input.role,
          passwordHash,
        },
        select: PUBLIC_USER_SELECT,
      });
      return publicUser(user);
    } catch (error) {
      this.rethrowKnownError(error);
    }
  }

  async delete(id: string, currentUserId: string) {
    const userId = this.parseId(id);
    if (userId === BigInt(currentUserId)) {
      throw new ConflictException('Нельзя удалить текущего пользователя.');
    }
    try {
      await this.prisma.user.delete({ where: { id: userId } });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'Нельзя удалить пользователя, связанного с историей работы.',
        );
      }
      this.rethrowKnownError(error);
    }
  }

  private parseId(id: string) {
    if (!/^\d+$/.test(id))
      throw new BadRequestException('Некорректный идентификатор пользователя.');
    return BigInt(id);
  }

  private rethrowKnownError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        throw new ConflictException(
          'Пользователь с такой почтой уже существует.',
        );
      }
      if (error.code === 'P2025') {
        throw new NotFoundException('Пользователь не найден.');
      }
    }
    throw error;
  }
}
