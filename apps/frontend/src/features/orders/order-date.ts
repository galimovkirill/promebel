import dayjs from 'dayjs';
import { UI_LOCALE } from '../../config/locale';

export function currentOrderDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat(UI_LOCALE, {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) =>
    parts.find((value) => value.type === type)!.value;
  return dayjs(`${part('year')}-${part('month')}-${part('day')}`);
}

export function formatOrderDate(value: string) {
  return new Intl.DateTimeFormat(UI_LOCALE, {
    timeZone: 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(`${value}T00:00:00.000Z`));
}
