import { ContractTemplatesService } from './contract-templates.service';
import {
  BUILTIN_LABELS,
  FACTORY_VARIABLE_FIELDS,
  FACTORY_VARIABLE_LABELS,
  compileTemplate,
} from './contract-template-values';
import type {
  DocumentCheckDto,
  DocumentCheckWarningDto,
} from './document-check.dto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { runSerializableTransaction } from '../../common/prisma-transaction';
import { contractBaseFromNumber } from '../../common/contract-number';
import {
  DocumentStorageService,
  InvalidDocumentStorageReferenceError,
} from './document-storage.service';
import {
  type ContractPartySnapshot,
  type FurnitureContractRenderData,
  type LegalContractPartySnapshot,
  renderInstallmentFurnitureContract,
  renderMandatoryContract,
  renderMattressContract,
  renderServicesContract,
  renderLegalFurnitureContract,
  renderLegalServicesContract,
  renderFurnitureContract,
  type SellerSnapshot,
} from './furniture-contract.renderer';

const DEFAULT_SELLER: SellerSnapshot = {
  legalName: 'ООО «НАИМЕНОВАНИЕ ПРОДАВЦА»',
  directorName: 'ФИО РУКОВОДИТЕЛЯ',
  innKpp: 'ИНН ________ / КПП ________',
  ogrn: '________',
  bik: '________',
  correspondentAccount: '________',
  settlementAccount: '________',
  bankName: 'НАИМЕНОВАНИЕ БАНКА',
  legalAddress: 'ЮРИДИЧЕСКИЙ АДРЕС ПРОДАВЦА',
  phoneNumbers: 'ТЕЛЕФОНЫ ПРОДАВЦА',
};
const STALE_ORDER =
  'Данные заказа изменились. Обновите список и проверьте договор заново.';

const CONTRACT_QUERY = {
  order: {
    include: {
      contracts: { select: { kind: true, number: true } },
    },
  },
  installmentPlan: true,
  mattressDetails: true,
  serviceLines: true,
} satisfies Prisma.ContractInclude;

type StoredContract = Prisma.ContractGetPayload<{
  include: typeof CONTRACT_QUERY;
}>;

function objectValue(
  value: Prisma.JsonValue | Prisma.InputJsonValue,
): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as unknown as Record<string, unknown>)
    : {};
}

