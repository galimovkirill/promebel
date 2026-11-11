import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Checkbox,
  Modal,
  Empty,
  Form,
  Input,
  InputNumber,
  Select,
  Space,
  Spin,
  Switch,
  Tabs,
  Tag,
  Table,
  Tooltip,
  Typography,
} from 'antd';
import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router';
import { api, ApiError } from '../../api/client';
import type { components } from '../../api/schema';
import { FilterPanel } from '../../components/filter-panel';
import { CatalogueDetails } from './catalogue-details';
import { ActionIcon } from '../../components/action-icon';
import {
  PAGE_SIZE_OPTIONS,
  russianPaginationItemRender,
} from '../../components/table-pagination';
import { MoneyInput } from '../../components/money-input';

type Catalogue = components['schemas']['MattressCatalogueDto'];
type Entry = components['schemas']['CatalogueEntryDto'];
type Model = components['schemas']['MattressModelDto'];
type EntryInput = components['schemas']['CatalogueEntryInputDto'];
type ModelInput = components['schemas']['MattressModelInputDto'];
type Editor = { kind: 'series' | 'covers' | 'models'; record?: Entry | Model };
type Cell = { unitPrice: string; isActive: boolean };
type PriceRow = {
  id: string;
  widthMm: number;
  lengthMm: number;
  cells: Record<string, Cell>;
};
const catalogueKey = ['mattresses', 'admin'];
const path = '/mattresses?includeArchived=true';
type CatalogueFilters = { search?: string; state?: string; seriesId?: string };

function priceRows(model?: Model): PriceRow[] {
  const rows = new Map<string, PriceRow>();
  for (const v of model?.variants ?? []) {
    const key = `${v.widthMm}-${v.lengthMm}`;
    const row = rows.get(key) ?? {
      id: key,
      widthMm: v.widthMm,
      lengthMm: v.lengthMm,
      cells: {},
    };
    row.cells[v.coverId] = { unitPrice: v.unitPrice, isActive: v.isActive };
    rows.set(key, row);
  }
  return [...rows.values()];
}

