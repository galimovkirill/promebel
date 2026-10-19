import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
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
  authority: string;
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
  liftingAmount: string;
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
  liftingAmount: string;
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

function templatePath(filename: string) {
  return resolve(
    process.env.DOCUMENT_TEMPLATE_DIR ?? resolve(process.cwd(), 'templates'),
    filename,
  );
}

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

function renderDocx(template: Buffer, values: Record<string, unknown>) {
  const document = new Docxtemplater(new PizZip(template), {
    delimiters: { start: '{{', end: '}}' },
    linebreaks: true,
    paragraphLoop: true,
    parser(tag) {
      const key = tag.trim();
      return {
        get(scope: Record<string, unknown>) {
          return scope[key];
        },
      };
    },
    nullGetter(part) {
      throw new Error(`Missing DOCX template value: ${part.value.trim()}`);
    },
  });
  document.render(values);
  return document.getZip().generate({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  }) as Buffer;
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
    seller_authority: data.seller.authority,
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

async function convertDocxToPdf(docx: Buffer) {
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

export async function renderFurnitureContract(
  data: FurnitureContractRenderData,
): Promise<RenderedFurnitureContract> {
  const path = templatePath('furniture-contract.docx');
  const template = await readFile(path);
  const templateHash = createHash('sha256').update(template).digest('hex');
  const templateVersion = `furniture-docx-v1-${templateHash.slice(0, 12)}`;
  const docx = renderDocx(template, {
    ...furnitureValues(data),
    prepayment: formatMoney(data.prepayment),
    balance: formatMoney(data.balance),
    ...individualCustomerValues(data.customer),
  });
  const pdf = await convertDocxToPdf(docx);
  return { pdf, templateVersion };
}

async function renderTemplate(
  filename: string,
  prefix: string,
  values: Record<string, unknown>,
) {
  const template = await readFile(templatePath(filename));
  const templateHash = createHash('sha256').update(template).digest('hex');
  const docx = renderDocx(template, values);
  return {
    pdf: await convertDocxToPdf(docx),
    templateVersion: `${prefix}-${templateHash.slice(0, 12)}`,
  };
}

export function renderLegalFurnitureContract(
  data: LegalFurnitureContractRenderData,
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
  );
}

export function renderLegalServicesContract(
  data: LegalServicesContractRenderData,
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
      lifting_amount: formatMoney(data.liftingAmount),
    },
  );
}

export function renderInstallmentFurnitureContract(
  data: InstallmentFurnitureContractRenderData,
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
  );
}

export function renderMattressContract(data: MattressContractRenderData) {
  return renderTemplate('mattress-contract.docx', 'mattress-docx-v1', {
    ...commonValues(data),
    ...individualCustomerValues(data.customer),
    prepayment: formatMoney(data.prepayment),
    balance: formatMoney(data.balance),
    mattress_series: data.series,
    mattress_size: `${data.widthMm} × ${data.lengthMm} мм`,
    mattress_cover: data.cover,
    mattress_quantity: data.quantity,
    mattress_unit_price: formatMoney(data.unitPrice),
  });
}

export function renderServicesContract(data: ServicesContractRenderData) {
  return renderTemplate('services-contract.docx', 'services-docx-v1', {
    ...commonValues(data),
    ...individualCustomerValues(data.customer),
    furniture_contract_number: data.furnitureContractNumber,
    delivery_amount: formatMoney(data.deliveryAmount),
    assembly_amount: formatMoney(data.assemblyAmount),
    lifting_amount: formatMoney(data.liftingAmount),
    floor: data.floor ?? '____',
  });
}

export function renderMandatoryContract(data: MandatoryContractRenderData) {
  return renderTemplate(
    'mandatory-contract.docx',
    'mandatory-contract-docx-v1',
    {
      contract_number: data.number,
      contract_date: formatDate(data.contractDate),
      total_amount: formatMoney(data.totalAmount),
      customer_display_name: data.customerDisplayName,
    },
  );
}
