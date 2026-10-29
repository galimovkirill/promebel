export const approvalFlag = '--allow-database-changes';
export const approvalVariable = 'PROMEBEL_DATABASE_CHANGES_APPROVED';

export function requireDatabaseApproval(impact, args = process.argv.slice(2)) {
  if (!args.includes(approvalFlag) && process.env[approvalVariable] !== '1') {
    throw new Error(
      `Database approval required: ${impact}\n` +
        `AGENTS.md requires the user's explicit approval before database-related changes.\n` +
        'After receiving approval for this scope, run the corresponding Make target. ' +
        `${approvalFlag} is reserved for internal helpers. The acknowledgement does not grant permission.`,
    );
  }
  return args.filter((arg) => arg !== approvalFlag);
}

export function approvedEnvironment() {
  return { ...process.env, [approvalVariable]: '1' };
}
