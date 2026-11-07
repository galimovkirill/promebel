import { Prisma } from '../../generated/prisma/client';
import { paymentTotal } from '../../common/payment-total';
import {
  CUSTOMER_SELECT,
  publicCustomer,
} from '../customers/customers.service';
import { USER_NAME_SELECT, userDisplayName } from '../../common/user-name';
import { contractBaseNumber } from '../../common/contract-number';

const CONTRACT_INCLUDE = {
  mattressDetails: true,
  serviceLines: { orderBy: { kind: 'asc' } },
  installmentPlan: {
    include: {
      scheduleItems: {
        orderBy: { sequence: 'asc' as const },
        include: {
          allocations: {
            include: {
              payment: {
                select: {
                  direction: true,
                  receivedAt: true,
                  reversal: { select: { id: true } },
                },
              },
            },
          },
        },
      },
    },
  },
  payments: { select: { amount: true, direction: true } },
  documents: {
    orderBy: [{ kind: 'asc' as const }, { revision: 'desc' as const }],
    distinct: ['kind' as const],
    select: {
      id: true,
      kind: true,
      revision: true,
      templateVersion: true,
      generatedAt: true,
    },
  },
} satisfies Prisma.ContractInclude;

export const ORDER_INCLUDE = {
  customer: { select: CUSTOMER_SELECT },
  showroom: {
    select: { id: true, code: true, name: true, address: true, isActive: true },
  },
  createdBy: { select: { id: true, ...USER_NAME_SELECT, role: true } },
  contracts: {
    include: CONTRACT_INCLUDE,
    orderBy: [{ kind: 'asc' }, { sequence: 'asc' }],
  },
} satisfies Prisma.OrderInclude;

type StoredOrder = Prisma.OrderGetPayload<{ include: typeof ORDER_INCLUDE }>;

function publicContract(contract: StoredOrder['contracts'][number]) {
  const paidAmount = paymentTotal(contract.payments);
  const latestDocument = contract.documents.find(
    (document) => document.kind === 'main',
  );
  const latestMandatoryDocument = contract.documents.find(
    (document) => document.kind === 'mandatory',
  );
  const publicLatestDocument = (
    document: (typeof contract.documents)[number] | undefined,
  ) =>
    document
      ? {
          id: document.id,
          revision: document.revision,
          templateVersion: document.templateVersion,
          generatedAt: document.generatedAt.toISOString(),
        }
      : null;
  return {
    id: contract.id,
    kind: contract.kind,
    sequence: contract.sequence,
    number: contract.number,
    contractDate: contract.contractDate.toISOString().slice(0, 10),
    totalAmount: contract.totalAmount.toFixed(2),
    requiredPrepayment: contract.requiredPrepayment.toFixed(2),
    paymentScheme: contract.paymentScheme,
    issuedAt: contract.issuedAt?.toISOString() ?? null,
    mandatoryIssuedAt: contract.mandatoryIssuedAt?.toISOString() ?? null,
    latestDocument: publicLatestDocument(latestDocument),
    latestMandatoryDocument: publicLatestDocument(latestMandatoryDocument),
    paidAmount: paidAmount.toFixed(2),
    balance: contract.totalAmount.minus(paidAmount).toFixed(2),
    mattressDetails: contract.mattressDetails
      ? {
          series: contract.mattressDetails.series,
          widthMm: contract.mattressDetails.widthMm,
          lengthMm: contract.mattressDetails.lengthMm,
          cover: contract.mattressDetails.cover,
          quantity: contract.mattressDetails.quantity,
          unitPrice: contract.mattressDetails.unitPrice.toFixed(2),
        }
      : null,
    serviceLines: contract.serviceLines.map((line) => ({
      id: line.id,
      kind: line.kind,
      description: line.description,
      quantity: line.quantity,
      unitPrice: line.unitPrice.toFixed(2),
      lineTotal: line.lineTotal.toFixed(2),
    })),
    installmentPlan: contract.installmentPlan
      ? (() => {
          const today = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Europe/Moscow',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).format(new Date());
          return {
            period: contract.installmentPlan.period,
            financedAmount: contract.installmentPlan.financedAmount.toFixed(2),
            monthlyPayment: contract.installmentPlan.monthlyPayment.toFixed(2),
            isLocked: contract.installmentPlan.scheduleItems.some((item) =>
              item.allocations.some(
                ({ payment }) => payment.direction === 'receipt',
              ),
            ),
            firstPaymentDate:
              contract.installmentPlan.firstPaymentDate
                ?.toISOString()
                .slice(0, 10) ?? null,
            schedule: contract.installmentPlan.scheduleItems.map((item) => {
              const paidAmount = item.allocations.reduce(
                (total, allocation) =>
                  allocation.payment.direction === 'refund'
                    ? total.minus(allocation.amount)
                    : total.plus(allocation.amount),
                new Prisma.Decimal(0),
              );
              const balance = Prisma.Decimal.max(
                item.amount.minus(paidAmount),
                0,
              );
              const dueDate = item.dueDate.toISOString().slice(0, 10);
              const receiptDates = item.allocations
                .filter(
                  ({ payment }) =>
                    payment.direction === 'receipt' && !payment.reversal,
                )
                .map(({ payment }) => payment.receivedAt)
                .sort((left, right) => right.getTime() - left.getTime());
              const status = balance.isZero()
                ? 'paid'
                : dueDate < today
                  ? 'overdue'
                  : dueDate === today
                    ? 'due_today'
                    : paidAmount.greaterThan(0)
                      ? 'partial'
                      : 'upcoming';
              return {
                id: item.id,
                sequence: item.sequence,
                dueDate,
                amount: item.amount.toFixed(2),
                paidAmount: paidAmount.toFixed(2),
                balance: balance.toFixed(2),
                lastPaymentAt: receiptDates[0]?.toISOString() ?? null,
                status,
              };
            }),
          };
        })()
      : null,
  };
}

