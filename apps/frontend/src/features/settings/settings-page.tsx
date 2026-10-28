import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Form, Input, Space, Spin, Typography } from 'antd';
import { useState } from 'react';
import { api } from '../../api/client';
import type { ApiError } from '../../api/client';
import type { FactorySettings } from '../../api/types';
import { queryKeys } from '../../api/query-keys';
import { MoneyInput } from '../../components/money-input';

const fields = [
  { name: 'prepaymentPercent', label: 'Процент предоплаты' },
  {
    name: 'installmentPrepaymentPercent',
    label: 'Процент предоплаты при рассрочке',
  },
  { name: 'assemblyPercent', label: 'Процент стоимости сборки' },
  { name: 'liftingPercent', label: 'Процент стоимости подъёма' },
] as const;
const sellerFields = [
  {
    name: 'sellerLegalName',
    label: 'Юридическое наименование продавца',
    message: 'Укажите юридическое наименование продавца.',
    placeholder: 'Например, ООО «Мебельная фабрика»',
  },
  {
    name: 'sellerDirectorName',
    label: 'ФИО генерального директора',
    message: 'Укажите ФИО генерального директора.',
    placeholder: 'Например, Иванов Иван Иванович',
  },
] as const;
const installmentMaxValueName = 'installmentMaxValue';

function SettingsForm({
  settings,
  reload,
}: {
  settings: FactorySettings;
  reload: () => Promise<unknown>;
}) {
  const [form] = Form.useForm<Record<string, string>>();
  const { message } = App.useApp();
  const cache = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError>();
  const [reloading, setReloading] = useState(false);

  async function save(values: Record<string, string>) {
    setSaving(true);
    setError(undefined);
    try {
      const updated = await api<FactorySettings>('/factory-settings', {
        method: 'PATCH',
        body: JSON.stringify({
          ...Object.fromEntries(
            fields.map(({ name }) => [
              name,
              values[name].trim().replace(',', '.'),
            ]),
          ),
          ...Object.fromEntries(
            sellerFields.map(({ name }) => [name, values[name].trim()]),
          ),
          installmentMaxValue: values.installmentMaxValue,
          version: settings.version,
        }),
      });
      cache.setQueryData(queryKeys.factorySettings.all, updated);
      cache.setQueryData(queryKeys.factorySettings.assemblyPercent, {
        assemblyPercent: updated.assemblyPercent,
      });
      cache.setQueryData(queryKeys.factorySettings.liftingPercent, {
        liftingPercent: updated.liftingPercent,
      });
      message.success('Настройки фабрики сохранены.');
    } catch (error) {
      setError(error as ApiError);
    } finally {
      setSaving(false);
    }
  }

  async function reloadSettings() {
    setReloading(true);
    try {
      await reload();
    } finally {
      setReloading(false);
    }
  }

  return (
    <div className="settings-card">
      {error && (
        <Alert
          className="form-alert"
          type="error"
          showIcon
          message={error.message}
          description={
            error.statusCode === 409 ? (
              <Button onClick={reloadSettings} loading={reloading}>
                Загрузить актуальные настройки
              </Button>
            ) : undefined
          }
        />
      )}
      <Form
        form={form}
        layout="vertical"
        initialValues={Object.fromEntries([
          ...sellerFields.map(({ name }) => [name, settings[name]]),
          ...fields.map(({ name }) => [
            name,
            settings[name]?.replace('.', ',') ?? '',
          ]),
          [installmentMaxValueName, settings.installmentMaxValue],
        ])}
        onFinish={save}
        disabled={saving || reloading}
        requiredMark={false}
      >
        {sellerFields.map(({ name, label, message, placeholder }) => (
          <Form.Item
            key={name}
            name={name}
            label={label}
            rules={[
              { required: true, whitespace: true, message },
              {
                max: 255,
                message: 'Введите не более 255 символов.',
              },
            ]}
          >
            <Input
              maxLength={255}
              autoComplete="off"
              placeholder={placeholder}
            />
          </Form.Item>
        ))}
        {fields.map(({ name, label }) => (
          <Form.Item
            key={name}
            name={name}
            label={label}
            rules={[
              { required: true, whitespace: true, message: 'Укажите процент.' },
              {
                validator: (_, value: string) => {
                  if (!value?.trim()) return Promise.resolve();
                  return /^\d{1,3}(?:[,.]\d{1,2})?$/.test(value.trim()) &&
                    Number(value.trim().replace(',', '.')) <= 100
                    ? Promise.resolve()
                    : Promise.reject(
                        new Error(
                          'Введите процент от 0 до 100, не более двух знаков после запятой.',
                        ),
                      );
                },
              },
            ]}
          >
            <Input
              inputMode="decimal"
              suffix="%"
              autoComplete="off"
              placeholder="Например, 70"
            />
          </Form.Item>
        ))}
        <Form.Item
          name={installmentMaxValueName}
          label="Максимальная сумма рассрочки"
          rules={[
            {
              required: true,
              message: 'Укажите максимальную сумму рассрочки.',
            },
            {
              validator: async (_, value: unknown) => {
                if (
                  value != null &&
                  value !== '' &&
                  !/^\d{1,10}(\.\d{1,2})?$/.test(String(value))
                )
                  throw new Error(
                    'Введите сумму от 0 до 9 999 999 999,99 ₽ с точностью до копеек.',
                  );
              },
            },
          ]}
        >
          <MoneyInput />
        </Form.Item>
        <Space wrap>
          <Button
            type="primary"
            htmlType="submit"
            loading={saving}
            disabled={error?.statusCode === 409}
          >
            Сохранить настройки
          </Button>
        </Space>
      </Form>
      <Typography.Paragraph type="secondary" className="settings-hint">
        Допустимы значения от 0 до 100 % с точностью до двух знаков после
        запятой.
      </Typography.Paragraph>
    </div>
  );
}

export function SettingsPage() {
  const query = useQuery({
    queryKey: queryKeys.factorySettings.all,
    queryFn: () => api<FactorySettings>('/factory-settings'),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return (
    <section className="settings-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">УПРАВЛЕНИЕ ФАБРИКОЙ</span>
          <Typography.Title level={1}>Настройки фабрики</Typography.Title>
          <Typography.Paragraph type="secondary">
            Реквизиты продавца для договоров, общие проценты предоплаты, сборки
            и подъёма, а также максимальная сумма рассрочки.
          </Typography.Paragraph>
        </div>
      </div>
      {query.isPending ? (
        <Spin aria-label="Загрузка настроек" />
      ) : query.isError ? (
        <Alert
          type="error"
          showIcon
          message={query.error.message}
          description={
            <Button onClick={() => query.refetch()} loading={query.isFetching}>
              Повторить загрузку
            </Button>
          }
        />
      ) : (
        <SettingsForm
          key={query.data.version}
          settings={query.data}
          reload={() => query.refetch()}
        />
      )}
    </section>
  );
}
