import { randomBytes } from 'node:crypto';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { publicUser } from '../users/users.service';
import type { LoginDto } from './auth.dto';

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash = '';

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async onModuleInit() {
    this.dummyHash = await hash(randomBytes(32).toString('hex'), 12);
  }

  async login(input: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
    });
    const matches = await compare(
      input.password,
      user?.passwordHash ?? this.dummyHash,
    );
    if (!user || !matches)
      throw new UnauthorizedException('Invalid email or password.');
    return publicUser(user);
  }
}
