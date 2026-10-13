import { composeArgs } from './lib/compose.mjs';
import { reportFailure, run } from './lib/process.mjs';

try {
  const args = process.argv.slice(2);
  if (args.some((arg) => !['--no-build', '--dry-run'].includes(arg)))
    throw new Error('Supported options: --no-build, --dry-run.');
  const commands = [];
  if (!args.includes('--no-build'))
    commands.push([...composeArgs(), 'build', 'frontend']);
  commands.push([
    ...composeArgs(),
    'up',
    '-d',
    '--no-deps',
    '--wait',
    'frontend',
  ]);
  for (const command of commands) {
    if (args.includes('--dry-run'))
      console.log(JSON.stringify(['docker', ...command]));
    else await run('docker', command);
  }
} catch (error) {
  reportFailure(error);
}
