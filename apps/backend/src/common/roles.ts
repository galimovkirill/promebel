import { SetMetadata } from '@nestjs/common';

// Adding a role also requires updating the SQL role check through a migration.
export const SUPPORTED_ROLES = ['admin', 'designer'] as const;
export type Role = (typeof SUPPORTED_ROLES)[number];
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);

export function isRole(value: string): value is Role {
  return SUPPORTED_ROLES.some((role) => role === value);
}
