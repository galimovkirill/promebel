import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import { PUBLIC_USER_SELECT, publicUser } from '../users/users.service';
import type { AuthenticatedRequest } from './session.types';
import type { Role } from '../../common/roles';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const id = request.session.userId;
    if (!id || !/^\d+$/.test(id))
      throw new UnauthorizedException('Please sign in.');
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(id) },
      select: PUBLIC_USER_SELECT,
    });
    if (!user) throw new UnauthorizedException('Please sign in.');
    request.currentUser = publicUser(user);
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const roles = this.reflector.getAllAndOverride<Role[]>('roles', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.currentUser || !roles.includes(request.currentUser.role)) {
      throw new ForbiddenException('You do not have access to this resource.');
    }
    return true;
  }
}
