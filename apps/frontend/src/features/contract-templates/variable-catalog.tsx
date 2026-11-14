import { SellerSettingsEditor } from './seller-settings-editor';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Empty,
  Grid,
  Table,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Spin,
  Typography,
} from 'antd';
import { useState } from 'react';
import { api } from '../../api/client';
import {
  PlaceholderCopy,
  VariableUsage,
  VariableSource,
  SettingValue,
  matchesVariable,
  isEditableVariable,
  isSellerVariable,
  useContractVariables,
  variableQueryKey,
  variableValue,
  normalizeVariableInput,
} from './contract-variables';
import { ImpactSummary, useDiscardChanges } from './document-safety';
import type {
  ContractVariable as Variable,
  ContractTemplate as Template,
} from './contract-variables';
import './contract-variables.css';

type Values = {
  label: string;
  key: string;
  type: 'text' | 'multiline' | 'number';
  value: string;
};
const types = [
  { value: 'text', label: 'Текст' },
  { value: 'multiline', label: 'Многострочный текст' },
  { value: 'number', label: 'Число' },
];
const letters: Record<string, string> = Object.fromEntries(
  [...'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'].map((letter, index) => [
    letter,
    [
      'a',
      'b',
      'v',
      'g',
      'd',
      'e',
      'yo',
      'zh',
      'z',
      'i',
      'y',
      'k',
      'l',
      'm',
      'n',
      'o',
      'p',
      'r',
      's',
      't',
      'u',
      'f',
      'kh',
      'ts',
      'ch',
      'sh',
      'sch',
      '',
      'y',
      '',
      'e',
      'yu',
      'ya',
    ][index],
  ]),
);
function suggestedKey(label: string) {
  const slug = [...label.toLocaleLowerCase('ru-RU')]
    .map((character) => letters[character] ?? character)
    .join('')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `custom_${/^[a-z]/.test(slug) ? slug : `value_${slug}`}`.slice(0, 64);
}