function CatalogueEditor({
  editor,
  catalogue,
  close,
  refreshError,
  refreshing,
  retryRefresh,
}: {
  editor: Editor;
  catalogue: Catalogue;
  close: () => void;
  refreshError?: Error;
  refreshing: boolean;
  retryRefresh: () => Promise<unknown>;
}) {
  const [form] = Form.useForm<EntryInput & Partial<ModelInput>>();
  const { modal, message } = App.useApp();
  const cache = useQueryClient();
  const isModel = editor.kind === 'models';
  const [record, setRecord] = useState(editor.record);
  const [rows, setRows] = useState(() =>
    priceRows(editor.record as Model | undefined),
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError>();
  const [width, setWidth] = useState<number | null>(800);
  const [lengths, setLengths] = useState<number[]>([1900, 1950, 2000]);
  const [newLength, setNewLength] = useState<number | null>(2000);
  const stale =
    error?.statusCode === 409 && error.message.includes('уже изменён');

  const blocker = useBlocker(dirty);
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty]);

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    const confirmation = modal.confirm({
      title: 'Отменить несохранённые изменения?',
      content: 'Введённые данные будут потеряны.',
      okText: 'Отменить изменения',
      cancelText: 'Продолжить редактирование',
      onOk: () => blocker.proceed(),
      onCancel: () => blocker.reset(),
    });
    return () => confirmation.destroy();
  }, [blocker, modal]);

  function requestClose() {
    if (saving) return;
    if (!dirty) return close();
    modal.confirm({
      title: 'Отменить несохранённые изменения?',
      okText: 'Отменить изменения',
      cancelText: 'Продолжить редактирование',
      onOk: close,
    });
  }

  function changeRows(next: PriceRow[]) {
    setRows(next);
    setDirty(true);
  }
  function setCell(rowId: string, coverId: string, field: Partial<Cell>) {
    changeRows(
      rows.map((row) =>
        row.id === rowId
          ? {
              ...row,
              cells: {
                ...row.cells,
                [coverId]: {
                  ...(row.cells[coverId] ?? { unitPrice: '', isActive: false }),
                  ...field,
                },
              },
            }
          : row,
      ),
    );
  }
  async function reload() {
    setSaving(true);
    try {
      const fresh = await api<Catalogue>(path);
      cache.setQueryData(catalogueKey, fresh);
      const updated = fresh[editor.kind].find(
        (entry) => entry.id === record?.id,
      );
      if (!updated)
        throw new ApiError(
          404,
          'Запись не найдена. Закройте окно и обновите каталог.',
        );
      setRecord(updated);
      form.setFieldsValue(updated);
      setRows(priceRows(isModel ? (updated as Model) : undefined));
      setError(undefined);
      setDirty(false);
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setSaving(false);
    }
  }
  async function save(values: EntryInput & Partial<ModelInput>) {
    const variants: ModelInput['variants'] = [];
    if (isModel) {
      for (const row of rows)
        for (const [coverId, cell] of Object.entries(row.cells)) {
          if (!cell.unitPrice && !cell.isActive) continue;
          if (
            !/^\d{1,10}(\.\d{1,2})?$/.test(cell.unitPrice) ||
            Number(cell.unitPrice) <= 0
          ) {
            setError(
              new ApiError(
                400,
                'Укажите положительную цену с точностью до двух знаков для каждого заполненного сочетания размера и чехла.',
              ),
            );
            return;
          }
          variants.push({
            coverId,
            widthMm: row.widthMm,
            lengthMm: row.lengthMm,
            ...cell,
          });
        }
    }
    setSaving(true);
    setError(undefined);
    try {
      const body = {
        ...values,
        sortOrder: record?.sortOrder ?? 0,
        ...(isModel ? { variants } : {}),
        ...(record ? { version: record.version } : {}),
      };
      const updated = await api<Catalogue>(
        `/mattresses/${editor.kind}${record ? `/${record.id}` : ''}`,
        { method: record ? 'PATCH' : 'POST', body: JSON.stringify(body) },
      );
      cache.setQueryData(catalogueKey, updated);
      message.success('Каталог матрасов сохранён.');
      setDirty(false);
      close();
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setSaving(false);
    }
  }
  function addRows() {
    if (!width || !lengths.length) return;
    const added = lengths
      .filter(
        (length) =>
          !rows.some((row) => row.widthMm === width && row.lengthMm === length),
      )
      .map((lengthMm) => ({
        id: `${width}-${lengthMm}`,
        widthMm: width,
        lengthMm,
        cells: Object.fromEntries(
          catalogue.covers
            .filter((c) => c.isActive)
            .map((c) => [c.id, { unitPrice: '', isActive: false }]),
        ),
      }));
    if (!added.length) {
      message.info('Такие размеры уже есть в таблице.');
      return;
    }
    changeRows(
      [...rows, ...added].sort(
        (a, b) => a.widthMm - b.widthMm || a.lengthMm - b.lengthMm,
      ),
    );
  }
  function copyPrices() {
    const first = new Map<number, PriceRow>();
    [...rows]
      .sort((a, b) => a.lengthMm - b.lengthMm)
      .forEach((row) => {
        if (!first.has(row.widthMm)) first.set(row.widthMm, row);
      });
    changeRows(
      rows.map((row) => ({
        ...row,
        cells: Object.fromEntries(
          Object.entries(row.cells).map(([id, cell]) => {
            const source = first.get(row.widthMm)!.cells[id];
            return [
              id,
              source?.unitPrice
                ? { ...cell, unitPrice: source.unitPrice }
                : cell,
            ];
          }),
        ),
      })),
    );
  }
  const names = { series: 'серию', covers: 'чехол', models: 'модель' };
  const saveLabel = record
    ? 'Сохранить изменения'
    : `Добавить ${names[editor.kind]}`;
  return (
    <Modal
      open
      width={isModel ? 680 : 480}
      title={`${record ? 'Редактировать' : 'Добавить'} ${names[editor.kind]}`}
      onCancel={requestClose}
      style={{ top: 24 }}
      styles={{
        body: { maxHeight: 'calc(100dvh - 180px)', overflowY: 'auto' },
      }}
      closeIcon={<span aria-label="Закрыть">×</span>}
      closable={{ 'aria-label': 'Закрыть', disabled: saving }}
      maskClosable={!saving}
      keyboard={!saving}
      footer={
        <div className="order-form-actions">
          <Button onClick={requestClose} disabled={saving}>
            Отмена
          </Button>
          <Button
            type="primary"
            aria-label={saveLabel}
            aria-busy={saving}
            onClick={() => form.submit()}
            loading={saving}
            disabled={saving || stale}
          >
            {saveLabel}
          </Button>
        </div>
      }
    >
      {refreshError && (
        <Alert
          className="form-alert"
          type="warning"
          showIcon
          message="Не удалось обновить каталог. Введённые данные сохранены."
          description={
            <Button
              onClick={() => void retryRefresh()}
              loading={refreshing}
              aria-label="Повторить обновление каталога"
            >
              Повторить обновление каталога
            </Button>
          }
        />
      )}
      {error && (
        <Alert
          className="form-alert"
          type="error"
          showIcon
          message={error.message}
          description={
            stale ? (
              <Button
                onClick={() =>
                  modal.confirm({
                    title: 'Загрузить актуальные данные?',
                    content: 'Несохранённые изменения будут заменены.',
                    okText: 'Загрузить',
                    cancelText: 'Отмена',
                    onOk: reload,
                  })
                }
              >
                Загрузить актуальные данные
              </Button>
            ) : undefined
          }
        />
      )}
      <Form
        form={form}
        layout="vertical"
        initialValues={
          record ?? {
            name: '',
            sortOrder: 0,
            isActive: true,
            seriesId: catalogue.series.find((s) => s.isActive)?.id,
            description: '',
          }
        }
        onValuesChange={() => setDirty(true)}
        onFinish={save}
        disabled={saving}
        requiredMark={false}
      >
        <div className={isModel ? 'mattress-form-grid' : undefined}>
          {isModel && (
            <Form.Item
              name="seriesId"
              label="Серия"
              rules={[{ required: true, message: 'Выберите серию.' }]}
            >
              <Select
                options={catalogue.series.map((s) => ({
                  value: s.id,
                  label: `${s.name}${s.isActive ? '' : ' (в архиве)'}`,
                }))}
              />
            </Form.Item>
          )}
          <Form.Item
            name="name"
            label={
              isModel
                ? 'Название модели'
                : editor.kind === 'series'
                  ? 'Название серии'
                  : 'Название чехла'
            }
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Укажите название.',
              },
              { max: 255, message: 'Введите не более 255 символов.' },
            ]}
          >
            <Input maxLength={255} />
          </Form.Item>
        </div>
        {isModel && (
          <Form.Item
            name="description"
            label="Описание модели"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Укажите описание модели.',
              },
              { max: 5000, message: 'Введите не более 5000 символов.' },
            ]}
          >
            <Input.TextArea rows={3} maxLength={5000} showCount />
          </Form.Item>
        )}
        <div className="mattress-form-grid">
          <Form.Item
            name="isActive"
            label="Доступность"
            valuePropName="checked"
          >
            <Switch checkedChildren="Активна" unCheckedChildren="В архиве" />
          </Form.Item>
        </div>
        {isModel && (
          <>
            <Typography.Title level={3}>Размеры и цены</Typography.Title>
            <Typography.Paragraph type="secondary">
              Цена за один матрас в рублях. Пустая ячейка недоступна для заказа.
              Снятие отметки «Доступен» отправляет вариант в архив.
            </Typography.Paragraph>
            <div className="mattress-add-size">
              <label>
                Ширина (мм)
                <InputNumber
                  aria-label="Новая ширина (мм)"
                  min={1}
                  max={10000}
                  precision={0}
                  value={width}
                  onChange={setWidth}
                />
              </label>
              <label>
                Длины (мм)
                <Select
                  aria-label="Добавляемые длины (мм)"
                  mode="multiple"
                  value={lengths}
                  onChange={setLengths}
                  options={[...new Set([1900, 1950, 2000, ...lengths])]
                    .sort((a, b) => a - b)
                    .map((value) => ({ value, label: String(value) }))}
                />
              </label>
              <Button onClick={addRows} disabled={!width || !lengths.length}>
                Добавить размеры
              </Button>
            </div>
            <Space wrap className="mattress-length-actions">
              <InputNumber
                aria-label="Другая длина (мм)"
                min={1}
                max={10000}
                precision={0}
                value={newLength}
                onChange={setNewLength}
              />
              <Button
                onClick={() => {
                  if (newLength)
                    setLengths([...new Set([...lengths, newLength])]);
                }}
              >
                Добавить другую длину
              </Button>
              <Button onClick={copyPrices} disabled={!rows.length}>
                Повторить цены первой длины
              </Button>
            </Space>
            <div
              className="mattress-price-list"
              style={
                {
                  '--cover-count': catalogue.covers.length,
                } as React.CSSProperties
              }
            >
              <div className="mattress-price-header">
                <span>Ширина × длина, мм</span>
                {catalogue.covers.map((c) => (
                  <span key={c.id}>
                    {c.name}
                    {!c.isActive && ' (в архиве)'}
                  </span>
                ))}
                <span>Действия</span>
              </div>
              {rows.map((row) => (
                <div className="mattress-price-row" key={row.id}>
                  <strong>
                    {row.widthMm} × {row.lengthMm}
                  </strong>
                  {catalogue.covers.map((cover) => {
                    const cell = row.cells[cover.id];
                    const inputId = `price-${row.id}-${cover.id}`;
                    return (
                      <div className="mattress-price-cell" key={cover.id}>
                        <span
                          className="mattress-cover-label"
                          aria-hidden="true"
                        >
                          {cover.name}
                        </span>
                        <label htmlFor={inputId} className="sr-only">
                          Цена {cover.name} {row.widthMm} × {row.lengthMm}
                        </label>
                        <MoneyInput
                          id={inputId}
                          value={cell?.unitPrice || null}
                          onChange={(value) =>
                            setCell(row.id, cover.id, {
                              unitPrice: value ?? '',
                            })
                          }
                        />
                        <Checkbox
                          checked={cell?.isActive ?? false}
                          onChange={(e) =>
                            setCell(row.id, cover.id, {
                              isActive: e.target.checked,
                            })
                          }
                          aria-label={`Доступен ${cover.name} ${row.widthMm} × ${row.lengthMm}`}
                        >
                          Доступен
                        </Checkbox>
                      </div>
                    );
                  })}
                  <Button
                    onClick={() =>
                      changeRows(
                        rows.map((r) =>
                          r.id === row.id
                            ? {
                                ...r,
                                cells: Object.fromEntries(
                                  Object.entries(r.cells).map(([id, cell]) => [
                                    id,
                                    { ...cell, isActive: false },
                                  ]),
                                ),
                              }
                            : r,
                        ),
                      )
                    }
                  >
                    В архив
                  </Button>
                </div>
              ))}
            </div>
            {!rows.length && <Empty description="Добавьте размеры и цены" />}
          </>
        )}
      </Form>
    </Modal>
  );
}

