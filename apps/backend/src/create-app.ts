import 'reflect-metadata';
import { timingSafeEqual } from 'node:crypto';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import session from 'express-session';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { appConfig } from './config';
import { ApiErrorFilter } from './common/api-error.filter';
import './modules/auth/session.types';
import { SessionStoreService } from './modules/auth/session-store.service';

// Covers 2000 catalogue variants plus maximum-length UTF-8 model metadata.
export const API_JSON_BODY_LIMIT_BYTES = 512 * 1024;

export function configureApi(app: NestExpressApplication) {
  app.useBodyParser('json', { limit: API_JSON_BODY_LIMIT_BYTES });
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new ApiErrorFilter());
}

export function apiDocument(app: NestExpressApplication) {
  return SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Promebel CRM API')
      .setVersion('1.0')
      .addCookieAuth('promebel.sid', { type: 'apiKey' }, 'session')
      .build(),
  );
}

export async function createApp(options: { silent?: boolean } = {}) {
  const config = appConfig();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: options.silent ? false : undefined,
  });
  const { store } = app.get(SessionStoreService);
  app.getHttpAdapter().getInstance().set('trust proxy', config.trustProxy);
  app.use(
    helmet({ contentSecurityPolicy: config.production ? undefined : false }),
  );
  app.use((_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(
    session({
      name: 'promebel.sid',
      secret: config.secret,
      store,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: {
        httpOnly: true,
        secure: config.secureCookies,
        sameSite: 'lax',
        maxAge: 8 * 60 * 60 * 1000,
        path: '/',
      },
    }),
  );
  app.use((request: Request, response: Response, next: NextFunction) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next();
    const origin = request.get('origin');
    const token = request.get('x-csrf-token');
    const expected = request.session.csrfToken;
    if (
      (origin && origin !== config.origin) ||
      !token ||
      !expected ||
      Buffer.byteLength(token) !== Buffer.byteLength(expected) ||
      !timingSafeEqual(Buffer.from(token), Buffer.from(expected))
    ) {
      response.status(403).json({
        statusCode: 403,
        message: 'Invalid request token. Please refresh and try again.',
      });
      return;
    }
    next();
  });
  configureApi(app);
  if (!config.production)
    SwaggerModule.setup('api/docs', app, apiDocument(app));
  app.enableShutdownHooks();
  return app;
}
