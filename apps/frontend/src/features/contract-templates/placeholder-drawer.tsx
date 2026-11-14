import {
  Alert,
  Button,
  Collapse,
  Drawer,
  Empty,
  Input,
  Space,
  Spin,
  Tabs,
  Typography,
} from 'antd';
import { useState } from 'react';
import {
  PlaceholderCopy,
  VariableUsage,
  VariableSource,
  isEditableVariable,
  useContractVariables,
  variableValue,
  matchesVariable,
} from './contract-variables';
import type { ContractTemplate, ContractVariable } from './contract-variables';
import './contract-variables.css';

const groups = [
  { key: 'contract', label: 'Договор' },
  { key: 'customer', label: 'Покупатель' },
  { key: 'seller', label: 'Продавец' },
  { key: 'payments', label: 'Оплата' },
  { key: 'product', label: 'Товар и доставка' },
  { key: 'custom', label: 'Общие плейсхолдеры' },
];
function variableGroup(variable: ContractVariable) {
  if (variable.source === 'custom') return 'custom';
  if (variable.key.startsWith('customer_')) return 'customer';
  if (variable.key.startsWith('seller_')) return 'seller';
  if (variable.key.startsWith('mattress_') || variable.key === 'floor')
    return 'product';
  if (
    variable.key.startsWith('factory_') ||
    variable.key.startsWith('installment_') ||
    [
      'prepayment',
      'prepayment_percent',
      'balance',
      'total_amount',
      'delivery_amount',
      'assembly_amount',
    ].includes(variable.key)
  )
    return 'payments';
  return 'contract';
}
const examples: Record<string, string> = {
  contract_number: 'НШ2801',
  base_contract_number: 'НШ2801',
  furniture_contract_number: 'НШ2801',
  contract_date: '15 января 2026 г.',
  production_days: '25',
  total_amount: '100 000,00',
  prepayment: '50 000,00',
  prepayment_percent: '50',
  balance: '50 000,00',
  delivery_amount: '1 000,00',
  assembly_amount: '5 000,00',
  floor: '2',
  customer_display_name: 'Тестовый покупатель',
  customer_full_name: 'Иванов Иван Иванович',
  customer_passport_number: '00 00 000000',
  customer_passport_issued_by: 'Тестовое подразделение',
  customer_phone_number: '+7 (999) 000-00-00',
  customer_email: 'buyer@example.test',
  customer_address: 'Тестовый город, ул. Примерная, д. 1',
  customer_legal_name: 'ООО «Тестовый покупатель»',
  customer_inn: '0000000000',
  customer_kpp: '000000000',
  customer_ogrn: '0000000000000',
  customer_bik: '000000000',
  customer_settlement_account: '00000000000000000000',
  customer_bank_name: 'Тестовый банк',
  customer_director_name: 'Тестовый Директор',
  seller_inn_kpp: 'ИНН / КПП продавца',
  seller_ogrn: 'ОГРН продавца',
  seller_bik: 'БИК продавца',
  seller_correspondent_account: 'Корреспондентский счёт',
  seller_settlement_account: 'Расчётный счёт',
  seller_bank_name: 'Банк продавца',
  seller_legal_address: 'Юридический адрес продавца',
  seller_phone_numbers: '+7 (999) 000-00-00',
  mattress_series: 'Тестовая серия / Тестовая модель',
  mattress_size: '1600 × 2000 мм',
  mattress_cover: 'Тестовый чехол',
  mattress_quantity: '1',
  mattress_unit_price: '100 000,00',
  installment_period: '4',
  installment_amount: '50 000,00',
  installment_monthly_payment: '12 500,00',
  installment_schedule:
    '1 платёж — 12 500,00 рублей. Далее — по графику договора.',
};