function VariableEditor({
  variable,
  close,
  templates,
  variables,
}: {
  variable: Variable | 'new';
  close: () => void;
  templates: Template[];
  variables: Variable[];
}) {
  const editing = variable !== 'new';
  const [form] = Form.useForm<Values>();
  const type =
    Form.useWatch('type', form) ?? (editing ? variable.type : 'text');
  const cache = useQueryClient();
  const { message, modal } = App.useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [manualKey, setManualKey] = useState(false);
  const [stale, setStale] = useState(false);
  const [dirty, setDirty] = useState(false);
  const discard = useDiscardChanges(dirty, close);
  const draftValue =
    Form.useWatch('value', form) ?? (editing ? variable.value : '');
  const draftLabel = Form.useWatch('label', form) ?? '';
  const similar = variables.filter(
    (item) =>
      (!editing || item.id !== variable.id) &&
      item.label.trim().toLocaleLowerCase('ru-RU') ===
        draftLabel.trim().toLocaleLowerCase('ru-RU'),
  );

  function review(values: Values) {
    const nextValue = normalizeVariableInput(type, values.value);
    if (editing && variable.usedBy.length && nextValue !== variable.value) {
      modal.confirm({
        title: 'Изменить значение для новых документов?',
        width: 600,
        content: (
          <ImpactSummary
            changes={[
              {
                label: variable.label,
                before: variableValue(variable),
                after: variableValue({ ...variable, value: nextValue }),
              },
            ]}
            templateIds={variable.usedBy}
            templates={templates}
          />
        ),
        okText: 'Сохранить для новых документов',
        cancelText: 'Вернуться к редактированию',
        onOk: () => save(values),
      });
    } else void save(values);
  }

  async function save(values: Values) {
    setBusy(true);
    setError(undefined);
    try {
      const payload = {
        label: values.label.trim(),
        value: normalizeVariableInput(type, values.value),
      };
      await api(
        editing
          ? `/contract-templates/variables/${variable.id}`
          : '/contract-templates/variables',
        {
          method: editing ? 'PATCH' : 'POST',
          body: JSON.stringify(
            editing
              ? { ...payload, version: variable.version }
              : { ...payload, key: values.key.trim(), type: values.type },
          ),
        },
      );
      await cache.invalidateQueries({ queryKey: variableQueryKey });
      message.success(
        editing
          ? 'Плейсхолдер сохранён.'
          : 'Плейсхолдер создан. Скопируйте его в DOCX и загрузите обновлённый шаблон.',
      );
      close();
    } catch (error) {
      setError((error as Error).message);
      if (editing && (error as { statusCode?: number }).statusCode === 409)
        setStale(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title={editing ? 'Изменить плейсхолдер' : 'Новый плейсхолдер'}
      onCancel={() => !busy && discard()}
      closable={{ 'aria-label': 'Закрыть', disabled: busy }}
      maskClosable={!busy}
      keyboard={!busy}
      style={{ top: 24 }}
      styles={{
        body: { maxHeight: 'calc(100dvh - 200px)', overflowY: 'auto' },
      }}
      footer={
        <Space wrap>
          <Button onClick={discard} disabled={busy}>
            Отмена
          </Button>
          <Button
            type="primary"
            onClick={() => form.submit()}
            loading={busy}
            disabled={busy || stale}
          >
            Сохранить плейсхолдер
          </Button>
        </Space>
      }
      destroyOnHidden
    >
      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          style={{ marginBottom: 16 }}
        />
      )}
      {stale && (
        <Button
          onClick={() => {
            void cache.invalidateQueries({ queryKey: variableQueryKey });
            close();
          }}
        >
          Обновить список
        </Button>
      )}
      <Form
        form={form}
        layout="vertical"
        requiredMark={false}
        disabled={busy}
        onFinish={review}
        initialValues={
          editing
            ? {
                ...variable,
                value:
                  variable.type === 'number'
                    ? variable.value?.replace('.', ',')
                    : variable.value,
              }
            : { type: 'text', key: 'custom_' }
        }
        onValuesChange={(changed: Partial<Values>, values: Values) => {
          setDirty(true);
          if ('key' in changed) setManualKey(true);
          if ('label' in changed && !manualKey && !editing)
            form.setFieldValue('key', suggestedKey(values.label));
        }}
      >
        <Form.Item
          name="label"
          label="Название плейсхолдера"
          rules={[
            {
              required: true,
              whitespace: true,
              message: 'Укажите название плейсхолдера.',
            },
            { max: 255, message: 'Введите не более 255 символов.' },
          ]}
        >
          <Input
            maxLength={255}
            placeholder="Например, Гарантийный срок, месяцев"
          />
        </Form.Item>
        <Form.Item
          name="key"
          label="Имя плейсхолдера"
          extra="Латинские буквы, цифры и подчёркивания. После создания имя изменить нельзя."
          rules={[
            {
              required: true,
              pattern: /^custom_[a-z][a-z0-9_]*$/,
              message:
                'Начните с custom_, затем используйте латинскую букву, цифры и подчёркивания.',
            },
            { max: 64, message: 'Введите не более 64 символов.' },
          ]}
        >
          <Input
            disabled={editing}
            maxLength={64}
            placeholder="custom_warranty_months"
          />
        </Form.Item>
        <Form.Item
          name="type"
          label="Тип значения"
          extra="После создания имя плейсхолдера и тип значения изменить нельзя."
        >
          <Select disabled={editing} options={types} />
        </Form.Item>
        <Form.Item
          name="value"
          label="Значение плейсхолдера"
          rules={[
            {
              required: true,
              whitespace: true,
              message: 'Укажите значение плейсхолдера.',
            },
            { max: 10000, message: 'Введите не более 10 000 символов.' },
            {
              validator: async (_, value: string) => {
                if (
                  type === 'number' &&
                  value?.trim() &&
                  !/^-?(0|[1-9]\d{0,19})([,.]\d{1,6})?$/.test(value.trim())
                )
                  throw new Error(
                    'Введите число: до 20 цифр до запятой и до 6 после неё.',
                  );
              },
            },
          ]}
        >
          {type === 'multiline' ? (
            <Input.TextArea rows={4} maxLength={10000} />
          ) : (
            <Input
              inputMode={type === 'number' ? 'decimal' : 'text'}
              maxLength={10000}
            />
          )}
        </Form.Item>
        <Typography.Paragraph type="secondary">
          В документ будет подставлено:
        </Typography.Paragraph>
        <div
          className="contract-output-preview"
          aria-label="Предпросмотр значения"
        >
          {draftValue
            ? variableValue({
                source: 'custom',
                type,
                value: normalizeVariableInput(type, draftValue),
              })
            : 'Введите значение'}
        </div>
        <Typography.Paragraph type="secondary">
          Единицы измерения (месяцы, рубли, %) добавьте в текст DOCX. Создание
          плейсхолдера не добавляет его в шаблоны автоматически.
        </Typography.Paragraph>
        {!!similar.length && (
          <Alert
            type="warning"
            showIcon
            message="Плейсхолдер с таким названием уже есть"
            description={similar.map((item) => `{{${item.key}}}`).join(', ')}
          />
        )}
      </Form>
    </Modal>
  );
}

