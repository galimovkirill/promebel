import { Descriptions, Table, Tag, Typography } from 'antd';
import type { components } from '../../api/schema';

type Catalogue = components['schemas']['MattressCatalogueDto'];
type Entry = components['schemas']['CatalogueEntryDto'];
type Model = components['schemas']['MattressModelDto'];
const money = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
});
const dateTime = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Europe/Moscow',
});

export function CatalogueDetails({
  entry,
  kind,
  catalogue,
}: {
  entry: Entry;
  kind: 'models' | 'series' | 'covers';
  catalogue: Catalogue;
}) {
  const model = kind === 'models' ? (entry as Model) : undefined;
  const related = catalogue.models.filter((m) =>
    kind === 'series'
      ? m.seriesId === entry.id
      : m.variants.some((v) => v.coverId === entry.id),
  );
  return (
    <div
      role="region"
      aria-label={`Подробная информация: ${entry.name}`}
      className="order-details mattress-details"
    >
      <section>
        <Typography.Title level={5}>Основная информация</Typography.Title>
        <Descriptions size="small" column={{ xs: 1, sm: 2, lg: 3 }}>
          <Descriptions.Item label="Название">{entry.name}</Descriptions.Item>
          {model && (
            <Descriptions.Item label="Серия">
              {catalogue.series.find((s) => s.id === model.seriesId)?.name ??
                '—'}
            </Descriptions.Item>
          )}
          <Descriptions.Item label="Состояние">
            {entry.isActive ? 'Активна' : 'В архиве'}
          </Descriptions.Item>
          <Descriptions.Item label="Создано">
            {dateTime.format(new Date(entry.createdAt))}
          </Descriptions.Item>
          <Descriptions.Item label="Обновлено">
            {dateTime.format(new Date(entry.updatedAt))}
          </Descriptions.Item>
          {model && (
            <Descriptions.Item label="Описание" span="filled">
              <span className="mattress-full-description">
                {model.description}
              </span>
            </Descriptions.Item>
          )}
        </Descriptions>
      </section>
      {model ? (
        <section>
          <Typography.Title level={5}>Размеры, чехлы и цены</Typography.Title>
          <Table<Model['variants'][number]>
            size="small"
            rowKey="id"
            dataSource={model.variants}
            pagination={false}
            scroll={{ x: 560 }}
            locale={{ emptyText: 'Размеры и цены пока не добавлены' }}
          >
            <Table.Column<Model['variants'][number]>
              title="Размер (мм)"
              key="size"
              width={135}
              render={(_, v) => `${v.widthMm} × ${v.lengthMm}`}
            />
            <Table.Column<Model['variants'][number]>
              title="Чехол"
              key="cover"
              width={160}
              render={(_, v) => {
                const cover = catalogue.covers.find((c) => c.id === v.coverId);
                return (
                  <>
                    {cover?.name ?? '—'}
                    {cover && !cover.isActive && <Tag>В архиве</Tag>}
                  </>
                );
              }}
            />
            <Table.Column<Model['variants'][number]>
              title="Цена за единицу"
              dataIndex="unitPrice"
              align="right"
              width={145}
              render={(value: string) => money.format(Number(value))}
            />
            <Table.Column<Model['variants'][number]>
              title="Состояние"
              dataIndex="isActive"
              width={120}
              render={(active: boolean) => (active ? 'Активен' : 'В архиве')}
            />
          </Table>
        </section>
      ) : (
        <section>
          <Typography.Title level={5}>
            {kind === 'series' ? 'Модели серии' : 'Модели с этим чехлом'}
          </Typography.Title>
          <Table<Model>
            size="small"
            rowKey="id"
            dataSource={related}
            pagination={false}
            scroll={{ x: 560 }}
            locale={{ emptyText: 'Связанных моделей пока нет' }}
          >
            <Table.Column<Model> title="Модель" dataIndex="name" width={180} />
            <Table.Column<Model>
              title="Серия"
              key="series"
              width={150}
              render={(_, m) =>
                catalogue.series.find((s) => s.id === m.seriesId)?.name ?? '—'
              }
            />
            <Table.Column<Model>
              title="Вариантов"
              key="variants"
              align="right"
              width={110}
              render={(_, m) =>
                (kind === 'covers'
                  ? m.variants.filter((v) => v.coverId === entry.id).length
                  : m.variants.length
                ).toLocaleString('ru-RU')
              }
            />
            <Table.Column<Model>
              title="Состояние"
              dataIndex="isActive"
              width={120}
              render={(active: boolean) => (active ? 'Активна' : 'В архиве')}
            />
          </Table>
        </section>
      )}
    </div>
  );
}
