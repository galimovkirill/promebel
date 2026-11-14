import { readContractTemplate } from './contract-templates';
import { fillTemplate, type TemplateValues } from './contract-template-values';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

export type ContractPartySnapshot = {
  fullName: string;
  phoneNumber: string;
  email: string;
  passportNumber: string;
  passportIssuedBy: string;
  address: string;
};

export type SellerSnapshot = {
  legalName: string;
  directorName: string;
  innKpp: string;
  ogrn: string;
  bik: string;
  correspondentAccount: string;
  settlementAccount: string;
  bankName: string;
  legalAddress: string;
  phoneNumbers: string;
};

export type LegalContractPartySnapshot = {
  legalName: string;
  inn: string;
  kpp: string;
  ogrn: string;
  bik: string;
  settlementAccount: string;
  bankName: string;
  directorName: string;
};

export type FurnitureContractRenderData = {
  number: string;
  contractDate: Date;
  productionDays: number;
  totalAmount: string;
  prepayment: string;
  balance: string;
  customer: ContractPartySnapshot;
  seller: SellerSnapshot;
};

type RenderedFurnitureContract = {
  pdf: Buffer;
  templateVersion: string;
  variablesSnapshot: Record<string, string>;
};

export type ContractRenderOptions = {
  template?: Buffer;
  customValues?: TemplateValues;
};

const executeFile = promisify(execFile);
export type LegalFurnitureContractRenderData = Omit<
  FurnitureContractRenderData,
  'customer'
> & {
  customer: LegalContractPartySnapshot;
  prepaymentPercent: '50' | '100';
};

export type LegalServicesContractRenderData = {
  number: string;
  furnitureContractNumber: string;
  contractDate: Date;
  totalAmount: string;
  deliveryAmount: string;
  assemblyAmount: string;
  customer: LegalContractPartySnapshot;
  seller: SellerSnapshot;
};

export type InstallmentFurnitureContractRenderData =
  FurnitureContractRenderData & {
    baseNumber: string;
    installmentPeriod: number;
    installmentAmount: string;
    installmentMonthlyPayment: string;
    installmentSchedule: Array<{
      paymentNumber: number;
      dueDate: Date;
      amount: string;
    }>;
  };

export type MattressContractRenderData = FurnitureContractRenderData & {
  series: string;
  modelName?: string | null;
  widthMm: number;
  lengthMm: number;
  cover: string;
  quantity: number;
  unitPrice: string;
};

export type ServicesContractRenderData = {
  number: string;
  furnitureContractNumber: string;
  contractDate: Date;
  totalAmount: string;
  deliveryAmount: string;
  assemblyAmount: string;
  floor: number | null;
  customer: ContractPartySnapshot;
  seller: SellerSnapshot;
};

export type MandatoryContractRenderData = {
  number: string;
  contractDate: Date;
  totalAmount: string;
  customerDisplayName: string;
};

function formatDate(value: Date) {
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(value);
}

