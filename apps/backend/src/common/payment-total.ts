import { Prisma } from '../generated/prisma/client';

export type PaymentAmount = {
  amount: Prisma.Decimal;
  direction: 'receipt' | 'refund';
};

export function paymentTotal(payments: PaymentAmount[]) {
  return payments.reduce(
    (total, payment) =>
      payment.direction === 'receipt'
        ? total.plus(payment.amount)
        : total.minus(payment.amount),
    new Prisma.Decimal(0),
  );
}
