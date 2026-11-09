const assert = require('node:assert/strict');
const { test } = require('node:test');

require('../../../scripts/lib/database-approval.mjs').requireDatabaseApproval(
  'Reset verification reads a dedicated test database after destructive reset.',
);
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl || !new URL(testUrl).pathname.endsWith('_test'))
  throw new Error('Use a dedicated TEST_DATABASE_URL ending in _test.');
process.env.DATABASE_URL = testUrl;
const { Prisma } = require('../dist/generated/prisma/client');
const { PrismaService } = require('../dist/prisma/prisma.service');
const { applicationTables } = require('../dist/scripts/database-maintenance');

test('reset leaves every application table empty and retains migration history', async () => {
  const prisma = new PrismaService();
  try {
    for (const [model, name] of Object.entries(applicationTables)) {
      const table = Prisma.raw(`"${name.replaceAll('"', '""')}"`);
      const rows = await prisma.$queryRaw`SELECT 1 FROM ${table} LIMIT 1`;
      assert.equal(rows.length, 0, `${model} must be empty`);
    }
    const migrations =
      await prisma.$queryRaw`SELECT 1 FROM "_prisma_migrations" LIMIT 1`;
    assert.equal(migrations.length, 1);
  } finally {
    await prisma.$disconnect();
  }
});
