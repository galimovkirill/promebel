import {
  approvedEnvironment,
  requireDatabaseApproval,
} from './lib/database-approval.mjs';
import { reportFailure, run } from './lib/process.mjs';

try {
  const [impact, ...args] = requireDatabaseApproval(process.argv[2]);
  const separator = args.indexOf('--');
  if (!impact || separator < 0 || !args[separator + 1])
    throw new Error(
      'Usage: with-database-approval.mjs <impact> -- <command> [arguments]',
    );
  await run(args[separator + 1], args.slice(separator + 2), {
    env: approvedEnvironment(),
  });
} catch (error) {
  reportFailure(error);
}
