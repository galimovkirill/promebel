import { createReadStream } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';

const counters = [
  'input_tokens',
  'cached_input_tokens',
  'output_tokens',
  'reasoning_output_tokens',
  'total_tokens',
];

function usage(value) {
  if (
    !value ||
    !counters.every(
      (key) => Number.isSafeInteger(value[key]) && value[key] >= 0,
    )
  )
    return null;
  if (
    value.cached_input_tokens > value.input_tokens ||
    value.reasoning_output_tokens > value.output_tokens ||
    value.total_tokens !== value.input_tokens + value.output_tokens
  )
    return null;
  return Object.fromEntries(counters.map((key) => [key, value[key]]));
}

function add(target, value) {
  for (const key of counters) target[key] += value[key];
}

function emptyUsage() {
  return Object.fromEntries(counters.map((key) => [key, 0]));
}

function role(source) {
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source);
    } catch {
      return 'root';
    }
  }
  if (source?.subagent?.thread_spawn) return 'spawned';
  if (source?.subagent?.other === 'guardian') return 'guardian';
  return source?.subagent ? 'other' : 'root';
}

export async function readUsageFile(path) {
  const result = {
    id: null,
    project: null,
    startedAt: null,
    role: 'root',
    models: [],
    requests: 0,
    toolCalls: 0,
    taskStarts: 0,
    compactions: 0,
    malformedLines: 0,
    invalidUsageRecords: 0,
    warnings: [],
    usage: emptyUsage(),
  };
  let lastThreadUsage = null;
  let fallback = null;
  const models = new Set();
  const lines = createInterface({
    input: createReadStream(path),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    if (!line.trim()) continue;
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      result.malformedLines++;
      continue;
    }
    const payload = record?.payload;
    if (!payload || typeof payload !== 'object') continue;
    if (record.type === 'session_meta') {
      if (result.id && result.id !== (payload.id ?? payload.session_id)) {
        result.warnings.push('conflicting session metadata');
        continue;
      }
      result.id = payload.id ?? payload.session_id ?? null;
      result.project =
        typeof payload.cwd === 'string' ? resolve(payload.cwd) : null;
      result.startedAt ??= payload.timestamp ?? record.timestamp ?? null;
      result.role = role(payload.source);
    }
    if (record.type === 'turn_context' && typeof payload.model === 'string')
      models.add(`${payload.model}/${payload.effort ?? 'unknown'}`);
    if (record.type === 'compacted') result.compactions++;
    if (
      record.type === 'response_item' &&
      ['custom_tool_call', 'function_call'].includes(payload.type)
    )
      result.toolCalls++;
    if (record.type === 'event_msg' && payload.type === 'task_started')
      result.taskStarts++;
    if (record.type === 'token_usage_record') {
      const value = usage(payload.usage);
      if (value) {
        add(result.usage, value);
        result.requests++;
      } else result.invalidUsageRecords++;
      lastThreadUsage = usage(payload.thread_token_usage);
    }
    if (record.type === 'event_msg' && payload.type === 'token_count')
      fallback = usage(payload.info?.total_token_usage) ?? fallback;
  }
  result.models = [...models].sort();
  result.measurement = result.requests
    ? 'requests'
    : fallback
      ? 'cumulative-fallback'
      : 'missing';
  if (!result.requests && fallback) result.usage = fallback;
  if (
    result.requests &&
    lastThreadUsage &&
    counters.some((key) => result.usage[key] !== lastThreadUsage[key])
  )
    result.warnings.push('request sum differs from final thread counter');
  if (result.requests && !lastThreadUsage)
    result.warnings.push('final thread counter unavailable for reconciliation');
  if (result.malformedLines)
    result.warnings.push('malformed or incomplete JSONL lines skipped');
  if (result.invalidUsageRecords)
    result.warnings.push('invalid usage records skipped');
  if (
    !result.id ||
    !result.project ||
    !Number.isFinite(Date.parse(result.startedAt))
  )
    result.warnings.push('missing or invalid session metadata');
  return result;
}

async function* rolloutFiles(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) yield* rolloutFiles(path);
    else if (entry.isFile() && entry.name.endsWith('.jsonl')) yield path;
  }
}

export async function usageReport({
  sessionsDirectory,
  project,
  since = null,
}) {
  const sessions = new Map();
  const report = {
    sessions: [],
    groups: {},
    duplicateFiles: 0,
    excludedFiles: 0,
  };
  for await (const path of rolloutFiles(sessionsDirectory)) {
    const session = await readUsageFile(path);
    const childPath = session.project
      ? relative(resolve(project), session.project)
      : '..';
    if (
      !session.id ||
      childPath === '..' ||
      childPath.startsWith(`..${sep}`) ||
      !Number.isFinite(Date.parse(session.startedAt)) ||
      (since && Date.parse(session.startedAt) < Date.parse(since))
    ) {
      report.excludedFiles++;
      continue;
    }
    const previous = sessions.get(session.id);
    if (previous) {
      report.duplicateFiles++;
      // A duplicate rollout is an alternative snapshot, not another token charge.
      session.warnings.push(
        'duplicate session files; snapshot with largest total retained',
      );
      if (previous.usage.total_tokens >= session.usage.total_tokens) {
        previous.warnings = [
          ...new Set([...previous.warnings, ...session.warnings]),
        ];
        continue;
      }
    }
    sessions.set(session.id, session);
  }
  report.sessions = [...sessions.values()].sort(
    (a, b) =>
      b.usage.total_tokens - a.usage.total_tokens || a.id.localeCompare(b.id),
  );
  for (const session of report.sessions) {
    const group = (report.groups[session.role] ??= {
      sessions: 0,
      requests: 0,
      fallbackSessions: 0,
      missingSessions: 0,
      usage: emptyUsage(),
    });
    group.sessions++;
    group.requests += session.requests;
    group.fallbackSessions += Number(
      session.measurement === 'cumulative-fallback',
    );
    group.missingSessions += Number(session.measurement === 'missing');
    add(group.usage, session.usage);
  }
  return report;
}
