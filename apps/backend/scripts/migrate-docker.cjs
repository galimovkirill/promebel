const { spawnSync } = require('node:child_process');
const { Pool } = require('pg');
const { databaseUrl } = require('../dist/config');

async function main() {
  const migration = spawnSync(
    process.execPath,
    [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'],
    { stdio: 'inherit' },
  );
  if (migration.error) throw migration.error;
  if (migration.status !== 0) throw new Error('Database migration failed.');
  const pool = new Pool({ connectionString: databaseUrl() });
  try {
    await pool.query(
      'REVOKE ALL ON TABLE public._prisma_migrations FROM promebel_app',
    );
  } finally {
    await pool.end();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
