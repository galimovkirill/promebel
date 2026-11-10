import { Button, DatePicker, Form, Input, Select, Space } from 'antd';
import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';
import { useState } from 'react';
import type { CompanyAnalyticsContext } from '../../api/types';
import { currentOrderDate } from '../orders/order-date';

export type AnalyticsFilters = {
  allTime?: boolean;
  dateFrom: string;
  dateTo: string;
  comparison: 'previous' | 'year' | 'none';
  showroomIds: string[];
  creatorIds: string[];
};

export function defaultAnalyticsFilters(): AnalyticsFilters {
  const today = currentOrderDate();
  return {
    dateFrom: today.startOf('month').format('YYYY-MM-DD'),
    dateTo: today.format('YYYY-MM-DD'),
    comparison: 'previous',
    showroomIds: [],
    creatorIds: [],
  };
}

function validDate(value: string) {
  return (
    /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value) &&
    dayjs(value).isValid() &&
    dayjs(value).format('YYYY-MM-DD') === value
  );
}

function validateAnalyticsFilters(filters: AnalyticsFilters) {
  const days =
    (Date.parse(`${filters.dateTo}T00:00:00Z`) -
      Date.parse(`${filters.dateFrom}T00:00:00Z`)) /
      86400000 +
    1;
  if (
    !validDate(filters.dateFrom) ||
    !validDate(filters.dateTo) ||
    !Number.isInteger(days) ||
    days < 1 ||
    (!filters.allTime && days > 366)
  )
    return 'Выберите период от 1 до 366 дней. Начало не должно быть позже окончания.';
  if (!['previous', 'year', 'none'].includes(filters.comparison))
    return 'Выберите способ сравнения.';
  if (
    filters.showroomIds.length > 50 ||
    filters.creatorIds.length > 50 ||
    filters.showroomIds.some(
      (id) =>
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          id,
        ),
    ) ||
    filters.creatorIds.some(
      (id) => !/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n,
    )
  )
    return 'Проверьте выбранные салоны и создателей заказов.';
  return null;
}

export function readAnalyticsFilters(
  params: URLSearchParams,
): AnalyticsFilters {
  const defaults = defaultAnalyticsFilters();
  if (
    params.has('allTime') &&
    !['true', 'false'].includes(params.get('allTime')!)
  )
    throw new Error('Проверьте выбранный период.');
  const allTime = params.get('allTime') === 'true';
  if (
    allTime &&
    (params.has('dateFrom') ||
      params.has('dateTo') ||
      (params.has('comparison') && params.get('comparison') !== 'none'))
  )
    throw new Error('Для периода за всё время не задавайте даты и сравнение.');
  if (Boolean(params.get('dateFrom')) !== Boolean(params.get('dateTo')))
    throw new Error('Укажите обе даты периода или сбросьте фильтры.');
  const filters: AnalyticsFilters = {
    ...(allTime ? { allTime: true } : {}),
    dateFrom: params.get('dateFrom') ?? defaults.dateFrom,
    dateTo: params.get('dateTo') ?? defaults.dateTo,
    comparison: (params.get('comparison') ??
      (allTime ? 'none' : 'previous')) as AnalyticsFilters['comparison'],
    showroomIds: [
      ...new Set(params.getAll('showroomIds').map((id) => id.toLowerCase())),
    ].sort(),
    creatorIds: [...new Set(params.getAll('creatorIds'))].sort(),
  };
  const error = validateAnalyticsFilters(filters);
  if (error) throw new Error(error);
  return filters;
}

export function analyticsSearchParams(filters: AnalyticsFilters) {
  const params = new URLSearchParams(
    filters.allTime
      ? { allTime: 'true', comparison: 'none' }
      : {
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
          comparison: filters.comparison,
        },
  );
  for (const id of [...new Set(filters.showroomIds)].sort())
    params.append('showroomIds', id);
  for (const id of [...new Set(filters.creatorIds)].sort())
    params.append('creatorIds', id);
  return params;
}

type FormValues = {
  period: [Dayjs, Dayjs] | null;
  comparison: AnalyticsFilters['comparison'];
  showroomIds: string[];
  creatorIds: string[];
};

type DatePreset = 'month' | 'previous' | 'quarter' | 'year' | 'all';

