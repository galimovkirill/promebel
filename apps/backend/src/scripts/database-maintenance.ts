import { Prisma } from '../generated/prisma/client';

// Exhaustive model mapping: adding a Prisma model requires updating maintenance.
export const applicationTables = {
  User: 'users',
  Customer: 'customers',
  BlacklistRequest: 'blacklist_requests',
  BlacklistEntry: 'blacklist_entries',
  Order: 'orders',
  OrderAttachment: 'order_attachments',
  Showroom: 'showrooms',
  Contract: 'contracts',
  MattressContractDetails: 'mattress_contract_details',
  ServiceContractLine: 'service_contract_lines',
  InstallmentPlan: 'installment_plans',
  InstallmentScheduleItem: 'installment_schedule_items',
  ContractPayment: 'contract_payments',
  InstallmentPaymentAllocation: 'installment_payment_allocations',
  ContractDocument: 'contract_documents',
  Session: 'sessions',
  FactorySettings: 'factory_settings',
  MattressSeries: 'mattress_series',
  MattressCover: 'mattress_covers',
  MattressModel: 'mattress_models',
  MattressVariant: 'mattress_variants',
  ContractTemplateVariable: 'contract_template_variables',
  ContractTemplateState: 'contract_template_states',
  ContractTemplateRevision: 'contract_template_revisions',
  ContractTemplateVariableUsage: 'contract_template_variable_usages',
} satisfies Record<Prisma.ModelName, string>;

const tables = Object.values(applicationTables).map((name) =>
  Prisma.raw(`"${name.replaceAll('"', '""')}"`),
);
const tableList = Prisma.join(tables);

export async function clearApplicationData(tx: Prisma.TransactionClient) {
  await tx.$executeRaw`TRUNCATE TABLE ${tableList} RESTART IDENTITY`;
}

export async function requireEmptyDatabase(tx: Prisma.TransactionClient) {
  // Block concurrent writes until the seed commits or rolls back.
  await tx.$executeRaw`LOCK TABLE ${tableList} IN ACCESS EXCLUSIVE MODE`;
  for (const table of tables) {
    const rows = await tx.$queryRaw<unknown[]>`SELECT 1 FROM ${table} LIMIT 1`;
    if (rows.length) {
      throw new Error(
        'База данных не пуста. Данные не изменены. Сначала выполните make db ACTION=reset.',
      );
    }
  }
}
