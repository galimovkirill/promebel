import { BadRequestException } from '@nestjs/common';
import type {
  CompanyStatisticsQueryDto,
  CompanyStatisticsScopeDto,
} from './company-statistics.dto';

const DAY_MS = 86400000;
const iso = (date: Date) => date.toISOString().slice(0, 10);
const date = (value: string) => new Date(`${value}T00:00:00Z`);

export function companyStatisticsScope(
  input: CompanyStatisticsQueryDto,
  now = new Date(),
  earliestDate?: string,
): CompanyStatisticsScopeDto {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  if (
    input.allTime &&
    (input.dateFrom ||
      input.dateTo ||
      (input.comparison && input.comparison !== 'none'))
  )
    throw new BadRequestException(
      'Для периода за всё время не задавайте даты и сравнение.',
    );
  if (Boolean(input.dateFrom) !== Boolean(input.dateTo))
    throw new BadRequestException('Укажите обе даты периода.');
  const dateFrom = input.allTime
    ? (earliestDate ?? today)
    : (input.dateFrom ?? `${today.slice(0, 7)}-01`);
  const dateTo = input.dateTo ?? today;
  const from = date(dateFrom);
  const to = date(dateTo);
  const days = (to.getTime() - from.getTime()) / DAY_MS + 1;
  if (!Number.isInteger(days) || days < 1 || (!input.allTime && days > 366))
    throw new BadRequestException('Период должен составлять от 1 до 366 дней.');
  const comparison = input.allTime ? 'none' : (input.comparison ?? 'previous');
  const priorYear = (value: string) => {
    const original = date(value);
    const year = original.getUTCFullYear() - 1;
    const month = original.getUTCMonth();
    const day = Math.min(
      original.getUTCDate(),
      new Date(Date.UTC(year, month + 1, 0)).getUTCDate(),
    );
    original.setUTCFullYear(year, month, day);
    return iso(original);
  };
  const comparisonPeriod =
    comparison === 'none'
      ? null
      : comparison === 'year'
        ? { dateFrom: priorYear(dateFrom), dateTo: priorYear(dateTo) }
        : {
            dateFrom: iso(new Date(from.getTime() - days * DAY_MS)),
            dateTo: iso(new Date(from.getTime() - DAY_MS)),
          };
  if (comparisonPeriod && comparisonPeriod.dateFrom < '0001-01-01')
    throw new BadRequestException(
      'Период сравнения выходит за допустимые даты.',
    );
  const showroomIds = [
    ...new Set((input.showroomIds ?? []).map((id) => id.toLowerCase())),
  ].sort();
  const creatorIds = [...new Set(input.creatorIds ?? [])].sort();
  if (creatorIds.some((id) => BigInt(id) > 9223372036854775807n))
    throw new BadRequestException('Недопустимый идентификатор создателя.');
  return {
    ...(input.allTime ? { allTime: true } : {}),
    period: { dateFrom, dateTo },
    comparison,
    comparisonPeriod,
    showroomIds,
    creatorIds,
  };
}