export function shortCreatorName(name: string) {
  const [lastName, ...otherNames] = name.trim().split(/\s+/);
  const initials = otherNames
    .map((part) => `${part.slice(0, 1).toLocaleUpperCase('ru-RU')}.`)
    .join(' ');
  return [lastName, initials].filter(Boolean).join(' ');
}

export function AnalyticsFilterForm({
  initial,
  options,
  onApply,
  onReset,
}: {
  initial: AnalyticsFilters;
  options?: CompanyAnalyticsContext['options'];
  onApply: (filters: AnalyticsFilters) => void;
  onReset: () => void;
}) {
  const [form] = Form.useForm<FormValues>();
  const [allTime, setAllTime] = useState(initial.allTime ?? false);
  const [preferredPreset, setPreferredPreset] = useState<DatePreset | null>(
    null,
  );
  const watchedValues = Form.useWatch<FormValues>([], form);
  const watchedPeriod = Form.useWatch<FormValues['period']>('period', form);
  const draftPeriod =
    watchedPeriod === undefined
      ? [dayjs(initial.dateFrom), dayjs(initial.dateTo)]
      : watchedPeriod;
  const selected = watchedValues ?? {
    period: [dayjs(initial.dateFrom), dayjs(initial.dateTo)],
    comparison: initial.comparison,
    showroomIds: initial.showroomIds,
    creatorIds: initial.creatorIds,
  };
  const sameIds = (left: string[], right: string[]) =>
    JSON.stringify([...left].sort()) === JSON.stringify([...right].sort());
  const dirty =
    Boolean(allTime) !== Boolean(initial.allTime) ||
    (!allTime &&
      (selected.period?.[0]?.format('YYYY-MM-DD') !== initial.dateFrom ||
        selected.period?.[1]?.format('YYYY-MM-DD') !== initial.dateTo ||
        selected.comparison !== initial.comparison)) ||
    !sameIds(selected.showroomIds ?? [], initial.showroomIds) ||
    !sameIds(selected.creatorIds ?? [], initial.creatorIds);
  const presetRange = (kind: DatePreset): [Dayjs, Dayjs] => {
    const today = currentOrderDate();
    const start =
      kind === 'previous'
        ? today.subtract(1, 'month').startOf('month')
        : kind === 'year'
          ? today.startOf('year')
          : kind === 'quarter'
            ? today
                .startOf('year')
                .add(Math.floor(today.month() / 3) * 3, 'month')
            : today.startOf('month');
    return [start, kind === 'previous' ? start.endOf('month') : today];
  };
  const presets: { kind: DatePreset; label: string }[] = [
    { kind: 'month', label: 'Этот месяц' },
    { kind: 'previous', label: 'Прошлый месяц' },
    { kind: 'quarter', label: 'Квартал' },
    { kind: 'year', label: 'Год' },
    { kind: 'all', label: 'За все время' },
  ];
  const matchesPeriod = (kind: DatePreset) => {
    if (kind === 'all') return allTime;
    if (allTime) return false;
    const range = presetRange(kind);
    return (
      draftPeriod?.[0]?.isSame(range[0], 'day') &&
      draftPeriod?.[1]?.isSame(range[1], 'day')
    );
  };
  const activePreset =
    preferredPreset && matchesPeriod(preferredPreset)
      ? preferredPreset
      : presets.find(({ kind }) => matchesPeriod(kind))?.kind;
  const showroomOptions = [
    ...(options?.showrooms.map((s) => ({
      value: s.id,
      label: `${s.name} · ${s.code}${s.isActive ? '' : ' · Архив'}`,
    })) ?? []),
    ...initial.showroomIds
      .filter((id) => !options?.showrooms.some((s) => s.id === id))
      .map((id) => ({ value: id, label: `Салон ${id}` })),
  ];
  const creatorOptions = [
    ...(options?.creators.map((c) => {
      const label = `${shortCreatorName(c.name)}${c.role === 'admin' ? ' · Администратор' : ''}`;
      return {
        value: c.id,
        label,
        title: c.name,
        searchText: `${c.name} ${label}`,
      };
    }) ?? []),
    ...initial.creatorIds
      .filter((id) => !options?.creators.some((c) => c.id === id))
      .map((id) => ({
        value: id,
        label: `Сотрудник ${id}`,
        searchText: `Сотрудник ${id}`,
      })),
  ];
  return (
    <Form<FormValues>
      name="analytics-filters"
      form={form}
      layout="vertical"
      requiredMark={false}
      initialValues={{
        period: [dayjs(initial.dateFrom), dayjs(initial.dateTo)],
        comparison: initial.comparison,
        showroomIds: initial.showroomIds,
        creatorIds: initial.creatorIds,
      }}
      onFinish={(values) => {
        if (!values.period) return;
        const filters = {
          ...(allTime ? { allTime: true } : {}),
          dateFrom: values.period[0].format('YYYY-MM-DD'),
          dateTo: values.period[1].format('YYYY-MM-DD'),
          comparison: values.comparison,
          showroomIds: values.showroomIds,
          creatorIds: values.creatorIds,
        };
        const error = validateAnalyticsFilters(filters);
        if (error) {
          form.setFields([{ name: 'period', errors: [error] }]);
          return;
        }
        onApply(filters);
      }}
    >
      <div className="analytics-filter-grid">
        {allTime && (
          <Form.Item label="Период">
            <Input
              aria-label="Период аналитики"
              value="За все время"
              readOnly
            />
          </Form.Item>
        )}
        <Form.Item
          hidden={allTime}
          name="period"
          label="Период"
          rules={[
            { required: true, message: 'Выберите начало и окончание периода.' },
          ]}
        >
          <DatePicker.RangePicker
            classNames={{ popup: { root: 'analytics-date-popup' } }}
            format="DD.MM.YYYY"
            allowClear={false}
            disabled={allTime}
            placeholder={['Начало периода', 'Окончание периода']}
            aria-label="Период аналитики"
          />
        </Form.Item>
        <Form.Item name="comparison" label="Сравнение">
          <Select
            disabled={allTime}
            options={[
              { value: 'previous', label: 'Предыдущий равный период' },
              { value: 'year', label: 'Тот же период год назад' },
              { value: 'none', label: 'Без сравнения' },
            ]}
          />
        </Form.Item>
        <Form.Item name="showroomIds" label="Салоны">
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            maxTagCount="responsive"
            maxTagPlaceholder={(omitted) => `Ещё ${omitted.length}`}
            placeholder="Все салоны"
            options={showroomOptions}
          />
        </Form.Item>
        <Form.Item name="creatorIds" label="Создатели заказов">
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="searchText"
            maxTagCount="responsive"
            maxTagPlaceholder={(omitted) => `Ещё ${omitted.length}`}
            placeholder="Все создатели заказов"
            options={creatorOptions}
          />
        </Form.Item>
      </div>
      <div className="analytics-filter-status" role="status">
        {dirty ? 'Есть неприменённые изменения' : 'Фильтры применены'}
      </div>
      <div className="analytics-filter-footer">
        <Space
          className="analytics-presets"
          wrap
          size={4}
          aria-label="Быстрый выбор периода"
        >
          {presets.map(({ kind, label }) => (
            <Button
              key={kind}
              type="text"
              aria-pressed={activePreset === kind}
              onClick={() => {
                setPreferredPreset(kind);
                setAllTime(kind === 'all');
                if (kind === 'all') {
                  form.setFieldsValue({
                    comparison: 'none',
                    period: [dayjs(initial.dateFrom), dayjs(initial.dateTo)],
                  });
                } else {
                  form.setFieldValue('period', presetRange(kind));
                }
              }}
            >
              {label}
            </Button>
          ))}
        </Space>
        <Space>
          <Button
            onClick={() => {
              const defaults = defaultAnalyticsFilters();
              setPreferredPreset('month');
              setAllTime(false);
              form.resetFields();
              form.setFieldsValue({
                period: [dayjs(defaults.dateFrom), dayjs(defaults.dateTo)],
                comparison: defaults.comparison,
                showroomIds: [],
                creatorIds: [],
              });
              onReset();
            }}
          >
            Сбросить и применить
          </Button>
          <Button htmlType="submit" type="primary">
            Применить
          </Button>
        </Space>
      </div>
    </Form>
  );
}
