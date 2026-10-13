import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { root } from './process.mjs';

export function composeArgs() {
  const args = [
    'compose',
    '--env-file',
    '.docker/compose.env',
    '-f',
    'compose.yaml',
  ];
  if (existsSync(resolve(root, 'compose.dbeaver.yaml')))
    args.push('-f', 'compose.dbeaver.yaml');
  return args;
}