function stringValue(value: unknown, fallback: string) {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function persistedCustomerSnapshot(contract: StoredContract) {
  return {
    ...objectValue(contract.customerSnapshot),
    address: contract.order.address?.trim() || null,
  } as Prisma.InputJsonValue;
}

function documentTemplateId(
  contract: StoredContract,
  kind: 'main' | 'mandatory',
) {
  const legal = objectValue(contract.customerSnapshot).type === 'legalEntity';
  return kind === 'mandatory'
    ? 'mandatory'
    : contract.kind === 'services'
      ? legal
        ? 'legal-services'
        : 'services'
      : contract.kind === 'mattress'
        ? 'mattress'
        : contract.paymentScheme === 'installment'
          ? 'installment-furniture'
          : legal
            ? 'legal-furniture'
            : 'furniture';
}

function customerForRendering(
  snapshot: Prisma.InputJsonValue,
): ContractPartySnapshot {
  const stored = objectValue(snapshot);
  const fullName = [stored.lastName, stored.firstName, stored.middleName]
    .filter((value): value is string => typeof value === 'string' && !!value)
    .join(' ');
  return {
    fullName: fullName || 'ФИО ПОКУПАТЕЛЯ',
    phoneNumber: stringValue(stored.phoneNumber, 'ТЕЛЕФОН ПОКУПАТЕЛЯ'),
    email: stringValue(stored.email, 'ЭЛЕКТРОННАЯ ПОЧТА ПОКУПАТЕЛЯ'),
    passportNumber: stringValue(stored.passportNumber, 'ПАСПОРТНЫЕ ДАННЫЕ'),
    passportIssuedBy: stringValue(stored.passportIssuedBy, 'КЕМ ВЫДАН ПАСПОРТ'),
    address: stringValue(stored.address, 'АДРЕС ПОКУПАТЕЛЯ'),
  };
}

function legalCustomerForRendering(
  snapshot: Prisma.InputJsonValue,
): LegalContractPartySnapshot {
  const stored = objectValue(snapshot);
  return {
    legalName: stringValue(stored.legalName, 'НАИМЕНОВАНИЕ ПОКУПАТЕЛЯ'),
    inn: stringValue(stored.inn, 'ИНН ПОКУПАТЕЛЯ'),
    kpp: stringValue(stored.kpp, 'КПП ПОКУПАТЕЛЯ'),
    ogrn: stringValue(stored.ogrn, 'ОГРН ПОКУПАТЕЛЯ'),
    bik: stringValue(stored.bik, 'БИК ПОКУПАТЕЛЯ'),
    settlementAccount: stringValue(
      stored.settlementAccount,
      'РАСЧЁТНЫЙ СЧЁТ ПОКУПАТЕЛЯ',
    ),
    bankName: stringValue(stored.bankName, 'БАНК ПОКУПАТЕЛЯ'),
    directorName: stringValue(stored.directorName, 'ГЕНЕРАЛЬНЫЙ ДИРЕКТОР'),
  };
}

function sellerSnapshot(contract: StoredContract): SellerSnapshot {
  const stored = objectValue(contract.sellerSnapshot);
  return Object.fromEntries(
    Object.entries(DEFAULT_SELLER).map(([key, fallback]) => [
      key,
      stringValue(stored[key], fallback),
    ]),
  ) as SellerSnapshot;
}

function addUtcMonths(value: Date, months: number) {
  const year = value.getUTCFullYear();
  const month = value.getUTCMonth() + months;
  const day = value.getUTCDate();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, lastDay)));
}

function installmentSchedule(
  contractDate: Date,
  period: number,
  financedAmount: Prisma.Decimal,
  monthlyPayment: Prisma.Decimal,
) {
  return Array.from({ length: period }, (_, index) => ({
    paymentNumber: index + 1,
    dueDate: addUtcMonths(contractDate, index + 1),
    amount:
      index === period - 1
        ? financedAmount.minus(monthlyPayment.times(period - 1)).toFixed(2)
        : monthlyPayment.toFixed(2),
  }));
}

