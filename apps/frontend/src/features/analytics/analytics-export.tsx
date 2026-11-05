import { Button, Typography } from 'antd';
import { useState } from 'react';
import { ApiError, downloadApiFile } from '../../api/client';
import { ActionIcon } from '../../components/action-icon';
import type { CompanyAnalyticsFoundation } from '../../api/types';
import { analyticsSearchParams } from './analytics-filters';

export function analyticsExportParams(
  scope: CompanyAnalyticsFoundation['scope'],
  extra: Record<string, string | undefined> = {},
) {
  const params = analyticsSearchParams({ ...scope, ...scope.period });
  for (const [key, value] of Object.entries(extra))
    if (value !== undefined && value !== '') params.set(key, value);
  return params;
}
export function analyticsExportSort(
  sorter: { columnKey?: unknown; order?: unknown } | undefined,
) {
  const key = String(sorter?.columnKey ?? '');
  return sorter?.order &&
    ['name', 'count', 'amount', 'average', 'showroomCount'].includes(key)
    ? { sort: key, direction: sorter.order === 'ascend' ? 'asc' : 'desc' }
    : { sort: 'amount', direction: 'desc' };
}
export function AnalyticsExportButton({
  path,
  label,
  disabled = false,
}: {
  path: string;
  label: string;
  disabled?: boolean;
}) {
  const [loading, setLoading] = useState(false),
    [error, setError] = useState('');
  const url = new URL(path, 'http://analytics.local');
  url.searchParams.delete('page');
  url.searchParams.delete('pageSize');
  const download = async () => {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      await downloadApiFile(`${url.pathname}${url.search}`, 'analytics.csv');
    } catch (e) {
      setError(
        e instanceof ApiError && e.statusCode === 422
          ? 'В экспорте больше 10 000 записей. Сузьте фильтры и повторите.'
          : e instanceof ApiError && e.statusCode === 401
            ? 'Сессия истекла. Войдите снова.'
            : e instanceof ApiError && e.statusCode === 403
              ? 'Экспорт доступен только администратору.'
              : e instanceof ApiError
                ? e.message
                : 'Не удалось скачать CSV. Повторите попытку.',
      );
    } finally {
      setLoading(false);
    }
  };
  return (
    <span className="analytics-export-control">
      <Button
        icon={<ActionIcon action="download" />}
        aria-label={label}
        title="Все записи по применённым фильтрам"
        loading={loading}
        disabled={disabled}
        onClick={() => void download()}
      >
        CSV
      </Button>
      {error && (
        <Typography.Text type="danger" role="alert">
          {error}
        </Typography.Text>
      )}
    </span>
  );
}
