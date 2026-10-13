import { QueryClient } from '@tanstack/react-query';
import type { User } from './types';
import { api } from './client';
import { queryKeys } from './query-keys';

export const queryClient = new QueryClient();

export function getCurrentUser() {
  return queryClient.fetchQuery<User>({
    queryKey: queryKeys.sessionIdentity,
    queryFn: () => api<User>('/auth/me'),
    staleTime: 30_000,
    retry: false,
  });
}

export function cacheCurrentUser(user: User) {
  queryClient.setQueryData(queryKeys.sessionIdentity, user);
}

export function clearCurrentUser() {
  queryClient.removeQueries({
    queryKey: queryKeys.sessionIdentity,
    exact: true,
  });
}

export async function clearSessionCache() {
  // Account switches must not reuse another user's profile, permissions or data.
  await queryClient.cancelQueries();
  queryClient.removeQueries();
}
