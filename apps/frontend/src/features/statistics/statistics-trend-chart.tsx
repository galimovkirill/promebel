import { Button, Table, Typography } from 'antd';
import { useId, useState } from 'react';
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

function pointPosition(index: number, count: number) {
  return count === 1 ? 50 : (index / (count - 1)) * 100;
}

function pointHeight(value: number, minimum: number, range: number) {
  return 92 - ((value - minimum) / range) * 80;
}

export function StatisticsTrendChart({ points }: { points: Point[] }) {
  const [showTable, setShowTable] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const tooltipId = useId();
  const values = points.flatMap((point) => [
    Number(point.orderAmount),
    Number(point.netReceipts),
  ]);
  const minimum = Math.min(0, ...values);
  const maximum = Math.max(0, ...values);
  const range = Math.max(1, maximum - minimum);
  const activePoint = activeIndex == null ? null : points[activeIndex];
  const activeX =
    activeIndex == null ? 0 : pointPosition(activeIndex, points.length);

  const selectNearestPoint = (clientX: number, left: number, width: number) => {
    if (!points.length || width === 0) return;
    const relativeX = Math.min(1, Math.max(0, (clientX - left) / width));
    setActiveIndex(Math.round(relativeX * (points.length - 1)));
  };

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
        <span className="statistics-chart-hint">
          Наведите на график, чтобы увидеть значения
        </span>
      </div>
      <div
        className="statistics-chart-interactive"
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          selectNearestPoint(event.clientX, bounds.left, bounds.width);
        }}
        onPointerLeave={() => setActiveIndex(null)}
      >
        <svg
          className="statistics-chart"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          role="img"
          aria-label="График суммы заказов и чистых поступлений за выбранный период"
        >
          {[12, 52, 92].map((y) => (
            <line
              key={y}
              x1="0"
              x2="100"
              y1={y}
              y2={y}
              className="statistics-chart-grid"
            />
          ))}
          {activePoint && (
            <line
              x1={activeX}
              x2={activeX}
              y1="8"
              y2="92"
              className="statistics-chart-marker"
            />
          )}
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
          {activePoint && (
            <>
              <line
                x1={activeX}
                x2={activeX}
                y1={pointHeight(
                  Number(activePoint.orderAmount),
                  minimum,
                  range,
                )}
                y2={pointHeight(
                  Number(activePoint.orderAmount),
                  minimum,
                  range,
                )}
                className="statistics-chart-point statistics-chart-point-orders"
              />
              <line
                x1={activeX}
                x2={activeX}
                y1={pointHeight(
                  Number(activePoint.netReceipts),
                  minimum,
                  range,
                )}
                y2={pointHeight(
                  Number(activePoint.netReceipts),
                  minimum,
                  range,
                )}
                className="statistics-chart-point statistics-chart-point-payments"
              />
            </>
          )}
        </svg>
        {points.map((point, index) => (
          <button
            key={point.date}
            type="button"
            className="statistics-chart-target"
            style={{ left: `${pointPosition(index, points.length)}%` }}
            aria-label={`${formatOrderDate(point.date)}. Сумма заказов: ${rubleFormatter.format(Number(point.orderAmount))}. Чистые поступления: ${rubleFormatter.format(Number(point.netReceipts))}`}
            aria-describedby={activeIndex === index ? tooltipId : undefined}
            onFocus={() => setActiveIndex(index)}
            onBlur={() => setActiveIndex(null)}
            onClick={() => setActiveIndex(index)}
          />
        ))}
        {activePoint && (
          <div
            id={tooltipId}
            role="tooltip"
            className={`statistics-chart-tooltip${
              activeIndex === 0
                ? ' statistics-chart-tooltip-start'
                : activeIndex === points.length - 1
                  ? ' statistics-chart-tooltip-end'
                  : ''
            }`}
            style={{ left: `${activeX}%` }}
          >
            <strong>{formatOrderDate(activePoint.date)}</strong>
            <span>
              <i className="statistics-tooltip-dot statistics-key-orders" />
              Заказы
              <b>{rubleFormatter.format(Number(activePoint.orderAmount))}</b>
            </span>
            <span>
              <i className="statistics-tooltip-dot statistics-key-payments" />
              Чистые поступления
              <b>{rubleFormatter.format(Number(activePoint.netReceipts))}</b>
            </span>
          </div>
        )}
      </div>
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
