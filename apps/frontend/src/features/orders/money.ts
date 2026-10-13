import { UI_LOCALE } from '../../config/locale';

export const MONEY_PATTERN = /^\d{1,10}(\.\d{1,2})?$/;

export const rubleFormatter = new Intl.NumberFormat(UI_LOCALE, {
  style: 'currency',
  currency: 'RUB',
});

export const moneyRules = (label: string) => [
  { required: true, message: `Введите ${label}.` },
  {
    validator: async (_: unknown, value: unknown) => {
      if (value != null && value !== '' && !MONEY_PATTERN.test(String(value))) {
        throw new Error(
          'Введите сумму от 0 до 9 999 999 999,99 ₽ с точностью до копеек.',
        );
      }
    },
  },
];

export function calculatePercentCost(
  productCost: string | null | undefined,
  percent: string,
) {
  if (!productCost || !MONEY_PATTERN.test(productCost)) return null;
  const scaled = (value: string) => {
    const [integer, fraction = ''] = value.split('.');
    return BigInt(integer) * 100n + BigInt(fraction.padEnd(2, '0'));
  };
  const kopecks = (scaled(productCost) * scaled(percent) + 5000n) / 10000n;
  return `${kopecks / 100n}.${String(kopecks % 100n).padStart(2, '0')}`;
}

export function moneyToKopecks(value: string | null | undefined) {
  if (!value || !MONEY_PATTERN.test(value)) return null;
  const [integer, fraction = ''] = value.split('.');
  return BigInt(integer) * 100n + BigInt(fraction.padEnd(2, '0'));
}

export function formatKopecks(kopecks: bigint) {
  const sign = kopecks < 0n ? '-' : '';
  const absolute = kopecks < 0n ? -kopecks : kopecks;
  return `${sign}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`;
}

export function calculateAdditionalPayment(
  productCost: string | null | undefined,
  prepayment: string | null | undefined,
) {
  const productKopecks = moneyToKopecks(productCost);
  const prepaymentKopecks = moneyToKopecks(prepayment);
  if (productKopecks == null || prepaymentKopecks == null) return null;
  return formatKopecks(productKopecks - prepaymentKopecks);
}

export function calculateMonthlyPayment(
  installmentSum: string | null,
  installmentPeriod: number | null | undefined,
) {
  const sumKopecks = moneyToKopecks(installmentSum);
  if (sumKopecks == null || installmentPeriod == null) return null;
  return formatKopecks(
    (sumKopecks + BigInt(Math.floor(installmentPeriod / 2))) /
      BigInt(installmentPeriod),
  );
}