@Injectable()
export class DocumentsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ContractTemplatesService)
    private readonly templates: ContractTemplatesService,
    @Inject(DocumentStorageService)
    private readonly storage: DocumentStorageService,
  ) {}

  private async getSupportedContract(contractId: string) {
    const contract = await this.prisma.contract.findUnique({
      where: { id: contractId },
      include: CONTRACT_QUERY,
    });
    if (!contract) throw new NotFoundException('Contract not found.');
    return contract;
  }

  async generate(
    contractId: string,
    generatedById: string,
    expectedOrderVersion?: number,
  ) {
    return this.generateDocument(
      contractId,
      generatedById,
      'main',
      expectedOrderVersion,
    );
  }

  async generateMandatory(
    contractId: string,
    generatedById: string,
    expectedOrderVersion?: number,
  ) {
    return this.generateDocument(
      contractId,
      generatedById,
      'mandatory',
      expectedOrderVersion,
    );
  }

  async check(
    contractId: string,
    kind: 'main' | 'mandatory' = 'main',
  ): Promise<DocumentCheckDto> {
    const contract = await this.getSupportedContract(contractId);
    const { settings, options } = await this.templates.forRendering(
      documentTemplateId(contract, kind),
    );
    const customer = objectValue(persistedCustomerSnapshot(contract));
    const legal = customer.type === 'legalEntity';
    const name = legal
      ? legalCustomerForRendering(customer as Prisma.InputJsonValue).legalName
      : customerForRendering(customer as Prisma.InputJsonValue).fullName;
    const fields: Record<
      string,
      { value: unknown; source: DocumentCheckWarningDto['source'] }
    > = {
      customer_full_name: {
        value: [customer.lastName, customer.firstName, customer.middleName]
          .filter(Boolean)
          .join(' '),
        source: 'customer',
      },
      customer_display_name: {
        value: legal
          ? customer.legalName
          : [customer.lastName, customer.firstName, customer.middleName]
              .filter(Boolean)
              .join(' '),
        source: 'customer',
      },
      customer_address: { value: contract.order.address, source: 'order' },
      floor: { value: contract.order.floor, source: 'order' },
      seller_legal_name: {
        value:
          settings.sellerLegalName === DEFAULT_SELLER.legalName
            ? null
            : settings.sellerLegalName,
        source: 'shared',
      },
      seller_director_name: {
        value:
          settings.sellerDirectorName === DEFAULT_SELLER.directorName
            ? null
            : settings.sellerDirectorName,
        source: 'shared',
      },
    };
    const customerFields: Record<string, string> = {
      customer_phone_number: 'phoneNumber',
      customer_email: 'email',
      customer_passport_number: 'passportNumber',
      customer_passport_issued_by: 'passportIssuedBy',
      customer_legal_name: 'legalName',
      customer_inn: 'inn',
      customer_kpp: 'kpp',
      customer_ogrn: 'ogrn',
      customer_bik: 'bik',
      customer_settlement_account: 'settlementAccount',
      customer_bank_name: 'bankName',
      customer_director_name: 'directorName',
    };
    for (const [key, field] of Object.entries(customerFields))
      fields[key] = { value: customer[field], source: 'customer' };
    const seller = sellerSnapshot(contract);
    const sellerFields: Record<string, keyof SellerSnapshot> = {
      seller_inn_kpp: 'innKpp',
      seller_ogrn: 'ogrn',
      seller_bik: 'bik',
      seller_correspondent_account: 'correspondentAccount',
      seller_settlement_account: 'settlementAccount',
      seller_bank_name: 'bankName',
      seller_legal_address: 'legalAddress',
      seller_phone_numbers: 'phoneNumbers',
    };
    for (const [key, field] of Object.entries(sellerFields))
      fields[key] = {
        value: seller[field] === DEFAULT_SELLER[field] ? null : seller[field],
        source: 'template',
      };
    const warnings: DocumentCheckWarningDto[] = [];
    for (const key of compileTemplate(options.template).tags) {
      if (
        key.startsWith('custom_') ||
        Object.hasOwn(FACTORY_VARIABLE_FIELDS, key)
      )
        fields[key] ??= { value: options.customValues[key], source: 'shared' };
      const field = fields[key];
      if (
        field &&
        (field.value == null ||
          (typeof field.value === 'string' && !field.value.trim()))
      )
        warnings.push({
          key,
          label: BUILTIN_LABELS[key] ?? FACTORY_VARIABLE_LABELS[key] ?? key,
          source: field.source,
        });
    }
    return {
      orderVersion: contract.order.version,
      contractNumber: contract.number,
      customerName: name,
      totalAmount: contract.totalAmount.toFixed(2),
      prepayment: contract.requiredPrepayment.toFixed(2),
      warnings,
    };
  }

  private async generateDocument(
    contractId: string,
    generatedById: string,
    documentKind: 'main' | 'mandatory',
    expectedOrderVersion?: number,
  ) {
    const contract = await this.getSupportedContract(contractId);
    if (
      expectedOrderVersion !== undefined &&
      contract.order.version !== expectedOrderVersion
    )
      throw new ConflictException(STALE_ORDER);
    const legalCustomer =
      objectValue(contract.customerSnapshot).type === 'legalEntity';
    const templateId =
      documentKind === 'mandatory'
        ? 'mandatory'
        : contract.kind === 'services'
          ? legalCustomer
            ? 'legal-services'
            : 'services'
          : contract.kind === 'mattress'
            ? 'mattress'
            : contract.paymentScheme === 'installment'
              ? 'installment-furniture'
              : legalCustomer
                ? 'legal-furniture'
                : 'furniture';
    const { settings, options } = await this.templates.forRendering(templateId);
    const storedCustomer = persistedCustomerSnapshot(contract);
    const seller = {
      ...sellerSnapshot(contract),
      legalName: settings.sellerLegalName,
      directorName: settings.sellerDirectorName,
    };
    const legal = objectValue(storedCustomer).type === 'legalEntity';
    let rendered: Awaited<ReturnType<typeof renderFurnitureContract>>;
    if (documentKind === 'mandatory') {
      const customerDisplayName = legal
        ? legalCustomerForRendering(storedCustomer).legalName
        : customerForRendering(storedCustomer).fullName;
      rendered = await renderMandatoryContract(
        {
          number: contract.number,
          contractDate: contract.contractDate,
          totalAmount: contract.totalAmount.toFixed(2),
          customerDisplayName,
        },
        options,
      );
    } else if (contract.kind === 'services') {
      const amounts = new Map(
        contract.serviceLines.map((line) => [
          line.kind,
          line.lineTotal.toFixed(2),
        ]),
      );
      const serviceData = {
        number: contract.number,
        furnitureContractNumber:
          contract.order.contracts.find(
            (related) => related.kind === 'furniture',
          )?.number ?? contractBaseFromNumber(contract),
        contractDate: contract.contractDate,
        totalAmount: contract.totalAmount.toFixed(2),
        deliveryAmount: amounts.get('delivery') ?? '0.00',
        assemblyAmount: amounts.get('assembly') ?? '0.00',
        seller,
      };
      rendered = legal
        ? await renderLegalServicesContract(
            {
              ...serviceData,
              customer: legalCustomerForRendering(storedCustomer),
            },
            options,
          )
        : await renderServicesContract(
            {
              ...serviceData,
              floor: contract.order.floor,
              customer: customerForRendering(storedCustomer),
            },
            options,
          );
    } else if (contract.kind === 'mattress') {
      if (!contract.mattressDetails) {
        throw new BadRequestException(
          'Не заполнены данные договора на матрас.',
        );
      }
      rendered = await renderMattressContract(
        {
          number: contract.number,
          contractDate: contract.contractDate,
          productionDays: contract.order.productionDays,
          totalAmount: contract.totalAmount.toFixed(2),
          prepayment: contract.requiredPrepayment.toFixed(2),
          balance: contract.totalAmount
            .minus(contract.requiredPrepayment)
            .toFixed(2),
          series: contract.mattressDetails.series,
          modelName: contract.mattressDetails.modelName,
          widthMm: contract.mattressDetails.widthMm,
          lengthMm: contract.mattressDetails.lengthMm,
          cover: contract.mattressDetails.cover,
          quantity: contract.mattressDetails.quantity,
          unitPrice: contract.mattressDetails.unitPrice.toFixed(2),
          customer: customerForRendering(storedCustomer),
          seller,
        },
        options,
      );
    } else {
      const base = {
        number: contract.number,
        contractDate: contract.contractDate,
        productionDays: contract.order.productionDays,
        totalAmount: contract.totalAmount.toFixed(2),
        prepayment: contract.requiredPrepayment.toFixed(2),
        balance: contract.totalAmount
          .minus(contract.requiredPrepayment)
          .toFixed(2),
        seller,
      };
      if (contract.paymentScheme === 'installment') {
        if (!contract.installmentPlan) {
          throw new BadRequestException('Не заполнен график рассрочки.');
        }
        rendered = await renderInstallmentFurnitureContract(
          {
            ...base,
            baseNumber: contractBaseFromNumber(contract),
            customer: customerForRendering(storedCustomer),
            installmentPeriod: contract.installmentPlan.period,
            installmentAmount:
              contract.installmentPlan.financedAmount.toFixed(2),
            installmentMonthlyPayment:
              contract.installmentPlan.monthlyPayment.toFixed(2),
            installmentSchedule: installmentSchedule(
              contract.contractDate,
              contract.installmentPlan.period,
              contract.installmentPlan.financedAmount,
              contract.installmentPlan.monthlyPayment,
            ),
          },
          options,
        );
      } else {
        rendered = legal
          ? await renderLegalFurnitureContract(
              {
                ...base,
                customer: legalCustomerForRendering(storedCustomer),
                prepaymentPercent: contract.requiredPrepayment.equals(
                  contract.totalAmount,
                )
                  ? '100'
                  : '50',
              },
              options,
            )
          : await renderFurnitureContract(
              {
                ...base,
                customer: customerForRendering(storedCustomer),
              } satisfies FurnitureContractRenderData,
              options,
            );
      }
    }
    const { pdf, templateVersion, variablesSnapshot } = rendered;
    const contentHash = createHash('sha256').update(pdf).digest('hex');
    const storageReference = await this.storage.write(contract.id, pdf);

    try {
      await runSerializableTransaction(this.prisma, async (transaction) => {
        if (expectedOrderVersion !== undefined) {
          const rows = await transaction.$queryRaw<
            { version: number }[]
          >`SELECT version FROM orders WHERE id = ${contract.orderId}::uuid FOR UPDATE`;
          if (rows[0]?.version !== expectedOrderVersion)
            throw new ConflictException(STALE_ORDER);
        }
        const latest = await transaction.contractDocument.findFirst({
          where: { contractId, kind: documentKind },
          orderBy: { revision: 'desc' },
          select: { revision: true },
        });
        const updated = await transaction.contract.updateMany({
          where: { id: contractId, version: contract.version },
          data: {
            ...(documentKind === 'main'
              ? { issuedAt: contract.issuedAt ?? new Date() }
              : {
                  mandatoryIssuedAt: contract.mandatoryIssuedAt ?? new Date(),
                }),
            customerSnapshot: storedCustomer,
            sellerSnapshot: seller as unknown as Prisma.InputJsonValue,
            version: { increment: 1 },
          },
        });
        if (updated.count !== 1) {
          throw new ConflictException(
            'The contract changed while its document was generated. Try again.',
          );
        }
        await transaction.contractDocument.create({
          data: {
            id: randomUUID(),
            contractId,
            kind: documentKind,
            revision: (latest?.revision ?? 0) + 1,
            templateVersion,
            variablesSnapshot,
            storageReference,
            contentHash,
            generatedById: BigInt(generatedById),
          },
        });
      });
    } catch (error) {
      await this.storage.delete(storageReference).catch(() => undefined);
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2002' || error.code === 'P2034')
      ) {
        throw new ConflictException(
          'The contract document was generated concurrently. Try again.',
        );
      }
      throw error;
    }
  }

  async downloadLatest(contractId: string) {
    return this.downloadDocument(contractId, 'main');
  }

  async downloadMandatory(contractId: string) {
    return this.downloadDocument(contractId, 'mandatory');
  }

  private async downloadDocument(
    contractId: string,
    documentKind: 'main' | 'mandatory',
  ) {
    const contract = await this.getSupportedContract(contractId);
    const document = await this.prisma.contractDocument.findFirst({
      where: { contractId, kind: documentKind },
      orderBy: { revision: 'desc' },
    });
    if (!document) throw new NotFoundException('Contract document not found.');
    let pdf: Buffer;
    try {
      const stored = await this.storage.read(document.storageReference);
      if (!stored) {
        throw new NotFoundException('Contract document file not found.');
      }
      pdf = stored;
    } catch (error) {
      if (error instanceof InvalidDocumentStorageReferenceError) {
        throw new ConflictException('Invalid document storage reference.');
      }
      if (error instanceof NotFoundException) throw error;
      throw error;
    }
    const contentHash = createHash('sha256').update(pdf).digest('hex');
    if (contentHash !== document.contentHash) {
      throw new ConflictException('Contract document integrity check failed.');
    }
    return {
      pdf,
      filename: `${documentKind === 'mandatory' ? 'Обязательно_к_договору' : 'Договор'}_${contract.number.replace(/[^\p{L}\p{N}._-]+/gu, '_')}.pdf`,
    };
  }
}
