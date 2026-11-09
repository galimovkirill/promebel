import { composeArgs } from './lib/compose.mjs';
import {
  approvedEnvironment,
  requireDatabaseApproval,
} from './lib/database-approval.mjs';
import { reportFailure, run } from './lib/process.mjs';

try {
  const [action, ...extra] = requireDatabaseApproval(
    'Full Compose operations may initialize or migrate PostgreSQL, stop database services, or create an admin.',
  );
  const commands = {
    up: ['up', '--build', '-d', '--wait'],
    down: ['down'],
    admin: ['run', '--rm', 'admin'],
    'db-reset': ['run', '--build', '--rm', '--no-deps', 'db-reset'],
    seed: ['run', '--build', '--rm', 'demo-reset'],
  };
  if (!commands[action] || extra.length)
    throw new Error(
      'Supported actions: up, down, admin, db-reset, seed; no additional options.',
    );
  await run('docker', [...composeArgs(), ...commands[action]], {
    env: approvedEnvironment(),
  });
} catch (error) {
  reportFailure(error);
}
