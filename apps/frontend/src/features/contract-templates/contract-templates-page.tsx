import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useGetIdentity } from '@refinedev/core';
import {
  Alert,
  App,
  Button,
  Card,
  Space,
  Spin,
  Tabs,
  Typography,
  Upload,
} from 'antd';
import { useEffect, useState } from 'react';
import { api, ApiError, downloadApiFile } from '../../api/client';
import type { components } from '../../api/schema';
import type { User } from '../../api/types';
import { VariableCatalog } from './variable-catalog';
import { variableQueryKey } from './contract-variables';
import { PlaceholderDrawer } from './placeholder-drawer';
import { TemplateReview } from './template-review';
import { TemplateHistory, templateHistoryKey } from './template-history';
import { PlaceholderErrorHelp } from './placeholder-error-help';

type ContractTemplate = components['schemas']['ContractTemplateDto'];
type Candidate = components['schemas']['TemplateCandidateDto'];
const templatesKey = ['contract-templates'];
type Draft = { candidate: Candidate; filename: string; changeNote?: string };
function restoreDraft(key: string, templateId: string): Draft | undefined {
  try {
    const stored = JSON.parse(
      sessionStorage.getItem(key) ?? 'null',
    ) as Draft | null;
    if (
      stored &&
      typeof stored.filename === 'string' &&
      stored.candidate?.templateId === templateId &&
      typeof stored.candidate.id === 'string' &&
      Array.isArray(stored.candidate.variables) &&
      stored.candidate.variables.every((key) => typeof key === 'string') &&
      Date.parse(stored.candidate.expiresAt) > Date.now()
    )
      return stored;
    sessionStorage.removeItem(key);
  } catch {
    /* Storage may be unavailable; the server remains authoritative. */
  }
}

