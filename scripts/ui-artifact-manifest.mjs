import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { root } from './lib/process.mjs';

const outputDirectory = resolve(root, 'test-results/ui');
const manifestPath = resolve(outputDirectory, 'artifacts.md');

async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const path = resolve(directory, entry.name);
      return entry.isDirectory() ? filesUnder(path) : [path];
    }),
  );
  return nested.flat();
}

function pngDimensions(buffer) {
  const signature = '89504e470d0a1a0a';
  if (buffer.subarray(0, 8).toString('hex') !== signature) return undefined;
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

let paths = [];
try {
  paths = (await filesUnder(outputDirectory)).filter((path) =>
    path.endsWith('.png'),
  );
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const screenshots = await Promise.all(
  paths.sort().map(async (path) => {
    const [buffer, metadata] = await Promise.all([readFile(path), stat(path)]);
    return {
      path: relative(root, path),
      bytes: metadata.size,
      dimensions: pngDimensions(buffer),
    };
  }),
);

const lines = [
  '# UI visual-review artifacts',
  '',
  screenshots.length
    ? `Review these ${screenshots.length} screenshots for the affected behavior.`
    : 'No screenshots were produced by the selected UI cases.',
  '',
  ...screenshots.map(({ path, bytes, dimensions }) => {
    const size = `${Math.ceil(bytes / 1024)} KiB`;
    const resolution = dimensions
      ? `${dimensions.width}×${dimensions.height}`
      : 'unknown resolution';
    return `- \`${path}\` — ${resolution}, ${size}`;
  }),
  '',
];

await writeFile(manifestPath, lines.join('\n'));
console.log(
  `${screenshots.length} screenshot(s); manifest: ${relative(root, manifestPath)}`,
);