export function VariableCatalog({ templates }: { templates: Template[] }) {
  const query = useContractVariables();
  const cache = useQueryClient();
  const { message } = App.useApp();
  const screens = Grid.useBreakpoint();
  const pageSize = screens.md ? 10 : 6;
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('all');
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<Variable | 'new'>();
  const [sellerEditor, setSellerEditor] = useState(false);
  const [error, setError] = useState<string>();
  const [deleting, setDeleting] = useState<string>();
  const variables = query.data?.filter(
    (variable) =>
      matchesVariable(variable, search) &&
      (group === 'all' ||
        (group === 'company' && variable.key.startsWith('seller_')) ||
        (group === 'custom' && variable.source === 'custom') ||
        (group === 'automatic' &&
          variable.source !== 'custom' &&
          !variable.key.startsWith('seller_'))),
  );

  async function remove(variable: Variable) {
    setError(undefined);
    setDeleting(variable.id);
    try {
      await api(
        `/contract-templates/variables/${variable.id}?version=${variable.version}`,
        { method: 'DELETE' },
      );
      await cache.invalidateQueries({ queryKey: variableQueryKey });
      message.success('Плейсхолдер удалён.');
    } catch (error) {
      setError((error as Error).message);
      await cache.invalidateQueries({ queryKey: variableQueryKey });
    } finally {
      setDeleting(undefined);
    }
  }
  const actions = (variable: Variable) =>
    !isEditableVariable(variable) ? (
      <Typography.Text type="secondary">
        {screens.md ? 'Автоматически' : 'Авто'}
      </Typography.Text>
    ) : (
      <Space wrap direction={screens.md ? 'horizontal' : 'vertical'} size={4}>
        <Button
          size="small"
          aria-label={`Изменить: ${variable.label}`}
          onClick={() =>
            isSellerVariable(variable)
              ? setSellerEditor(true)
              : setEditor(variable)
          }
        >
          Изменить
        </Button>
        {variable.source === 'custom' && (
          <Popconfirm
            title="Удалить плейсхолдер?"
            description="Имя и значение будут удалены из каталога."
            okText="Удалить"
            cancelText="Отмена"
            disabled={!!variable.usedBy.length}
            onConfirm={() => remove(variable)}
          >
            <Button
              size="small"
              danger
              loading={deleting === variable.id}
              disabled={!!variable.usedBy.length}
              aria-label={`Удалить: ${variable.label}`}
              title={
                variable.usedBy.length
                  ? 'Сначала замените использующие плейсхолдер шаблоны'
                  : undefined
              }
            >
              Удалить
            </Button>
          </Popconfirm>
        )}
      </Space>
    );
  const name = (variable: Variable) => (
    <div className="contract-setting-name">
      <Typography.Text strong>{variable.label}</Typography.Text>
      <VariableSource variable={variable} />
      <VariableUsage variable={variable} templates={templates} />
    </div>
  );
  return (
    <>
      <Typography.Paragraph type="secondary">
        Скопируйте плейсхолдер в DOCX, чтобы подставить его значение в договор.
        Данные заказа и покупателя заполняются автоматически. Реквизиты компании
        и свои общие значения можно редактировать. Имена системных плейсхолдеров
        изменить нельзя.
      </Typography.Paragraph>
      <div className="contract-settings-toolbar">
        <Select
          aria-label="Группа плейсхолдеров"
          value={group}
          style={{ minWidth: 240, maxWidth: '100%' }}
          options={[
            { value: 'all', label: 'Все плейсхолдеры' },
            { value: 'automatic', label: 'Автоматические значения' },
            { value: 'company', label: 'Реквизиты компании' },
            { value: 'custom', label: 'Свои плейсхолдеры' },
          ]}
          onChange={(value) => {
            setGroup(value);
            setPage(1);
          }}
        />
        <Button type="primary" onClick={() => setEditor('new')}>
          Добавить плейсхолдер
        </Button>
      </div>
      <Input
        className="contract-settings-search"
        aria-label="Поиск плейсхолдеров"
        placeholder="Название, плейсхолдер или значение"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setPage(1);
        }}
        allowClear
      />
      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          style={{ marginBottom: 16 }}
        />
      )}
      {query.isPending ? (
        <Spin aria-label="Загрузка плейсхолдеров" />
      ) : query.isError ? (
        <Alert
          type="error"
          showIcon
          message={query.error.message}
          description={
            <Button onClick={() => void query.refetch()}>
              Повторить загрузку плейсхолдеров
            </Button>
          }
        />
      ) : (
        <Table<Variable>
          className="contract-settings-table"
          rowKey="id"
          size="small"
          tableLayout="fixed"
          dataSource={variables}
          pagination={{
            pageSize,
            current: Math.min(
              page,
              Math.max(1, Math.ceil((variables?.length ?? 0) / pageSize)),
            ),
            onChange: (next) => setPage(next),
            hideOnSinglePage: true,
            showSizeChanger: false,
            showTotal: (total) =>
              `Всего плейсхолдеров: ${total.toLocaleString('ru-RU')}`,
          }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Плейсхолдеры не найдены"
              />
            ),
          }}
          columns={
            screens.md
              ? [
                  {
                    title: 'Название',
                    key: 'name',
                    width: '28%',
                    render: (_, variable) => name(variable),
                  },
                  {
                    title: 'Значение',
                    key: 'value',
                    width: '24%',
                    render: (_, variable) => (
                      <SettingValue variable={variable} />
                    ),
                  },
                  {
                    title: 'Плейсхолдер',
                    key: 'placeholder',
                    width: '30%',
                    render: (_, variable) => (
                      <PlaceholderCopy variable={variable} />
                    ),
                  },
                  {
                    title: 'Действия',
                    key: 'actions',
                    width: '18%',
                    render: (_, variable) => actions(variable),
                  },
                ]
              : [
                  {
                    title: 'Название и значение',
                    key: 'name',
                    render: (_, variable) => (
                      <div className="contract-setting-name">
                        {name(variable)}
                        <SettingValue variable={variable} />
                        <PlaceholderCopy variable={variable} />
                      </div>
                    ),
                  },
                  {
                    title: 'Действия',
                    key: 'actions',
                    width: 88,
                    render: (_, variable) => actions(variable),
                  },
                ]
          }
        />
      )}
      {sellerEditor && (
        <SellerSettingsEditor
          close={() => setSellerEditor(false)}
          templates={templates}
          variables={query.data ?? []}
        />
      )}
      {editor && (
        <VariableEditor
          variable={editor}
          close={() => setEditor(undefined)}
          templates={templates}
          variables={query.data ?? []}
        />
      )}
    </>
  );
}
