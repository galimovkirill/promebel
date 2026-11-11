import type { Role } from '../api/types';

export type PermissionAction = 'list' | 'show' | 'create' | 'edit' | 'delete';

export function canAccess(
  role: Role,
  resource: string,
  action: PermissionAction,
) {
  if (resource === 'customers') {
    return (
      ['list', 'create', 'edit'].includes(action) ||
      (action === 'delete' && role === 'admin')
    );
  }
  if (resource === 'orders') {
    return (
      ['list', 'show', 'edit'].includes(action) ||
      (action === 'create' && ['admin', 'designer'].includes(role)) ||
      (action === 'delete' && role === 'admin')
    );
  }
  if (resource === 'blacklist-requests') {
    return (
      action === 'list' ||
      (action === 'create' && role === 'designer') ||
      (action === 'edit' && role === 'admin')
    );
  }
  if (resource === 'blacklist') {
    return (
      action === 'list' ||
      (['create', 'edit', 'delete'].includes(action) && role === 'admin')
    );
  }
  if (resource === 'users') {
    return (
      ['list', 'create', 'edit', 'delete'].includes(action) && role === 'admin'
    );
  }
  if (resource === 'mattresses') {
    return ['list', 'create', 'edit'].includes(action) && role === 'admin';
  }
  if (resource === 'contract-templates') {
    return ['list', 'show', 'edit'].includes(action) && role === 'admin';
  }
  if (resource === 'factory-settings') {
    return ['list', 'edit'].includes(action) && role === 'admin';
  }
  if (resource === 'showrooms') {
    return (
      action === 'list' ||
      (['create', 'edit'].includes(action) && role === 'admin')
    );
  }
  if (resource === 'my-statistics')
    return action === 'list' && role === 'designer';
  if (resource === 'analytics') return action === 'list' && role === 'admin';
  return false;
}

export const canCreateOrder = (role?: Role) =>
  role ? canAccess(role, 'orders', 'create') : false;

export const canDeleteOrder = (role?: Role) =>
  role ? canAccess(role, 'orders', 'delete') : false;

export const canDeleteCustomer = (role?: Role) =>
  role ? canAccess(role, 'customers', 'delete') : false;

export const canCreatePayment = (role?: Role) =>
  role ? ['admin', 'designer'].includes(role) : false;

export const canAdminister = (role?: Role) => role === 'admin';

export const canViewMyStatistics = (role?: Role) =>
  role ? canAccess(role, 'my-statistics', 'list') : false;
