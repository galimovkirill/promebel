const { mkdirSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app.module');
const { configureApi, apiDocument } = require('../dist/create-app');

async function main() {
  process.env.DATABASE_URL ??=
    'postgresql://unused:unused@localhost:5432/unused';
  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    configureApi(app);
    const target = resolve(__dirname, '../../../docs/api/openapi.json');
    mkdirSync(resolve(target, '..'), { recursive: true });
    writeFileSync(target, JSON.stringify(apiDocument(app), null, 2) + '\n');
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