export function publicOrder(order: StoredOrder) {
  const contracts = order.contracts.map(publicContract);
  const furniture = order.contracts.find(
    (contract) => contract.kind === 'furniture',
  );
  const services = order.contracts.find(
    (contract) => contract.kind === 'services',
  );
  const serviceAmount = (kind: 'delivery' | 'assembly' | 'lifting') =>
    services?.serviceLines.find((line) => line.kind === kind)?.lineTotal ??
    new Prisma.Decimal(0);
  const deliveryCost = serviceAmount('delivery');
  const assemblyCost = serviceAmount('assembly');
  const liftingCost = serviceAmount('lifting');
  const totalCost = order.contracts.reduce(
    (total, contract) => total.plus(contract.totalAmount),
    new Prisma.Decimal(0),
  );
  const paidAmount = order.contracts.reduce(
    (total, contract) => total.plus(paymentTotal(contract.payments)),
    new Prisma.Decimal(0),
  );
  const number = contractBaseNumber(order.contracts);
  return {
    id: order.id,
    number,
    customer: publicCustomer(order.customer),
    showroom: order.showroom,
    createdBy: {
      id: order.createdBy.id.toString(),
      name: userDisplayName(order.createdBy),
      role: order.createdBy.role,
    },
    address: order.address,
    floor: order.floor,
    elevator: order.elevator,
    version: order.version,
    hasFurniture: order.contracts.some(
      (contract) => contract.kind === 'furniture',
    ),
    // Stable API aliases are derived from the contract aggregate.
    contractNumber: furniture?.number ?? number,
    productCost: furniture?.totalAmount.toFixed(2) ?? '0.00',
    prepayment: furniture?.requiredPrepayment.toFixed(2) ?? '0.00',
    deliveryCost: deliveryCost.toFixed(2),
    assemblyCost: assemblyCost.toFixed(2),
    liftingCost: liftingCost.toFixed(2),
    orderDate: order.orderDate.toISOString().slice(0, 10),
    deliveryDateFrom: order.deliveryDateFrom.toISOString().slice(0, 10),
    deliveryDateTo: order.deliveryDateTo.toISOString().slice(0, 10),
    productionDays: order.productionDays,
    servicesCost: deliveryCost.plus(assemblyCost).toFixed(2),
    hasInstallment: furniture?.paymentScheme === 'installment',
    installmentPeriod: furniture?.installmentPlan?.period ?? null,
    installmentSum:
      furniture?.installmentPlan?.financedAmount.toFixed(2) ?? null,
    installmentMonthlyPayment:
      furniture?.installmentPlan?.monthlyPayment.toFixed(2) ?? null,
    installmentFirstPaymentDate:
      furniture?.installmentPlan?.firstPaymentDate
        ?.toISOString()
        .slice(0, 10) ?? null,
    totalCost: totalCost.toFixed(2),
    paidAmount: paidAmount.toFixed(2),
    balance: totalCost.minus(paidAmount).toFixed(2),
    contracts,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}
