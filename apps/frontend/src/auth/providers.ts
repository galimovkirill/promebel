import type { AccessControlProvider, AuthProvider } from '@refinedev/core';
import { api, setCsrfToken } from '../api/client';
import {
  cacheCurrentUser,
  clearCurrentUser,
  clearSessionCache,
  getCurrentUser,
} from '../api/query-client';
import type { LoginInput, LoginResponse, User } from '../api/types';
import { canAccess, canAdminister, type PermissionAction } from './permissions';

export const authProvider: AuthProvider = {
  login: async (input: LoginInput) => {
    try {
      const result = await api<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      setCsrfToken(result.csrfToken);
      await clearSessionCache();
      return {
        success: true,
        redirectTo: canAdminister(result.user.role)
          ? '/admin/users'
          : '/workspace',
      };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  },
  logout: async () => {
    try {
      await api<void>('/auth/logout', { method: 'POST' });
      setCsrfToken();
      await clearSessionCache();
      return { success: true, redirectTo: '/login' };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  },
  check: async () => {
    try {
      const user = await api<User>('/auth/me');
      cacheCurrentUser(user);
      return { authenticated: true };
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'statusCode' in error &&
        error.statusCode === 401
      ) {
        clearCurrentUser();
        return { authenticated: false, redirectTo: '/login', logout: true };
      }
      return {
        authenticated: false,
        error: error as Error,
        redirectTo: '/login',
      };
    }
  },
  getIdentity: getCurrentUser,
  getPermissions: async () => (await getCurrentUser()).role,
  onError: async (error) =>
    error.statusCode === 401
      ? { logout: true, redirectTo: '/login', error }
      : { error },
};

export const accessControlProvider: AccessControlProvider = {
  can: async ({ resource, action }) => {
    const user = await getCurrentUser();
    return {
      can: resource
        ? canAccess(user.role, resource, action as PermissionAction)
        : false,
    };
  },
};
