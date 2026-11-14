import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Form,
  Input,
  Modal,
  Space,
  Spin,
  Typography,
} from 'antd';
import { useState } from 'react';
import { api } from '../../api/client';
import type { ApiError } from '../../api/client';
import type { FactorySettings } from '../../api/types';
import { queryKeys } from '../../api/query-keys';
import type { ContractTemplate, ContractVariable } from './contract-variables';
import { ImpactSummary, useDiscardChanges } from './document-safety';

const fields = [
  {
    name: 'sellerLegalName',
    key: 'seller_legal_name',
    required: true,
    maxLength: 255,
    label: 'Юридическое наименование продавца',
    placeholder: 'Например, ООО «Мебельная фабрика»',
    message: 'Укажите юридическое наименование продавца.',
  },
  {
    name: 'sellerDirectorName',
    key: 'seller_director_name',
    required: true,
    maxLength: 255,
    label: 'ФИО генерального директора',
    placeholder: 'Например, Иванов Иван Иванович',
    message: 'Укажите ФИО генерального директора.',
  },
  {
    name: 'sellerInnKpp',
    key: 'seller_inn_kpp',
    label: 'ИНН и КПП продавца',
    placeholder: '',
    message: '',
    required: false,
    maxLength: 255,
  },
  {
    name: 'sellerOgrn',
    key: 'seller_ogrn',
    label: 'ОГРН продавца',
    placeholder: '',
    message: '',
    required: false,
    maxLength: 255,
  },
  {
    name: 'sellerBik',
    key: 'seller_bik',
    label: 'БИК продавца',
    placeholder: '',
    message: '',
    required: false,
    maxLength: 255,
  },
  {
    name: 'sellerCorrespondentAccount',
    key: 'seller_correspondent_account',
    label: 'Корреспондентский счёт продавца',
    placeholder: '',
    message: '',
    required: false,
    maxLength: 255,
  },
  {
    name: 'sellerSettlementAccount',
    key: 'seller_settlement_account',
    label: 'Расчётный счёт продавца',
    placeholder: '',
    message: '',
    required: false,
    maxLength: 255,
  },
  {
    name: 'sellerBankName',
    key: 'seller_bank_name',
    label: 'Банк продавца',
    placeholder: '',
    message: '',
    required: false,
    maxLength: 255,
  },
  {
    name: 'sellerLegalAddress',
    key: 'seller_legal_address',
    label: 'Юридический адрес продавца',
    placeholder: '',
    message: '',
    required: false,
    maxLength: 1000,
  },
  {
    name: 'sellerPhoneNumbers',
    key: 'seller_phone_numbers',
    label: 'Телефоны продавца',
    placeholder: '',
    message: '',
    required: false,
    maxLength: 255,
  },
] as const;
type SellerValues = Record<(typeof fields)[number]['name'], string>;
const sellerSettingsKey = ['contract-seller-settings'];