function PlaceholderRow({
  variable,
  templates,
}: {
  variable: ContractVariable;
  templates: ContractTemplate[];
}) {
  return (
    <div className="contract-placeholder-row">
      <details className="contract-placeholder-details">
        <summary>{variable.label}</summary>
        <div className="contract-placeholder-description">
          <Typography.Paragraph type="secondary">
            {isEditableVariable(variable)
              ? 'Общее значение. Редактируется на вкладке «Общие плейсхолдеры».'
              : variable.source === 'factory'
                ? 'Текущая настройка фабрики. Может отличаться от условий конкретного заказа. Для согласованных сумм используйте данные договора.'
                : 'Заполняется из данных договора при формировании PDF.'}
          </Typography.Paragraph>
          <Typography.Paragraph className="contract-variable-example">
            {variable.value == null && variable.source === 'builtin'
              ? `Пример: ${examples[variable.key] ?? 'Заполняется автоматически'}`
              : `Значение: ${variableValue(variable)}`}
          </Typography.Paragraph>
          <VariableUsage variable={variable} templates={templates} />
        </div>
      </details>
      <div className="contract-setting-name">
        <VariableSource variable={variable} />
        <PlaceholderCopy variable={variable} />
      </div>
    </div>
  );
}

export function PlaceholderDrawer({
  template,
  templates,
  close,
}: {
  template: ContractTemplate;
  templates: ContractTemplate[];
  close: () => void;
}) {
  const query = useContractVariables();
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState('used');
  const [expanded, setExpanded] = useState<string[]>([]);
  const available =
    query.data?.filter((variable) =>
      variable.availableIn.includes(template.id),
    ) ?? [];
  const used = available.filter((variable) =>
    variable.usedBy.includes(template.id),
  );
  const visible = (mode === 'used' ? used : available).filter((variable) =>
    matchesVariable(variable, search),
  );
  return (
    <Drawer
      open
      width="min(860px, 100vw)"
      title="Плейсхолдеры договора"
      onClose={close}
      closable={{ 'aria-label': 'Закрыть плейсхолдеры' }}
      className="contract-placeholder-drawer"
      destroyOnHidden
    >
      <Typography.Title
        level={2}
        className="contract-placeholder-template-name"
      >
        {template.name}
      </Typography.Title>
      <Typography.Paragraph type="secondary">
        Нажмите на плейсхолдер, чтобы скопировать его в DOCX. Название
        раскрывает пояснение и пример.
      </Typography.Paragraph>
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
        <>
          <Input
            aria-label="Поиск плейсхолдеров"
            placeholder="Название, плейсхолдер или значение"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            allowClear
          />
          <Tabs
            activeKey={mode}
            onChange={setMode}
            items={[
              {
                key: 'used',
                label: `В шаблоне · ${used.length.toLocaleString('ru-RU')}`,
              },
              {
                key: 'all',
                label: `Все доступные · ${available.length.toLocaleString('ru-RU')}`,
              },
            ]}
          />
          <Typography.Paragraph type="secondary">
            {mode === 'used'
              ? 'Плейсхолдеры действующего шаблона.'
              : 'Все плейсхолдеры, доступные для этого вида договора.'}
            {search.trim() &&
              ` Найдено: ${visible.length.toLocaleString('ru-RU')}.`}
          </Typography.Paragraph>
          {visible.length ? (
            <Collapse
              activeKey={
                search.trim() ? groups.map((group) => group.key) : expanded
              }
              onChange={(keys) =>
                setExpanded(Array.isArray(keys) ? keys : [keys])
              }
              ghost
              items={groups.flatMap((group) => {
                const entries = visible.filter(
                  (variable) => variableGroup(variable) === group.key,
                );
                return entries.length
                  ? [
                      {
                        key: group.key,
                        label: (
                          <Space>
                            <Typography.Text strong>
                              {group.label}
                            </Typography.Text>
                            <Typography.Text type="secondary">
                              {entries.length.toLocaleString('ru-RU')}
                            </Typography.Text>
                          </Space>
                        ),
                        children: entries.map((variable) => (
                          <PlaceholderRow
                            key={variable.id}
                            variable={variable}
                            templates={templates}
                          />
                        )),
                      },
                    ]
                  : [];
              })}
            />
          ) : (
            <Empty
              description={
                search
                  ? 'Плейсхолдеры не найдены'
                  : mode === 'used'
                    ? 'В этом шаблоне пока нет плейсхолдеров'
                    : 'Нет доступных плейсхолдеров'
              }
            >
              {mode === 'used' && (
                <Button onClick={() => setMode('all')}>
                  {search
                    ? 'Искать среди всех доступных'
                    : 'Показать все доступные'}
                </Button>
              )}
            </Empty>
          )}
        </>
      )}
    </Drawer>
  );
}
