import {
  Alert,
  Button,
  Checkbox,
  Collapse,
  Input,
  Space,
  Spin,
  Typography,
} from 'antd';
import type { components } from '../../api/schema';
import { useEffect, useState } from 'react';
import { useContractVariables } from './contract-variables';
import type { ContractTemplate } from './contract-variables';
import { TemplateCoverage } from './template-coverage';

type Candidate = components['schemas']['TemplateCandidateDto'];

export function TemplateReview({
  candidate,
  filename,
  template,
  previewDownloaded,
  reviewed,
  busy,
  onReviewed,
  onPreview,
  onPublish,
  onCancel,
  previewUrl,
  changeNote,
  onChangeNote,
}: {
  candidate: Candidate;
  filename: string;
  template: ContractTemplate;
  previewDownloaded: boolean;
  reviewed: boolean;
  busy: string | undefined;
  onReviewed: (reviewed: boolean) => void;
  onPreview: () => void;
  onPublish: () => void;
  onCancel: () => void;
  previewUrl?: string;
  changeNote: string;
  onChangeNote: (note: string) => void;
}) {
  const query = useContractVariables();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [expired, setExpired] = useState(
    () => Date.parse(candidate.expiresAt) <= Date.now(),
  );
  useEffect(() => {
    const remaining = Date.parse(candidate.expiresAt) - Date.now();
    setExpired(remaining <= 0);
    const timer = window.setTimeout(
      () => setExpired(true),
      Math.min(Math.max(remaining, 0), 2147483647),
    );
    return () => window.clearTimeout(timer);
  }, [candidate.expiresAt]);
  const variables = query.data ?? [];
  const current = variables
    .filter((variable) => variable.usedBy.includes(template.id))
    .map((variable) => variable.key);
  const added = candidate.variables.filter((key) => !current.includes(key));
  const removed = current.filter((key) => !candidate.variables.includes(key));
  const factory = candidate.variables.filter((key) =>
    key.startsWith('factory_'),
  );
  const label = (key: string) =>
    `${variables.find((variable) => variable.key === key)?.label ?? key} — {{${key}}}`;
  return (
    <div className="contract-template-review">
      {candidate.restoredFromVersion != null && (
        <Alert
          type="info"
          showIcon
          message={`Черновик из версии ${candidate.restoredFromVersion.toLocaleString('ru-RU')}`}
          description="Восстанавливается DOCX. Общие значения плейсхолдеров остаются текущими."
        />
      )}
      {expired && (
        <Alert
          type="warning"
          showIcon
          message="Срок действия черновика истёк"
          description="Загрузите DOCX заново и повторите проверку. Действующий шаблон не изменён."
        />
      )}
      <Alert
        type="info"
        showIcon
        message="Загружен черновик. Действующий шаблон пока не изменён."
        description={`Файл: ${filename}. Черновик доступен до ${new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Moscow' }).format(new Date(candidate.expiresAt))} (мск).`}
      />
      <Typography.Title level={3}>1. Проверьте изменения</Typography.Title>
      {query.isPending ? (
        <Spin aria-label="Проверка плейсхолдеров" />
      ) : query.isError ? (
        <Alert
          type="error"
          message="Не удалось сравнить плейсхолдеры"
          description={
            <Button onClick={() => void query.refetch()}>
              Повторить сравнение
            </Button>
          }
        />
      ) : (
        <>
          <Typography.Paragraph>
            Распознано плейсхолдеров:{' '}
            {candidate.variables.length.toLocaleString('ru-RU')}. Проверка файла
            пройдена; содержание и оформление нужно проверить в PDF.
          </Typography.Paragraph>
          {!candidate.variables.length && (
            <Alert
              type="warning"
              showIcon
              message="В файле нет плейсхолдеров"
              description="Данные договора и покупателя не будут подставляться автоматически. Убедитесь, что выбран правильный DOCX."
            />
          )}
          {!!removed.length && (
            <Alert
              type="warning"
              showIcon
              message="Из нового файла удалены плейсхолдеры"
              description={
                <>
                  <p>
                    Проверьте, что важные сведения не потеряны. Удаление может
                    быть намеренным.
                  </p>
                  <ul>
                    {removed.slice(0, 3).map((key) => (
                      <li key={key}>
                        {variables.find((variable) => variable.key === key)
                          ?.label ?? key}
                      </li>
                    ))}
                  </ul>
                  {removed.length > 3 && (
                    <p>
                      Ещё {(removed.length - 3).toLocaleString('ru-RU')}. Полный
                      список — в изменениях ниже.
                    </p>
                  )}
                </>
              }
            />
          )}
          {!!factory.length && (
            <Alert
              type="warning"
              showIcon
              message="В шаблоне используются настройки фабрики"
              description="Эти значения могут отличаться от согласованных условий заказа. Проверьте суммы и проценты в тексте договора."
            />
          )}
          <TemplateCoverage
            reference={candidate.referenceVariables}
            actual={candidate.variables}
            variables={variables}
          />
          <Collapse
            items={[
              {
                key: 'changes',
                label: `Добавлено: ${added.length.toLocaleString('ru-RU')} · Удалено: ${removed.length.toLocaleString('ru-RU')}`,
                children: (
                  <>
                    <Typography.Text strong>Добавлены</Typography.Text>
                    {added.length ? (
                      <ul>
                        {added.map((key) => (
                          <li key={key}>{label(key)}</li>
                        ))}
                      </ul>
                    ) : (
                      <p>Нет новых плейсхолдеров.</p>
                    )}
                    <Typography.Text strong>Удалены</Typography.Text>
                    {removed.length ? (
                      <ul>
                        {removed.map((key) => (
                          <li key={key}>{label(key)}</li>
                        ))}
                      </ul>
                    ) : (
                      <p>Нет удалённых плейсхолдеров.</p>
                    )}
                  </>
                ),
              },
            ]}
          />
        </>
      )}
      <Typography.Title level={3}>2. Проверьте тестовый PDF</Typography.Title>
      <Button
        onClick={onPreview}
        loading={busy === 'preview'}
        disabled={!!busy || !query.isSuccess || expired}
        aria-label={`Тестовый PDF: ${template.name}`}
      >
        Скачать тестовый PDF
      </Button>
      {previewDownloaded && (
        <>
          <Typography.Paragraph>
            Проверьте реквизиты, суммы, единицы измерения, переносы страниц и
            подписи. Тестовые данные вымышлены.
          </Typography.Paragraph>
          {previewUrl && (
            <details
              onToggle={(event) => setPreviewOpen(event.currentTarget.open)}
            >
              <summary>Показать PDF в браузере</summary>
              {previewOpen && (
                <iframe
                  className="contract-pdf-preview"
                  src={previewUrl}
                  title={`Тестовый PDF — ${template.name}`}
                />
              )}
              <Typography.Paragraph type="secondary">
                Если просмотр недоступен, откройте скачанный PDF.
              </Typography.Paragraph>
            </details>
          )}
          <Checkbox
            checked={reviewed}
            disabled={!!busy || expired}
            onChange={(event) => onReviewed(event.target.checked)}
          >
            Я проверил тестовый PDF и изменения шаблона
          </Checkbox>
        </>
      )}
      <Typography.Title level={3}>3. Опубликуйте шаблон</Typography.Title>
      <Typography.Text>
        Комментарий к публикации (необязательно)
      </Typography.Text>
      <Input.TextArea
        aria-label="Комментарий к публикации"
        value={changeNote}
        onChange={(event) => onChangeNote(event.target.value)}
        disabled={!!busy}
        maxLength={1000}
        rows={2}
        placeholder="Например, обновлены реквизиты и оформление"
      />
      <Typography.Paragraph>
        Новая версия будет использоваться для будущих документов. Уже
        сформированные PDF останутся без изменений.
      </Typography.Paragraph>
      <Space wrap>
        <Button
          type="primary"
          onClick={onPublish}
          loading={busy === 'activate'}
          disabled={
            !!busy ||
            !previewDownloaded ||
            !reviewed ||
            !query.isSuccess ||
            expired
          }
          aria-label={`Опубликовать: ${template.name}`}
        >
          Опубликовать шаблон
        </Button>
        <Button disabled={!!busy} onClick={onCancel}>
          Отменить замену
        </Button>
      </Space>
    </div>
  );
}
