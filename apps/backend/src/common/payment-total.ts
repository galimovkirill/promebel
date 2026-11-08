import { Prisma } from '../generated/prisma/client';

export type PaymentAmount = { amount: Prisma.Decimal };

export function paymentTotal(payments: PaymentAmount[]) {
  return payments.reduce(
    (total, payment) => total.plus(payment.amount),
    new Prisma.Decimal(0),
  );
}