function formatMoney(value: string) {
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function formatShortDate(value: Date) {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(value);
}

function commonValues(data: {
  number: string;
  contractDate: Date;
  totalAmount: string;
  seller: SellerSnapshot;
}) {
  return {
    contract_number: data.number,
    contract_date: formatDate(data.contractDate),
    total_amount: formatMoney(data.totalAmount),
    seller_legal_name: data.seller.legalName,
    seller_director_name: data.seller.directorName,
    seller_inn_kpp: data.seller.innKpp,
    seller_ogrn: data.seller.ogrn,
    seller_bik: data.seller.bik,
    seller_correspondent_account: data.seller.correspondentAccount,
    seller_settlement_account: data.seller.settlementAccount,
    seller_bank_name: data.seller.bankName,
    seller_legal_address: data.seller.legalAddress,
    seller_phone_numbers: data.seller.phoneNumbers,
  };
}

function furnitureValues(data: {
  number: string;
  contractDate: Date;
  productionDays: number;
  totalAmount: string;
  seller: SellerSnapshot;
}) {
  return {
    ...commonValues(data),
    production_days: String(data.productionDays),
  };
}

function legalCustomerValues(customer: LegalContractPartySnapshot) {
  return {
    customer_legal_name: customer.legalName,
    customer_inn: customer.inn,
    customer_kpp: customer.kpp,
    customer_ogrn: customer.ogrn,
    customer_bik: customer.bik,
    customer_settlement_account: customer.settlementAccount,
    customer_bank_name: customer.bankName,
    customer_director_name: customer.directorName,
  };
}

function individualCustomerValues(customer: ContractPartySnapshot) {
  return {
    customer_display_name: customer.fullName,
    customer_full_name: customer.fullName,
    customer_passport_number: customer.passportNumber,
    customer_passport_issued_by: customer.passportIssuedBy,
    customer_phone_number: customer.phoneNumber,
    customer_email: customer.email,
    customer_address: customer.address,
  };
}

export async function convertDocxToPdf(docx: Buffer) {
  const temporaryRoot = await mkdtemp(join(tmpdir(), 'promebel-contract-'));
  const profile = join(temporaryRoot, `profile-${randomUUID()}`);
  const input = join(temporaryRoot, 'contract.docx');
  const output = join(temporaryRoot, 'contract.pdf');
  try {
    await writeFile(input, docx, { flag: 'wx', mode: 0o600 });
    await executeFile(
      process.env.LIBREOFFICE_BINARY ?? 'soffice',
      [
        '--headless',
        '--nologo',
        '--nodefault',
        '--nofirststartwizard',
        '--nolockcheck',
        `-env:UserInstallation=${pathToFileURL(profile).href}`,
        '--convert-to',
        'pdf:writer_pdf_Export',
        '--outdir',
        temporaryRoot,
        input,
      ],
      { timeout: 60_000, maxBuffer: 1024 * 1024 },
    );
    const pdf = await readFile(output);
    if (pdf.subarray(0, 5).toString() !== '%PDF-') {
      throw new Error('LibreOffice returned an invalid PDF document.');
    }
    return pdf;
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
}

export function renderFurnitureContract(
  data: FurnitureContractRenderData,
  options?: ContractRenderOptions,
): Promise<RenderedFurnitureContract> {
  return renderTemplate(
    'furniture-contract.docx',
    'furniture-docx-v1',
    {
      ...furnitureValues(data),
      prepayment: formatMoney(data.prepayment),
      balance: formatMoney(data.balance),
      ...individualCustomerValues(data.customer),
    },
    options,
  );
}

async function renderTemplate(
  filename: string,
  prefix: string,
  values: TemplateValues,
  options: ContractRenderOptions = {},
) {
  const template = options.template ?? (await readContractTemplate(filename));
  const templateHash = createHash('sha256').update(template).digest('hex');
  const { docx, variablesSnapshot } = fillTemplate(template, {
    ...values,
    ...options.customValues,
  });
  return {
    pdf: await convertDocxToPdf(docx),
    variablesSnapshot,
    templateVersion: `${prefix}-${templateHash.slice(0, 12)}`,
  };
}

export function renderLegalFurnitureContract(
  data: LegalFurnitureContractRenderData,
  options?: ContractRenderOptions,
) {
  return renderTemplate(
    'legal-furniture-contract.docx',
    'legal-furniture-docx-v1',
    {
      ...furnitureValues(data),
      ...legalCustomerValues(data.customer),
      customer_display_name: data.customer.legalName,
      prepayment: formatMoney(data.prepayment),
      prepayment_percent: data.prepaymentPercent,
      balance: formatMoney(data.balance),
    },
    options,
  );
}

export function renderLegalServicesContract(
  data: LegalServicesContractRenderData,
  options?: ContractRenderOptions,
) {
  return renderTemplate(
    'legal-services-contract.docx',
    'legal-services-docx-v1',
    {
      ...commonValues(data),
      ...legalCustomerValues(data.customer),
      customer_display_name: data.customer.legalName,
      furniture_contract_number: data.furnitureContractNumber,
      delivery_amount: formatMoney(data.deliveryAmount),
      assembly_amount: formatMoney(data.assemblyAmount),
    },
    options,
  );
}

export function renderInstallmentFurnitureContract(
  data: InstallmentFurnitureContractRenderData,
  options?: ContractRenderOptions,
) {
  return renderTemplate(
    'installment-furniture-contract.docx',
    'installment-furniture-docx-v1',
    {
      ...furnitureValues(data),
      ...individualCustomerValues(data.customer),
      base_contract_number: data.baseNumber,
      prepayment: formatMoney(data.prepayment),
      balance: formatMoney(data.balance),
      installment_period: data.installmentPeriod,
      installment_amount: formatMoney(data.installmentAmount),
      installment_monthly_payment: formatMoney(data.installmentMonthlyPayment),
      installment_schedule: data.installmentSchedule
        .map(
          (payment) =>
            `${payment.paymentNumber} платёж: не позднее ${formatShortDate(payment.dueDate)} — ${formatMoney(payment.amount)} рублей.`,
        )
        .join('\n'),
    },
    options,
  );
}

export function renderMattressContract(
  data: MattressContractRenderData,
  options?: ContractRenderOptions,
) {
  return renderTemplate(
    'mattress-contract.docx',
    'mattress-docx-v1',
    {
      ...commonValues(data),
      ...individualCustomerValues(data.customer),
      prepayment: formatMoney(data.prepayment),
      balance: formatMoney(data.balance),
      mattress_series: [data.series, data.modelName]
        .filter(Boolean)
        .join(' / '),
      mattress_size: `${data.widthMm} × ${data.lengthMm} мм`,
      mattress_cover: data.cover,
      mattress_quantity: data.quantity,
      mattress_unit_price: formatMoney(data.unitPrice),
    },
    options,
  );
}

export function renderServicesContract(
  data: ServicesContractRenderData,
  options?: ContractRenderOptions,
) {
  return renderTemplate(
    'services-contract.docx',
    'services-docx-v1',
    {
      ...commonValues(data),
      ...individualCustomerValues(data.customer),
      furniture_contract_number: data.furnitureContractNumber,
      delivery_amount: formatMoney(data.deliveryAmount),
      assembly_amount: formatMoney(data.assemblyAmount),
      floor: data.floor ?? '____',
    },
    options,
  );
}

export function renderMandatoryContract(
  data: MandatoryContractRenderData,
  options?: ContractRenderOptions,
) {
  return renderTemplate(
    'mandatory-contract.docx',
    'mandatory-contract-docx-v1',
    {
      contract_number: data.number,
      contract_date: formatDate(data.contractDate),
      total_amount: formatMoney(data.totalAmount),
      customer_display_name: data.customerDisplayName,
    },
    options,
  );
}

// This uses the same value builders as production generation. No real customer data.
export function exampleTemplateValues(
  id: string,
  seller: SellerSnapshot,
): TemplateValues {
  const customer = {
    fullName: 'Иванов Тестовый Покупатель',
    phoneNumber: '+70000000000',
    email: 'buyer@example.test',
    passportNumber: '00 00 000000',
    passportIssuedBy: 'Тестовое подразделение',
    address: 'Тестовый город, ул. Примерная, д. 1',
  };
  const base = {
    number: 'ТЕСТ-001',
    contractDate: new Date('2026-01-15T00:00:00Z'),
    totalAmount: '100000',
    productionDays: 25,
    seller,
  };
  if (id === 'mandatory')
    return {
      contract_number: base.number,
      contract_date: formatDate(base.contractDate),
      total_amount: formatMoney(base.totalAmount),
      customer_display_name: customer.fullName,
    };
  const legal = {
    legalName: 'ООО «Тестовый покупатель»',
    inn: '0000000000',
    kpp: '000000000',
    ogrn: '0000000000000',
    bik: '000000000',
    settlementAccount: '00000000000000000000',
    bankName: 'Тестовый банк',
    directorName: 'Тестовый Директор',
  };
  const party = id.startsWith('legal-')
    ? { ...legalCustomerValues(legal), customer_display_name: legal.legalName }
    : individualCustomerValues(customer);
  const common = { ...commonValues(base), ...party };
  if (id === 'services' || id === 'legal-services')
    return {
      ...common,
      furniture_contract_number: 'ТЕСТ-001',
      delivery_amount: '1 000,00',
      assembly_amount: '5 000,00',
      ...(id === 'services' ? { floor: 2 } : {}),
    };
  const amounts = { prepayment: '50 000,00', balance: '50 000,00' };
  if (id === 'mattress')
    return {
      ...common,
      ...amounts,
      mattress_series: 'Тестовая серия / Тестовая модель',
      mattress_size: '1600 × 2000 мм',
      mattress_cover: 'Тестовый чехол',
      mattress_quantity: 1,
      mattress_unit_price: '100 000,00',
    };
  const furniture = { ...common, production_days: '25', ...amounts };
  if (id === 'legal-furniture')
    return { ...furniture, prepayment_percent: '50' };
  if (id === 'installment-furniture')
    return {
      ...furniture,
      base_contract_number: 'ТЕСТ-001',
      installment_period: 2,
      installment_amount: '50 000,00',
      installment_monthly_payment: '25 000,00',
      installment_schedule:
        '1 платёж — 25 000,00 рублей.\n2 платёж — 25 000,00 рублей.',
    };
  return furniture;
}
