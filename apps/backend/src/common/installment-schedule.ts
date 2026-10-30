import { randomUUID } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client';

export function addCalendarMonths(anchor: Date, months: number) {
  const year = anchor.getUTCFullYear();
  const month = anchor.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(
    Date.UTC(year, month, Math.min(anchor.getUTCDate(), lastDay)),
  );
}

export function firstInstallmentDate(orderDate: Date) {
  return addCalendarMonths(orderDate, 1);
}

export function buildInstallmentSchedule(
  contractId: string,
  orderDate: Date,
  period: number,
  financedAmount: Prisma.Decimal,
  monthlyPayment: Prisma.Decimal,
) {
  return Array.from({ length: period }, (_, index) => ({
    id: randomUUID(),
    contractId,
    sequence: index + 1,
    dueDate: addCalendarMonths(orderDate, index + 1),
    amount:
      index === period - 1
        ? financedAmount.minus(monthlyPayment.times(period - 1))
        : monthlyPayment,
  }));
}
