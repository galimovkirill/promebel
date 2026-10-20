import { Button, Table, Typography } from 'antd';
import { useState } from 'react';
import type { Statistics } from '../../api/types';
import { formatOrderDate } from '../orders/order-date';
import { rubleFormatter } from '../orders/money';

type Point = Statistics['trend'][number];

function polyline(
  points: Point[],
  value: (point: Point) => number,
  minimum: number,
  range: number,
) {
  return points
    .map((point, index) => {
      const x = points.length === 1 ? 50 : (index / (points.length - 1)) * 100;
      const y = 92 - ((value(point) - minimum) / range) * 80;
      return `${x},${y}`;
    })
    .join(' ');
}

export function StatisticsTrendChart({ points }: { points: Point[] }) {
  const [showTable, setShowTable] = useState(false);
  const values = points.flatMap((point) => [
    Number(point.orderAmount),
    Number(point.netReceipts),
  ]);
  const minimum = Math.min(0, ...values);
  const maximum = Math.max(0, ...values);
  const range = Math.max(1, maximum - minimum);
  return (
    <section className="statistics-panel" aria-labelledby="trend-title">
      <div className="statistics-panel-heading">
        <div>
          <Typography.Title level={2} id="trend-title">
            Динамика
          </Typography.Title>
          <Typography.Text type="secondary">
            Заказы — по дате оформления, поступления — по дате оплаты.
          </Typography.Text>
        </div>
        <Button onClick={() => setShowTable((value) => !value)}>
          {showTable ? 'Скрыть таблицу' : 'Показать таблицу'}
        </Button>
      </div>
      <div className="statistics-legend" aria-hidden="true">
        <span>
          <i className="statistics-key statistics-key-orders" />
          Заказы
        </span>
        <span>
          <i className="statistics-key statistics-key-payments" />
          Чистые поступления
        </span>
      </div>
      <svg
        className="statistics-chart"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        role="img"
        aria-label="График суммы заказов и чистых поступлений за выбранный период"
      >
        <line
          x1="0"
          x2="100"
          y1="92"
          y2="92"
          className="statistics-chart-axis"
        />
        <polyline
          points={polyline(
            points,
            (point) => Number(point.orderAmount),
            minimum,
            range,
          )}
          className="statistics-chart-orders"
        />
        <polyline
          points={polyline(
            points,
            (point) => Number(point.netReceipts),
            minimum,
            range,
          )}
          className="statistics-chart-payments"
        />
      </svg>
      <div className="statistics-chart-dates" aria-hidden="true">
        <span>{points[0] ? formatOrderDate(points[0].date) : '—'}</span>
        <span>
          {points.at(-1) ? formatOrderDate(points.at(-1)!.date) : '—'}
        </span>
      </div>
      {showTable && (
        <Table<Point>
          className="statistics-data-table"
          rowKey="date"
          dataSource={points}
          pagination={false}
          size="small"
          scroll={{ x: 520 }}
        >
          <Table.Column<Point>
            title="Период"
            dataIndex="date"
            render={formatOrderDate}
          />
          <Table.Column<Point>
            title="Сумма заказов"
            dataIndex="orderAmount"
            align="right"
            render={(value: string) => rubleFormatter.format(Number(value))}
          />
          <Table.Column<Point>
            title="Чистые поступления"
            dataIndex="netReceipts"
            align="right"
            render={(value: string) => rubleFormatter.format(Number(value))}
          />
        </Table>
      )}
    </section>
  );
}
