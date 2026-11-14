import { useInfiniteQuery } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Drawer,
  Empty,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useRef, useState } from 'react';
import { api, downloadApiFile } from '../../api/client';
import type { components } from '../../api/schema';
import type { ContractTemplate } from './contract-variables';
import { PlaceholderErrorHelp } from './placeholder-error-help';

type Candidate = components['schemas']['TemplateCandidateDto'];
type History = components['schemas']['TemplateHistoryDto'];
export const templateHistoryKey = (id: string) => [
  'contract-template-history',
  id,
];
const date = (value: string) =>
  new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Europe/Moscow',
  }).format(new Date(value));

export function TemplateHistory({
  template,
  close,
  hasDraft,
  onRestore,
  templates,
  onOpenGlobals,
  onOpenPlaceholders,
}: {
  template: ContractTemplate;
  close: () => void;
  hasDraft: boolean;
  onRestore: (candidate: Candidate) => void;
  templates: ContractTemplate[];
  onOpenGlobals: () => void;
  onOpenPlaceholders: () => void;
}) {
  const { modal } = App.useApp();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);
  const path = `/contract-templates/${template.id}`;
  const query = useInfiniteQuery({
    queryKey: templateHistoryKey(template.id),
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) =>
      api<History>(
        `${path}/revisions${pageParam !== undefined ? `?beforeVersion=${pageParam}` : ''}`,
      ),
    getNextPageParam: (last) => last.nextBeforeVersion ?? undefined,
    retry: false,
  });
  async function run(name: string, action: () => Promise<void>) {
    setBusy(name);
    setError(undefined);
    try {
      await action();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(undefined);
    }
  }
  return (
    <Drawer
      open
      width="min(760px, 100vw)"
      title="История версий шаблона"
      onClose={() => !busy && close()}
      closable={{ 'aria-label': 'Закрыть историю', disabled: !!busy }}
      maskClosable={!busy}
      keyboard={!busy}
    >
      <Typography.Title level={2} style={{ fontSize: 20, marginTop: 0 }}>
        {template.name}
      </Typography.Title>
      <Typography.Paragraph type="secondary">
        Восстановление создаёт черновик для проверки. Действующий шаблон и
        сохранённые PDF не меняются до публикации новой версии.
      </Typography.Paragraph>
      {error && (
        <div ref={errorRef}>
          <Alert
            type="error"
            showIcon
            message={error}
            description="Действующий шаблон не изменён. Если старый файл содержит удалённые плейсхолдеры, скачайте DOCX и исправьте их перед загрузкой."
          />
          <PlaceholderErrorHelp
            error={error}
            template={template}
            templates={templates}
            onOpenGlobals={onOpenGlobals}
            onOpenPlaceholders={onOpenPlaceholders}
          />
        </div>
      )}
      {query.isPending ? (
        <Spin aria-label="Загрузка истории версий" />
      ) : query.isError ? (
        <Alert
          type="error"
          showIcon
          message={query.error.message}
          description={
            <Button onClick={() => void query.refetch()}>
              Повторить загрузку истории
            </Button>
          }
        />
      ) : (
        <>
          {!query.data.pages[0].items.length && (
            <Empty description="История пока пуста. Текущий шаблон будет сохранён при первой публикации новой версии." />
          )}
          {query.data.pages
            .flatMap((page) => page.items)
            .map((revision) => (
              <article
                className="contract-history-revision"
                key={revision.version}
                aria-label={`Версия ${revision.version}`}
              >
                <Space wrap>
                  <Typography.Text strong>
                    Версия {revision.version.toLocaleString('ru-RU')}
                  </Typography.Text>
                  {revision.version === query.data.pages[0].currentVersion && (
                    <Tag>Действующая</Tag>
                  )}
                  {revision.restoredFromVersion !== null && (
                    <Tag>
                      Восстановлена из версии{' '}
                      {revision.restoredFromVersion.toLocaleString('ru-RU')}
                    </Tag>
                  )}
                </Space>
                <div>
                  {revision.publishedAt
                    ? `Опубликована: ${date(revision.publishedAt)} (мск)`
                    : 'Дата публикации неизвестна'}
                </div>
                <div>Автор: {revision.publisherName ?? 'неизвестен'}</div>
                {!revision.publishedAt && (
                  <Typography.Text type="secondary">
                    Добавлена в историю: {date(revision.recordedAt)} (мск)
                  </Typography.Text>
                )}
                <div>
                  Файл:{' '}
                  {revision.originalFilename ?? 'исходное имя не сохранено'}
                </div>
                {revision.changeNote && (
                  <Typography.Paragraph className="contract-history-note">
                    {revision.changeNote}
                  </Typography.Paragraph>
                )}
                <Space wrap>
                  <Button
                    disabled={!!busy}
                    loading={busy === `download-${revision.version}`}
                    aria-label={`Скачать DOCX версии ${revision.version}`}
                    onClick={() =>
                      void run(`download-${revision.version}`, async () => {
                        await downloadApiFile(
                          `${path}/revisions/${revision.version}/content`,
                          `${template.id}-v${revision.version}.docx`,
                        );
                      })
                    }
                  >
                    Скачать DOCX
                  </Button>
                  <Button
                    disabled={
                      !!busy ||
                      revision.version === query.data.pages[0].currentVersion
                    }
                    loading={busy === `restore-${revision.version}`}
                    aria-label={`Восстановить версию ${revision.version}`}
                    onClick={() =>
                      modal.confirm({
                        title: `Восстановить версию ${revision.version}?`,
                        content: (
                          <>
                            <p>{template.name}</p>
                            <p>
                              Будет создан черновик. Общие значения
                              плейсхолдеров останутся текущими. Перед
                              публикацией потребуется проверить тестовый PDF.
                            </p>
                            {hasDraft && (
                              <p>Текущий черновик на странице будет заменён.</p>
                            )}
                          </>
                        ),
                        okText: 'Создать черновик',
                        cancelText: 'Отмена',
                        onOk: () =>
                          run(`restore-${revision.version}`, async () => {
                            const candidate = await api<Candidate>(
                              `${path}/revisions/${revision.version}/restore`,
                              { method: 'POST' },
                            );
                            onRestore(candidate);
                          }),
                      })
                    }
                  >
                    Восстановить
                  </Button>
                </Space>
              </article>
            ))}
          {query.hasNextPage && (
            <Button
              onClick={() => void query.fetchNextPage()}
              loading={query.isFetchingNextPage}
              disabled={!!busy}
            >
              Показать более ранние версии
            </Button>
          )}
        </>
      )}
    </Drawer>
  );
}
