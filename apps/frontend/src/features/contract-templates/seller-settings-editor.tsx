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
    label: 'Юридическое наименование продавца',
    placeholder: 'Например, ООО «Мебельная фабрика»',
    message: 'Укажите юридическое наименование продавца.',
  },
  {
    name: 'sellerDirectorName',
    label: 'ФИО генерального директора',
    placeholder: 'Например, Иванов Иван Иванович',
    message: 'Укажите ФИО генерального директора.',
  },
] as const;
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
  function review(
    values: Pick<FactorySettings, 'sellerLegalName' | 'sellerDirectorName'>,
  ) {
    const changes = fields
      .filter((field) => values[field.name].trim() !== settings[field.name])
      .map((field) => ({
        label: field.label,
        before: settings[field.name],
        after: values[field.name].trim(),
      }));
    const keys: string[] = changes.map((change) =>
      change.label === fields[0].label
        ? 'seller_legal_name'
        : 'seller_director_name',
    );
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
  async function save(
    values: Pick<FactorySettings, 'sellerLegalName' | 'sellerDirectorName'>,
  ) {
    setSaving(true);
    setBusy(true);
    setError(undefined);
    try {
      const updated = await api<FactorySettings>('/factory-settings/seller', {
        method: 'PATCH',
        body: JSON.stringify({
          sellerLegalName: values.sellerLegalName.trim(),
          sellerDirectorName: values.sellerDirectorName.trim(),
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
    <>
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
        Используются в плейсхолдерах {'{{seller_legal_name}}'} и{' '}
        {'{{seller_director_name}}'}. Изменения действуют для будущих
        документов.
      </Typography.Paragraph>
      <Form
        layout="vertical"
        requiredMark={false}
        initialValues={settings}
        onFinish={review}
        onValuesChange={() => onDirty(true)}
        disabled={saving || reloading}
      >
        {fields.map(({ name, label, placeholder, message }) => (
          <Form.Item
            key={name}
            name={name}
            label={label}
            rules={[
              { required: true, whitespace: true, message },
              { max: 255, message: 'Введите не более 255 символов.' },
            ]}
          >
            <Input
              placeholder={placeholder}
              maxLength={255}
              autoComplete="off"
            />
          </Form.Item>
        ))}
        <Space wrap>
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
    </>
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
      onCancel={() => !busy && discard()}
      closable={{ 'aria-label': 'Закрыть', disabled: busy }}
      maskClosable={!busy}
      keyboard={!busy}
      style={{ top: 24 }}
      styles={{
        body: { maxHeight: 'calc(100dvh - 160px)', overflowY: 'auto' },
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
