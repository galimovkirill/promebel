import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { usageReport } from './lib/codex-usage.mjs';
import { root, reportFailure } from './lib/process.mjs';

try {
  const { values } = parseArgs({
    options: {
      'codex-home': {
        type: 'string',
        default: process.env.CODEX_HOME ?? resolve(homedir(), '.codex'),
      },
      project: { type: 'string', default: root },
      since: { type: 'string' },
      limit: { type: 'string', default: '10' },
      json: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log(
      'Usage: pnpm codex:usage [--project PATH] [--codex-home PATH] [--since YYYY-MM-DD] [--limit N] [--json]',
    );
  } else {
    const limit = Number(values.limit);
    if (
      !/^\d+$/.test(values.limit) ||
      !Number.isSafeInteger(limit) ||
      limit < 1
    )
      throw new Error('--limit must be a positive integer.');
    if (
      values.since &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(values.since) ||
        !Number.isFinite(Date.parse(values.since)) ||
        new Date(values.since).toISOString().slice(0, 10) !== values.since)
    )
      throw new Error(
        '--since must be a valid YYYY-MM-DD date (session start, UTC).',
      );
    const report = await usageReport({
      sessionsDirectory: resolve(values['codex-home'], 'sessions'),
      project: values.project,
      since: values.since,
    });
    report.note =
      'Local trace counters, not billed usage or subscription allowance. Cached input is part of input; reasoning is part of output. Live logs are snapshots; forked history may overlap.';
    if (values.json) console.log(JSON.stringify(report, null, 2));
    else {
      console.log(report.note);
      for (const [name, group] of Object.entries(report.groups)) {
        const u = group.usage;
        console.log(
          `${name}: ${group.sessions} sessions; ${group.requests} requests; input ${u.input_tokens}; cached ${u.cached_input_tokens}; uncached ${u.input_tokens - u.cached_input_tokens}; output ${u.output_tokens} (reasoning ${u.reasoning_output_tokens}); fallback ${group.fallbackSessions}; missing ${group.missingSessions}`,
        );
      }
      console.log(
        'Largest sessions: id | role | total | calls | compactions | model/effort',
      );
      for (const session of report.sessions.slice(0, limit))
        console.log(
          `${session.id} | ${session.role} | ${session.usage.total_tokens} | ${session.toolCalls} | ${session.compactions} | ${session.models.join(', ') || 'unknown'}`,
        );
      const warnings = report.sessions.filter(
        (session) => session.warnings.length,
      );
      console.log(
        `Excluded files: ${report.excludedFiles}; duplicate files: ${report.duplicateFiles}; sessions with warnings: ${warnings.length}`,
      );
      for (const session of warnings.slice(0, limit))
        console.log(`${session.id}: ${session.warnings.join('; ')}`);
    }
  }
} catch (error) {
  // Never print a malformed record: it may contain prompts, tool output or secrets.
  reportFailure(
    new Error(
      error.code
        ? `Cannot read session logs (${error.code}). Check --codex-home and file access.`
        : error.message,
    ),
  );
}
