import { spawnSync } from 'node:child_process';
import { composeArgs } from './lib/compose.mjs';
import { reportFailure, root, run } from './lib/process.mjs';

try {
  const [mode, ...options] = process.argv.slice(2);
  if (
    !['dev', 'prod'].includes(mode) ||
    options.some((option) => !['--dry-run', '--no-build'].includes(option))
  )
    throw new Error(
      'Используйте dev или prod; параметры: --dry-run, --no-build.',
    );
  const args = composeArgs();
  if (mode === 'dev') args.push('-f', 'compose.watch.yaml');
  const commands = [];
  if (!options.includes('--no-build'))
    commands.push([...args, 'build', 'backend', 'frontend']);
  commands.push([
    ...args,
    'up',
    '-d',
    '--no-deps',
    '--wait',
    '--wait-timeout',
    '120',
    'backend',
    'frontend',
  ]);
  if (!options.includes('--dry-run')) {
    // A mode switch is allowed only on an existing stack. Never initialize a
    // database or run migrate as an implicit dependency of app startup.
    const state = spawnSync(
      'docker',
      [...composeArgs(), 'ps', '--status', 'running', '--services', 'postgres'],
      { cwd: root, encoding: 'utf8' },
    );
    if (state.error) throw state.error;
    if (
      state.status !== 0 ||
      !state.stdout.trim().split('\n').includes('postgres')
    )
      throw new Error(
        'Нужен уже запущенный PostgreSQL текущего Docker-проекта. Команда не запускает БД и миграции; их настройка требует отдельного согласования.',
      );
  }
  for (const command of commands) {
    if (options.includes('--dry-run'))
      console.log(JSON.stringify(['docker', ...command]));
    else await run('docker', command);
  }
} catch (error) {
  reportFailure(error);
}