function SellerForm({
  settings,
  close,
  reload,
  setBusy,
  templates,
  variables,
  cancel,
  onDirty,
}: {
  settings: FactorySettings;
  close: () => void;
  reload: () => Promise<unknown>;
  setBusy: (busy: boolean) => void;
  templates: ContractTemplate[];
  variables: ContractVariable[];
  cancel: () => void;
  onDirty: (dirty: boolean) => void;
}) {
  const cache = useQueryClient();
  const { message, modal } = App.useApp();
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [error, setError] = useState<ApiError>();
  function review(values: SellerValues) {
    const changes = fields
      .filter(
        (field) => values[field.name].trim() !== (settings[field.name] ?? ''),
      )
      .map((field) => ({
        label: field.label,
        before: settings[field.name] ?? 'Не задано',
        after: values[field.name].trim(),
      }));
    const keys: string[] = fields
      .filter(
        (field) => values[field.name].trim() !== (settings[field.name] ?? ''),
      )
      .map((field) => field.key);
    const templateIds = [
      ...new Set(
        variables
          .filter((variable) => keys.includes(variable.key))
          .flatMap((variable) => variable.usedBy),
      ),
    ];
    if (changes.length && templateIds.length)
      modal.confirm({
        title: 'Изменить реквизиты для новых документов?',
        width: 600,
        content: (
          <ImpactSummary
            changes={changes}
            templateIds={templateIds}
            templates={templates}
          />
        ),
        okText: 'Сохранить для новых документов',
        cancelText: 'Вернуться к редактированию',
        onOk: () => save(values),
      });
    else void save(values);
  }
  async function save(values: SellerValues) {
    setSaving(true);
    setBusy(true);
    setError(undefined);
    try {
      const updated = await api<FactorySettings>('/factory-settings/seller', {
        method: 'PATCH',
        body: JSON.stringify({
          ...Object.fromEntries(
            fields.map((field) => [
              field.name,
              values[field.name].trim() || null,
            ]),
          ),
          version: settings.version,
        }),
      });
      cache.setQueryData(queryKeys.factorySettings.all, updated);
      await cache.invalidateQueries({
        queryKey: ['contract-template-variables'],
      });
      message.success('Реквизиты продавца сохранены.');
      close();
    } catch (error) {
      setError(error as ApiError);
    } finally {
      setSaving(false);
      setBusy(false);
    }
  }
  async function reloadSettings() {
    setReloading(true);
    setBusy(true);
    try {
      await reload();
    } finally {
      setReloading(false);
      setBusy(false);
    }
  }
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        maxHeight: 'calc(100dvh - 160px)',
      }}
    >
      {error && (
        <Alert
          type="error"
          showIcon
          message={
            error.statusCode === 409
              ? 'Реквизиты уже изменены другим администратором. Загрузите актуальные реквизиты перед сохранением.'
              : error.message
          }
          style={{ marginBottom: 16 }}
          description={
            error.statusCode === 409 ? (
              <Button onClick={() => void reloadSettings()} loading={reloading}>
                Загрузить актуальные реквизиты
              </Button>
            ) : undefined
          }
        />
      )}
      <Typography.Paragraph type="secondary">
        Общие реквизиты компании для договоров. Изменения действуют только для
        новых PDF. Уже скачанные документы сохраняются.
      </Typography.Paragraph>
      <Form
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: '1 1 auto',
          minHeight: 0,
        }}
        layout="vertical"
        requiredMark={false}
        initialValues={Object.fromEntries(
          fields.map((field) => [field.name, settings[field.name] ?? '']),
        )}
        onFinish={review}
        onValuesChange={() => onDirty(true)}
        disabled={saving || reloading}
      >
        <div style={{ overflowY: 'auto', minHeight: 0, paddingRight: 8 }}>
          {fields.map(
            ({ name, label, placeholder, message, required, maxLength }) => (
              <Form.Item
                key={name}
                name={name}
                label={label}
                rules={[
                  { required, whitespace: required, message },
                  {
                    max: maxLength,
                    message: `Введите не более ${maxLength.toLocaleString('ru-RU')} символов.`,
                  },
                ]}
              >
                <Input
                  placeholder={placeholder}
                  maxLength={maxLength}
                  autoComplete="off"
                />
              </Form.Item>
            ),
          )}
        </div>
        <Space wrap style={{ flexShrink: 0, paddingTop: 16 }}>
          <Button
            htmlType="submit"
            type="primary"
            loading={saving}
            disabled={error?.statusCode === 409}
          >
            Сохранить реквизиты
          </Button>
          <Button onClick={cancel} disabled={saving || reloading}>
            Отмена
          </Button>
        </Space>
      </Form>
    </div>
  );
}

export function SellerSettingsEditor({
  close,
  templates,
  variables,
}: {
  close: () => void;
  templates: ContractTemplate[];
  variables: ContractVariable[];
}) {
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const discard = useDiscardChanges(dirty, close);
  const query = useQuery({
    queryKey: sellerSettingsKey,
    queryFn: () => api<FactorySettings>('/factory-settings'),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return (
    <Modal
      open
      title="Реквизиты продавца"
      width={720}
      onCancel={() => !busy && discard()}
      closable={{ 'aria-label': 'Закрыть', disabled: busy }}
      maskClosable={!busy}
      keyboard={!busy}
      style={{ top: 24 }}
      styles={{
        body: { maxHeight: 'calc(100dvh - 160px)', overflow: 'hidden' },
      }}
      footer={null}
      destroyOnHidden
    >
      {query.isPending ? (
        <Spin aria-label="Загрузка реквизитов продавца" />
      ) : query.isError ? (
        <Alert
          type="error"
          showIcon
          message={query.error.message}
          description={
            <Button onClick={() => void query.refetch()}>
              Повторить загрузку реквизитов
            </Button>
          }
        />
      ) : (
        <SellerForm
          key={query.data.version}
          settings={query.data}
          reload={() => query.refetch()}
          close={close}
          setBusy={setBusy}
          cancel={discard}
          onDirty={setDirty}
          templates={templates}
          variables={variables}
        />
      )}
    </Modal>
  );
}