function TemplateCard({
  template,
  templates,
  userId,
  onOpenGlobals,
}: {
  template: ContractTemplate;
  templates: ContractTemplate[];
  userId: string;
  onOpenGlobals: () => void;
}) {
  const { message, modal } = App.useApp();
  const cache = useQueryClient();
  const [busy, setBusy] = useState<string>();
  const [placeholdersOpen, setPlaceholdersOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [error, setError] = useState<string>();
  const storageKey = `contract-template-draft:${userId}:${template.id}`;
  const [restored] = useState(() => restoreDraft(storageKey, template.id));
  const [candidate, setCandidate] = useState<Candidate | undefined>(
    restored?.candidate,
  );
  const [filename, setFilename] = useState(restored?.filename ?? '');
  const [changeNote, setChangeNote] = useState(
    typeof restored?.changeNote === 'string' ? restored.changeNote : '',
  );
  const [previewDownloaded, setPreviewDownloaded] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>();
  const path = `/contract-templates/${template.id}`;
  useEffect(() => {
    try {
      if (candidate)
        sessionStorage.setItem(
          storageKey,
          JSON.stringify({ candidate, filename, changeNote }),
        );
      else sessionStorage.removeItem(storageKey);
    } catch {
      /* Draft review remains available without browser storage. */
    }
  }, [candidate, filename, storageKey, changeNote]);
  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );
  function resetPreview() {
    setPreviewDownloaded(false);
    setReviewed(false);
    setPreviewUrl(undefined);
  }

  async function action(name: string, run: () => Promise<void>) {
    setBusy(name);
    setError(undefined);
    try {
      await run();
    } catch (error) {
      if (error instanceof ApiError && [404, 409].includes(error.statusCode))
        resetPreview();
      setError(
        error instanceof ApiError && error.statusCode === 413
          ? 'Файл слишком большой. Максимальный размер — 5 МБ.'
          : (error as Error).message,
      );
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
    await action('upload', async () => {
      const body = new FormData();
      body.append('file', file);
      const prepared = await api<Candidate>(`${path}/content`, {
        method: 'PUT',
        body,
      });
      setCandidate(prepared);
      setFilename(file.name);
      setChangeNote('');
      resetPreview();
    });
  }

  async function preview() {
    if (!candidate) return;
    resetPreview();
    await action('preview', async () => {
      const preview = await api<Candidate>(
        `${path}/candidates/${candidate.id}/preview`,
        { method: 'POST' },
      );
      setCandidate(preview);
      let response: Response;
      try {
        response = await fetch(
          `/api/v1${path}/candidates/${candidate.id}/preview`,
          { credentials: 'same-origin' },
        );
      } catch {
        throw new Error(
          'Нет связи с сервером. Повторите загрузку тестового PDF.',
        );
      }
      if (!response.ok)
        throw new ApiError(
          response.status,
          'Не удалось скачать тестовый PDF. Сформируйте его повторно.',
        );
      const url = URL.createObjectURL(await response.blob());
      setPreviewUrl(url);
      const link = document.createElement('a');
      link.href = url;
      link.download = `test-${template.id}.pdf`;
      document.body.append(link);
      link.click();
      link.remove();
      setPreviewDownloaded(true);
    });
  }

  async function activate() {
    if (!candidate || !previewDownloaded || !reviewed) return;
    await action('activate', async () => {
      await api<void>(`${path}/candidates/${candidate.id}/activate`, {
        method: 'POST',
        body: JSON.stringify({ changeNote }),
      });
      setCandidate(undefined);
      resetPreview();
      await Promise.all([
        cache.invalidateQueries({ queryKey: templatesKey }),
        cache.invalidateQueries({ queryKey: variableQueryKey }),
        cache.invalidateQueries({ queryKey: templateHistoryKey(template.id) }),
      ]);
      message.success('Шаблон договора опубликован.');
    });
  }

  return (
    <Card>
      <Typography.Title level={2} style={{ fontSize: 18, marginTop: 0 }}>
        {template.name}
      </Typography.Title>
      <Typography.Paragraph type="secondary">
        {template.version
          ? `Действующая версия: ${template.version.toLocaleString('ru-RU')}`
          : 'Действующий шаблон'}
      </Typography.Paragraph>
      {error && (
        <>
          <Alert
            type="error"
            showIcon
            message={error}
            description={
              /^(Неизвестные переменные|Не заполнены переменные): /.test(error)
                ? undefined
                : 'Действующий шаблон не изменён. Исправьте причину ошибки и повторите действие.'
            }
            style={{ marginBottom: 16 }}
          />
          {/^(Неизвестные переменные|Не заполнены переменные): /.test(
            error,
          ) && (
            <PlaceholderErrorHelp
              error={error}
              template={template}
              templates={templates}
              onOpenGlobals={onOpenGlobals}
              onOpenPlaceholders={() => setPlaceholdersOpen(true)}
            />
          )}
        </>
      )}
      <Space wrap>
        <Button
          onClick={() =>
            void action('download', async () => {
              await downloadApiFile(`${path}/content`, template.filename);
            })
          }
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
        <Button
          aria-label={`Плейсхолдеры: ${template.name}`}
          onClick={() => setPlaceholdersOpen(true)}
        >
          Плейсхолдеры
        </Button>
        <Button
          disabled={!!busy}
          aria-label={`История: ${template.name}`}
          onClick={() => setHistoryOpen(true)}
        >
          История версий
        </Button>
      </Space>
      {placeholdersOpen && (
        <PlaceholderDrawer
          template={template}
          templates={templates}
          close={() => setPlaceholdersOpen(false)}
        />
      )}
      {historyOpen && (
        <TemplateHistory
          template={template}
          templates={templates}
          onOpenGlobals={() => {
            setHistoryOpen(false);
            onOpenGlobals();
          }}
          onOpenPlaceholders={() => {
            setHistoryOpen(false);
            setPlaceholdersOpen(true);
          }}
          close={() => setHistoryOpen(false)}
          hasDraft={!!candidate}
          onRestore={(prepared) => {
            setCandidate(prepared);
            setFilename(
              prepared.originalFilename ??
                `${template.id}-v${prepared.restoredFromVersion ?? 0}.docx`,
            );
            setChangeNote(
              `Восстановление версии ${prepared.restoredFromVersion ?? 0}`,
            );
            resetPreview();
            setError(undefined);
            setHistoryOpen(false);
          }}
        />
      )}
      {candidate && (
        <TemplateReview
          candidate={candidate}
          filename={filename}
          changeNote={changeNote}
          onChangeNote={setChangeNote}
          template={template}
          previewDownloaded={previewDownloaded}
          reviewed={reviewed}
          previewUrl={previewUrl}
          busy={busy}
          onReviewed={setReviewed}
          onPreview={() => void preview()}
          onPublish={() =>
            modal.confirm({
              title: 'Опубликовать новую версию шаблона?',
              content: (
                <>
                  <p>{template.name}</p>
                  <p>Файл: {filename}</p>
                  {changeNote.trim() && (
                    <p
                      style={{
                        whiteSpace: 'pre-wrap',
                        overflowWrap: 'anywhere',
                      }}
                    >
                      Комментарий: {changeNote}
                    </p>
                  )}
                  <p>
                    Версия: {template.version.toLocaleString('ru-RU')} →{' '}
                    {(template.version + 1).toLocaleString('ru-RU')}
                  </p>
                  <p>
                    Изменения действуют для новых документов. Сохранённые PDF
                    останутся прежними.
                  </p>
                </>
              ),
              okText: 'Опубликовать',
              cancelText: 'Вернуться к проверке',
              onOk: activate,
            })
          }
          onCancel={() =>
            modal.confirm({
              title: 'Отменить замену шаблона?',
              content:
                'Действующий шаблон останется без изменений. Чтобы продолжить позже, просто оставьте черновик на странице.',
              okText: 'Отменить замену',
              cancelText: 'Продолжить проверку',
              onOk: () => {
                setCandidate(undefined);
                resetPreview();
                setError(undefined);
              },
            })
          }
        />
      )}
    </Card>
  );
}

export function ContractTemplatesPage() {
  const [activeTab, setActiveTab] = useState('templates');
  const { data: user } = useGetIdentity<User>();
  const query = useQuery({
    queryKey: templatesKey,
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
            Добавьте плейсхолдеры в DOCX и проверьте тестовый PDF перед
            активацией. Файл — до 5 МБ.
          </Typography.Paragraph>
          <Typography.Paragraph type="secondary">
            Изменения действуют для будущих документов. Уже сформированные PDF
            сохраняются. Новый вид договора добавляется разработчиком в коде.
          </Typography.Paragraph>
        </div>
      </div>
      {query.isPending || !user ? (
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
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'templates',
              label: 'Шаблоны',
              children: (
                <div style={{ display: 'grid', gap: 16 }}>
                  {query.data.map((template) => (
                    <TemplateCard
                      key={`${user.id}:${template.id}`}
                      userId={user.id}
                      onOpenGlobals={() => setActiveTab('variables')}
                      template={template}
                      templates={query.data}
                    />
                  ))}
                </div>
              ),
            },
            {
              key: 'variables',
              label: 'Общие плейсхолдеры',
              children: <VariableCatalog templates={query.data} />,
            },
          ]}
        />
      )}
    </section>
  );
}
