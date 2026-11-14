import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { App, Button, Popover, Tag, Typography } from 'antd';
import { api } from '../../api/client';
import type { components } from '../../api/schema';

export type ContractVariable = components['schemas']['ContractVariableDto'];
export type ContractTemplate = components['schemas']['ContractTemplateDto'];
export const variableQueryKey = ['contract-template-variables'];
export const isSellerVariable = (variable: ContractVariable) =>
  variable.source === 'factory' && variable.key.startsWith('seller_');
export const isEditableVariable = (variable: ContractVariable) =>
  variable.source === 'custom' || isSellerVariable(variable);
export function VariableSource({ variable }: { variable: ContractVariable }) {
  const label = isSellerVariable(variable)
    ? 'Общее значение · системный'
    : variable.source === 'custom'
      ? 'Общее значение'
      : variable.source === 'factory'
        ? 'Настройка фабрики'
        : variable.key.startsWith('customer_')
          ? 'Из данных покупателя'
          : variable.key.startsWith('seller_')
            ? 'Реквизиты продавца'
            : 'Из данных договора';
  return <Tag className="contract-variable-source">{label}</Tag>;
}
export function useContractVariables(enabled = true) {
  return useQuery({
    queryKey: variableQueryKey,
    queryFn: () => api<ContractVariable[]>('/contract-templates/variables'),
    retry: false,
    enabled,
  });
}
export function normalizeVariableInput(
  type: ContractVariable['type'],
  input: string,
) {
  const value = input.trim().replace(/\r\n?/g, '\n');
  if (type !== 'number') return value;
  const decimal = value.replace(',', '.');
  if (!/^-?(0|[1-9]\d{0,19})(\.\d{1,6})?$/.test(decimal)) return decimal;
  const normalized = decimal.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  return normalized === '-0' ? '0' : normalized;
}
export function variableValue(
  variable: Pick<ContractVariable, 'value' | 'type' | 'source'> & {
    key?: string;
  },
) {
  if (variable.value == null)
    return variable.source === 'builtin'
      ? variable.key?.startsWith('customer_')
        ? 'Подставляется из данных покупателя'
        : 'Подставляется из договора'
      : 'Не задано';
  if (variable.type !== 'number') return variable.value;
  // Preserve decimal strings beyond the safe integer range.
  if (!/^-?\d+(\.\d+)?$/.test(variable.value)) return variable.value;
  const [whole, fraction] = variable.value.split('.');
  const grouped =
    whole === '-0'
      ? '−0'
      : new Intl.NumberFormat('ru-RU').format(BigInt(whole));
  return fraction ? `${grouped},${fraction}` : grouped;
}
export function matchesVariable(variable: ContractVariable, search: string) {
  const normalize = (value: string) =>
    value.toLocaleLowerCase('ru-RU').replace(/\s+/g, ' ').trim();
  return normalize(
    `${variable.label} ${variable.key} ${variable.value ?? ''} ${variableValue(variable)}`,
  ).includes(normalize(search));
}
export function PlaceholderCopy({ variable }: { variable: ContractVariable }) {
  const { message } = App.useApp();
  return (
    <Button
      type="text"
      size="small"
      className="contract-placeholder-copy"
      aria-label={`Скопировать: ${variable.label}`}
      title="Скопировать плейсхолдер"
      onClick={() =>
        void navigator.clipboard.writeText(`{{${variable.key}}}`).then(
          () => message.success('Плейсхолдер скопирован.'),
          () =>
            message.error(
              'Не удалось скопировать плейсхолдер. Выделите и скопируйте его вручную.',
            ),
        )
      }
    >
      <code>{`{{${variable.key}}}`}</code>
      <svg
        width="14"
        height="14"
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
      >
        <rect x="5" y="5" width="8" height="9" rx="1" stroke="currentColor" />
        <path d="M10 5V2H2v9h3" stroke="currentColor" strokeLinejoin="round" />
      </svg>
    </Button>
  );
}
export function VariableUsage({
  variable,
  templates,
}: {
  variable: ContractVariable;
  templates: ContractTemplate[];
}) {
  const [open, setOpen] = useState(false);
  if (!variable.usedBy.length)
    return (
      <Typography.Text type="secondary" className="contract-variable-unused">
        Пока не используется
      </Typography.Text>
    );
  return (
    <Popover
      trigger="click"
      open={open}
      onOpenChange={setOpen}
      title={
        <div className="contract-variable-usage-header">
          <span>Используется в шаблонах</span>
          <Button
            type="text"
            size="small"
            aria-label={`Закрыть использование: ${variable.label}`}
            onClick={() => setOpen(false)}
          >
            ×
          </Button>
        </div>
      }
      content={
        <div>
          <ul className="contract-variable-usage-list">
            {variable.usedBy.map((id) => (
              <li key={id}>
                {templates.find((item) => item.id === id)?.name ?? id}
              </li>
            ))}
          </ul>
          {variable.source === 'custom' && (
            <Typography.Paragraph
              type="secondary"
              className="contract-variable-usage-hint"
            >
              Удаление доступно после замены всех использующих плейсхолдер
              шаблонов.
            </Typography.Paragraph>
          )}
        </div>
      }
    >
      <Button
        type="link"
        size="small"
        className="contract-variable-usage"
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false);
        }}
        aria-label={`Использование: ${variable.label}`}
      >
        Используется: {variable.usedBy.length.toLocaleString('ru-RU')}{' '}
        {new Intl.PluralRules('ru-RU').select(variable.usedBy.length) === 'one'
          ? 'шаблон'
          : new Intl.PluralRules('ru-RU').select(variable.usedBy.length) ===
              'few'
            ? 'шаблона'
            : 'шаблонов'}
      </Button>
    </Popover>
  );
}
export function SettingValue({ variable }: { variable: ContractVariable }) {
  const value = variableValue(variable);
  const [open, setOpen] = useState(false);
  if (value.length <= 80 && !value.includes('\n'))
    return <span className="contract-setting-value">{value}</span>;
  return (
    <Popover
      trigger="click"
      open={open}
      onOpenChange={setOpen}
      title={
        <div className="contract-variable-usage-header">
          <span>{variable.label}</span>
          <Button
            type="text"
            size="small"
            aria-label={`Закрыть значение: ${variable.label}`}
            onClick={() => setOpen(false)}
          >
            ×
          </Button>
        </div>
      }
      content={<div className="contract-variable-full-value">{value}</div>}
    >
      <button
        type="button"
        className="contract-setting-value contract-setting-value-button"
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false);
        }}
        aria-label={`Показать значение: ${variable.label}`}
      >
        {value}
      </button>
    </Popover>
  );
}