export function MattressesPage() {
  const query = useQuery({
    queryKey: catalogueKey,
    queryFn: () => api<Catalogue>(path),
    refetchOnWindowFocus: false,
    retry: false,
  });
  const [editor, setEditor] = useState<Editor>();
  const [filterForm] = Form.useForm<CatalogueFilters>();
  const [filters, setFilters] = useState<CatalogueFilters>({ state: 'active' });
  const { search = '', state = 'all', seriesId } = filters;
  const filterCount =
    Number(Boolean(search)) +
    Number(state !== 'all') +
    Number(Boolean(seriesId));
  const [tab, setTab] = useState('models');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const data = query.data;
  function matches(entry: Entry) {
    return state === 'all' || entry.isActive === (state === 'active');
  }
  const visibleEntries = data
    ? tab === 'models'
      ? data.models.filter(
          (m) =>
            matches(m) &&
            (!seriesId || m.seriesId === seriesId) &&
            `${m.name} ${data.series.find((s) => s.id === m.seriesId)?.name ?? ''}`
              .toLocaleLowerCase('ru-RU')
              .includes(search.toLocaleLowerCase('ru-RU')),
        )
      : data[tab === 'series' ? 'series' : 'covers'].filter(
          (e) =>
            matches(e) &&
            e.name
              .toLocaleLowerCase('ru-RU')
              .includes(search.toLocaleLowerCase('ru-RU')),
        )
    : [];
  return (
    <section className="page-section" aria-labelledby="mattresses-title">
      <div className="page-heading">
        <div>
          <span className="eyebrow">УПРАВЛЕНИЕ ФАБРИКОЙ</span>
          <Typography.Title id="mattresses-title" level={1}>
            Матрасы
          </Typography.Title>
          <Typography.Paragraph type="secondary">
            Серии, модели, размеры, чехлы и розничные цены.
          </Typography.Paragraph>
        </div>
        <Button
          type="primary"
          size="large"
          onClick={() => setEditor({ kind: tab as Editor['kind'] })}
          disabled={
            !data ||
            query.isError ||
            (tab === 'models' && (!data.series.length || !data.covers.length))
          }
        >
          {tab === 'models'
            ? 'Добавить модель'
            : tab === 'series'
              ? 'Добавить серию'
              : 'Добавить чехол'}
        </Button>
      </div>
      {query.isPending ? (
        <Spin aria-label="Загрузка каталога матрасов" />
      ) : query.isError && !data ? (
        <Alert
          type="error"
          message={query.error.message}
          description={
            <Button onClick={() => query.refetch()}>Повторить загрузку</Button>
          }
        />
      ) : (
        data && (
          <>
            {query.isError && (
              <Alert
                className="form-alert"
                type="warning"
                showIcon
                message="Не удалось обновить каталог. Показаны последние загруженные данные."
                description={
                  <Button onClick={() => void query.refetch()}>
                    Повторить обновление каталога
                  </Button>
                }
              />
            )}
            <Form
              form={filterForm}
              layout="vertical"
              initialValues={{ state: 'active' }}
              onFinish={(values: CatalogueFilters) => {
                setFilters({
                  ...values,
                  search: values.search?.trim(),
                  state: values.state ?? 'all',
                });
                setPage(1);
              }}
            >
              <FilterPanel
                activeCount={filterCount}
                loading={query.isFetching}
                onReset={() => {
                  filterForm.resetFields();
                  filterForm.setFieldsValue({
                    search: undefined,
                    state: undefined,
                    seriesId: undefined,
                  });
                  setFilters({});
                  setPage(1);
                }}
              >
                <div className="filter-panel-grid mattress-filter-grid">
                  <Form.Item name="search" label="Название">
                    <Input
                      allowClear
                      placeholder={
                        tab === 'models'
                          ? 'Модель или серия'
                          : tab === 'series'
                            ? 'Название серии'
                            : 'Название чехла'
                      }
                    />
                  </Form.Item>
                  <Form.Item name="state" label="Состояние">
                    <Select
                      allowClear
                      placeholder="Все записи"
                      options={[
                        { value: 'active', label: 'Активные' },
                        { value: 'archived', label: 'В архиве' },
                        { value: 'all', label: 'Все записи' },
                      ]}
                    />
                  </Form.Item>
                  {tab === 'models' && (
                    <Form.Item name="seriesId" label="Серия">
                      <Select
                        allowClear
                        placeholder="Все серии"
                        options={data.series.map((entry) => ({
                          value: entry.id,
                          label: entry.name,
                        }))}
                      />
                    </Form.Item>
                  )}
                </div>
              </FilterPanel>
            </Form>
            <Tabs
              activeKey={tab}
              onChange={(value) => {
                setTab(value);
                setPage(1);
                filterForm.setFieldValue('seriesId', undefined);
                setFilters((previous) => ({
                  ...previous,
                  seriesId: undefined,
                }));
              }}
              items={[
                { key: 'models', label: 'Модели' },
                { key: 'series', label: 'Серии' },
                { key: 'covers', label: 'Чехлы' },
              ]}
            />
            <div className="table-card mattress-catalogue-table">
              <div className="table-caption">
                <Typography.Text strong>
                  {tab === 'models'
                    ? 'Модели матрасов'
                    : tab === 'series'
                      ? 'Серии матрасов'
                      : 'Чехлы матрасов'}
                </Typography.Text>
                <Typography.Text type="secondary">
                  {tab === 'models'
                    ? 'Моделей'
                    : tab === 'series'
                      ? 'Серий'
                      : 'Чехлов'}
                  : {visibleEntries.length.toLocaleString('ru-RU')}
                </Typography.Text>
              </div>
              <Table<Entry>
                key={tab}
                rowKey="id"
                dataSource={visibleEntries}
                expandable={{
                  columnTitle: (
                    <span className="visually-hidden">Подробности</span>
                  ),
                  columnWidth: 48,
                  expandedRowRender: (entry) => (
                    <CatalogueDetails
                      entry={entry}
                      kind={tab as Editor['kind']}
                      catalogue={data}
                    />
                  ),
                  expandIcon: ({ expanded, onExpand, record }) => (
                    <Tooltip
                      title={
                        expanded ? 'Скрыть подробности' : 'Показать подробности'
                      }
                    >
                      <Button
                        type="text"
                        size="small"
                        className={`order-expand-button${expanded ? ' order-expand-button-open' : ''}`}
                        aria-label={`${expanded ? 'Скрыть' : 'Показать'} подробности ${record.name}`}
                        aria-expanded={expanded}
                        onClick={(event) => onExpand(record, event)}
                      >
                        <span aria-hidden="true">›</span>
                      </Button>
                    </Tooltip>
                  ),
                }}
                scroll={{ x: tab === 'models' ? 1100 : 600 }}
                locale={{
                  emptyText:
                    'Записи не найдены. Измените фильтры или добавьте запись.',
                }}
                pagination={{
                  current: Math.min(
                    page,
                    Math.max(1, Math.ceil(visibleEntries.length / pageSize)),
                  ),
                  pageSize,
                  total: visibleEntries.length,
                  onChange: (next, size) => {
                    setPage(size === pageSize ? next : 1);
                    setPageSize(size);
                  },
                  showSizeChanger: { 'aria-label': 'Записей на странице' },
                  pageSizeOptions: PAGE_SIZE_OPTIONS,
                  itemRender: russianPaginationItemRender,
                }}
              >
                <Table.Column<Entry>
                  title={tab === 'models' ? 'Модель' : 'Название'}
                  dataIndex="name"
                  width={tab === 'models' ? 180 : undefined}
                  render={(name: string) => (
                    <Typography.Text strong>{name}</Typography.Text>
                  )}
                />
                {tab === 'models' && (
                  <>
                    <Table.Column<Entry>
                      title="Серия"
                      key="series"
                      width={150}
                      render={(_, entry) => {
                        const series = data.series.find(
                          (s) => s.id === (entry as Model).seriesId,
                        );
                        return (
                          <>
                            {series?.name}
                            {series && !series.isActive && <Tag>В архиве</Tag>}
                          </>
                        );
                      }}
                    />
                    <Table.Column<Entry>
                      title="Описание"
                      key="description"
                      ellipsis
                      width={300}
                      render={(_, entry) => (
                        <Tooltip title={(entry as Model).description}>
                          <span>{(entry as Model).description}</span>
                        </Tooltip>
                      )}
                    />
                  </>
                )}
                <Table.Column<Entry>
                  title="Состояние"
                  dataIndex="isActive"
                  width={130}
                  render={(active: boolean) => (
                    <Tag color={active ? 'green' : undefined}>
                      {active ? 'Активна' : 'В архиве'}
                    </Tag>
                  )}
                />
                <Table.Column<Entry>
                  title="Действия"
                  key="actions"
                  width={110}
                  fixed="right"
                  render={(_, entry) => (
                    <Tooltip title="Редактировать">
                      <Button
                        size="small"
                        icon={<ActionIcon action="edit" />}
                        aria-label={`Редактировать ${entry.name}`}
                        onClick={() =>
                          setEditor({
                            kind: tab as Editor['kind'],
                            record: entry,
                          })
                        }
                      />
                    </Tooltip>
                  )}
                />
              </Table>
            </div>
          </>
        )
      )}
      {editor && data && (
        <CatalogueEditor
          key={`${editor.kind}-${editor.record?.id ?? 'new'}`}
          editor={editor}
          catalogue={data}
          close={() => setEditor(undefined)}
          refreshError={query.isError ? query.error : undefined}
          refreshing={query.isFetching}
          retryRefresh={() => query.refetch()}
        />
      )}
    </section>
  );
}
