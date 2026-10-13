import { Injectable } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { Pool } from 'pg';
import { databaseUrl } from '../../config';

@Injectable()
export class SessionStoreService implements OnModuleDestroy {
  private readonly pool = new Pool({ connectionString: databaseUrl() });
  readonly store = new (connectPgSimple(session))({
    pool: this.pool,
    tableName: 'sessions',
    createTableIfMissing: false,
  });

  async onModuleDestroy() {
    await this.store.close();
    await this.pool.end();
  }
}
