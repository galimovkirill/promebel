import type { Request } from 'express';
import type { UserDto } from '../users/users.dto';

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    csrfToken?: string;
  }
}

export type AuthenticatedRequest = Request & { currentUser: UserDto };
