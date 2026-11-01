import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../../', import.meta.url));

export function run(command, args, options = {}) {
  const {
    capture = false,
    label = [command, ...args].join(' '),
    ...spawnOptions
  } = options;
  return new Promise((resolve, reject) => {
    const startedAt = performance.now();
    const stdout = [];
    const stderr = [];
    const child = spawn(command, args, {
      cwd: root,
      detached: process.platform !== 'win32',
      ...spawnOptions,
      stdio: capture ? ['inherit', 'pipe', 'pipe'] : 'inherit',
    });
    if (capture) {
      child.stdout.on('data', (chunk) => stdout.push(chunk));
      child.stderr.on('data', (chunk) => stderr.push(chunk));
    }
    const interrupt = (signal) => {
      try {
        if (process.platform === 'win32') child.kill(signal);
        else process.kill(-child.pid, signal);
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
      }
    };
    const onInterrupt = () => interrupt('SIGINT');
    const onTerminate = () => interrupt('SIGTERM');
    process.on('SIGINT', onInterrupt);
    process.on('SIGTERM', onTerminate);
    const cleanup = () => {
      process.off('SIGINT', onInterrupt);
      process.off('SIGTERM', onTerminate);
    };
    child.on('error', (error) => {
      cleanup();
      reject(error);
    });
    child.on('exit', (code, signal) => {
      cleanup();
      const durationMs = Math.round(performance.now() - startedAt);
      const result = {
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
        durationMs,
      };
      if (code === 0) {
        if (capture)
          console.log(`PASS: ${label} (${(durationMs / 1000).toFixed(1)}s)`);
        resolve(result);
      } else {
        if (capture) {
          console.error(`FAIL: ${label}`);
          if (result.stdout) process.stderr.write(result.stdout);
          if (result.stderr) process.stderr.write(result.stderr);
        }
        reject(new Error(`${command} failed (${signal ?? code}).`));
      }
    });
  });
}

export function reportFailure(error) {
  console.error(error.message);
  process.exitCode = 1;
}
