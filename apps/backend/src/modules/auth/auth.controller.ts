import { randomBytes } from 'node:crypto';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { appConfig } from '../../config';
import { AuthService } from './auth.service';
import { CsrfDto, LoginDto, LoginResponseDto } from './auth.dto';
import { SessionGuard } from './session.guard';
import { UserDto } from '../users/users.dto';
import type { AuthenticatedRequest } from './session.types';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Get('csrf')
  @ApiOkResponse({ type: CsrfDto })
  csrf(@Req() request: Request) {
    request.session.csrfToken ??= randomBytes(32).toString('base64url');
    return { csrfToken: request.session.csrfToken };
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOkResponse({ type: LoginResponseDto })
  async login(@Body() input: LoginDto, @Req() request: Request) {
    const user = await this.auth.login(input);
    await new Promise<void>((resolve, reject) =>
      request.session.regenerate((error) =>
        error ? reject(error) : resolve(),
      ),
    );
    request.session.userId = user.id;
    request.session.csrfToken = randomBytes(32).toString('base64url');
    await new Promise<void>((resolve, reject) =>
      request.session.save((error) => (error ? reject(error) : resolve())),
    );
    return { user, csrfToken: request.session.csrfToken };
  }

  @Get('me')
  @UseGuards(SessionGuard)
  @ApiCookieAuth('session')
  @ApiOkResponse({ type: UserDto })
  me(@Req() request: AuthenticatedRequest) {
    return request.currentUser;
  }

  @Post('logout')
  @HttpCode(204)
  @ApiNoContentResponse()
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await new Promise<void>((resolve, reject) =>
      request.session.destroy((error) => (error ? reject(error) : resolve())),
    );
    response.clearCookie('promebel.sid', {
      httpOnly: true,
      secure: appConfig().secureCookies,
      sameSite: 'lax',
      path: '/',
    });
  }
}
