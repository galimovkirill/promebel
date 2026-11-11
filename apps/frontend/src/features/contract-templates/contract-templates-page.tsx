import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Space,
  Spin,
  Typography,
  Upload,
} from 'antd';
import { useState } from 'react';
import { api, ApiError, downloadApiFile } from '../../api/client';
import type { components } from '../../api/schema';

type ContractTemplate = components['schemas']['ContractTemplateDto'];

function TemplateCard({ template }: { template: ContractTemplate }) {
  const { message } = App.useApp();
  const [busy, setBusy] = useState<'download' | 'upload'>();
  const [error, setError] = useState<string>();
  const path = `/contract-templates/${template.id}/content`;

  async function download() {
    setBusy('download');
    setError(undefined);
    try {
      await downloadApiFile(path, template.filename);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(undefined);
    }
  }

  async function upload(file: File) {
    setError(undefined);
    if (
      !/\.docx$/i.test(file.name) ||
      file.size === 0 ||
      file.size > 5 * 1024 * 1024
    ) {
      setError('Выберите файл DOCX размером до 5 МБ.');
      return;
    }
    setBusy('upload');
    try {
      const body = new FormData();
      body.append('file', file);
      await api<void>(path, { method: 'PUT', body });
      message.success('Шаблон договора загружен.');
    } catch (error) {
      setError(
        error instanceof ApiError && error.statusCode === 413
          ? 'Файл слишком большой. Максимальный размер — 5 МБ.'
          : (error as Error).message,
      );
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <Card>
      <Typography.Title level={2} style={{ fontSize: 18, marginTop: 0 }}>
        {template.name}
      </Typography.Title>
      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          style={{ marginBottom: 16 }}
        />
      )}
      <Space wrap>
        <Button
          onClick={() => void download()}
          loading={busy === 'download'}
          disabled={!!busy}
          aria-label={`Скачать: ${template.name}`}
        >
          Скачать шаблон
        </Button>
        <Upload
          accept=".docx"
          showUploadList={false}
          disabled={!!busy}
          beforeUpload={(file) => {
            void upload(file);
            return false;
          }}
        >
          <Button
            loading={busy === 'upload'}
            disabled={!!busy}
            aria-label={`Загрузить: ${template.name}`}
          >
            Загрузить шаблон
          </Button>
        </Upload>
      </Space>
    </Card>
  );
}

export function ContractTemplatesPage() {
  const query = useQuery({
    queryKey: ['contract-templates'],
    queryFn: () => api<ContractTemplate[]>('/contract-templates'),
    retry: false,
  });
  return (
    <section className="settings-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">УПРАВЛЕНИЕ ФАБРИКОЙ</span>
          <Typography.Title level={1}>Шаблоны договоров</Typography.Title>
          <Typography.Paragraph type="secondary">
            Скачайте шаблон, внесите изменения и загрузите файл DOCX размером до
            5 МБ. Сохраняйте названия переменных в двойных фигурных скобках.
          </Typography.Paragraph>
          <Typography.Paragraph type="secondary">
            Загрузка заменяет шаблон для будущих документов. Уже сформированные
            PDF сохраняются. Новый вид договора добавляется разработчиком в
            коде.
          </Typography.Paragraph>
        </div>
      </div>
      {query.isPending ? (
        <Spin aria-label="Загрузка шаблонов" />
      ) : query.isError ? (
        <Alert
          type="error"
          showIcon
          message={query.error.message}
          description={
            <Button onClick={() => void query.refetch()}>
              Повторить загрузку
            </Button>
          }
        />
      ) : (
        <div style={{ display: 'grid', gap: 16 }}>
          {query.data.map((template) => (
            <TemplateCard key={template.id} template={template} />
          ))}
        </div>
      )}
    </section>
  );
}
