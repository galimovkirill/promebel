import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { isRole } from '../../common/roles';
import { hash } from 'bcryptjs';
import type { CreateUserDto, ListUsersDto, UserDto } from './users.dto';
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
    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        select: PUBLIC_USER_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.user.count(),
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
}
