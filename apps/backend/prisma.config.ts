import { resolve } from 'node:path';
import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';
import { secretValue } from './src/config';

config({ path: resolve(__dirname, '../../.env'), quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    url:
      secretValue('DATABASE_URL') ??
      'postgresql://promebel:promebel@localhost:5432/promebel',
  },
});
