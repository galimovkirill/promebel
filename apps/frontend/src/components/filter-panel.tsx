import { Button, Space, Tag, Typography } from 'antd';
import type { ReactNode } from 'react';

export function FilterPanel({
  children,
  activeCount,
  onReset,
  loading = false,
}: {
  children: ReactNode;
  activeCount: number;
  onReset: () => void;
  loading?: boolean;
}) {
  return (
    <section className="filter-panel" aria-label="Фильтры">
      <div className="filter-panel-heading">
        <Space size={8}>
          <Typography.Text strong>Фильтры</Typography.Text>
          {activeCount > 0 && <Tag color="green">Выбрано: {activeCount}</Tag>}
        </Space>
      </div>
      <div className="filter-panel-content">{children}</div>
      <div className="filter-panel-actions">
        <Button
          htmlType="button"
          onClick={onReset}
          disabled={activeCount === 0 || loading}
        >
          Сбросить
        </Button>
        <Button type="primary" htmlType="submit" loading={loading}>
          Применить
        </Button>
      </div>
    </section>
  );
}
