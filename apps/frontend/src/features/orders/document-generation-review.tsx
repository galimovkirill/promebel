import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Modal, Spin, Typography } from 'antd';
import { Link } from 'react-router';
import { api } from '../../api/client';
import type { components } from '../../api/schema';
import type { Contract } from '../../api/types';
import { rubleFormatter } from './money';
import './document-generation-review.css';

type Check = components['schemas']['DocumentCheckDto'];
const groups = [
  { sources: ['customer'], label: 'Данные покупателя' },
  { sources: ['order'], label: 'Данные заказа' },
  {
    sources: ['shared', 'template'],
    label: 'Данные компании и шаблон договора',
  },
];

export function DocumentGenerationReview({
  contract,
  mandatory,
  hasPrevious,
  label,
  canManageTemplates,
  close,
  onEditOrder,
  onConfirm,
}: {
  contract: Contract;
  mandatory: boolean;
  hasPrevious: boolean;
  label: string;
  canManageTemplates: boolean;
  close: () => void;
  onEditOrder: () => void;
  onConfirm: (version: number) => void;
}) {
  const query = useQuery({
    queryKey: ['document-check', contract.id, mandatory],
    queryFn: () =>
      api<Check>(
        `/contracts/${contract.id}/documents/${mandatory ? 'mandatory/' : ''}check`,
      ),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return (
    <Modal
      open
      title={
        hasPrevious ? 'Скачать новую версию договора?' : 'Скачать договор?'
      }
      onCancel={close}
      closable={{ 'aria-label': 'Закрыть проверку договора' }}
      width={800}
      className="document-generation-review"
      footer={
        <div className="document-generation-review-actions">
          <Button onClick={close}>Вернуться к документам</Button>
          <Button
            type="primary"
            disabled={!query.isSuccess || query.isFetching}
            onClick={() => {
              if (query.data) onConfirm(query.data.orderVersion);
            }}
          >
            Создать и скачать PDF
          </Button>
        </div>
      }
    >
      {query.isPending ? (
        <Spin aria-label="Проверка данных договора" />
      ) : query.isError ? (
        <Alert
          type="error"
          showIcon
          message={query.error.message}
          description={
            <Button onClick={() => void query.refetch()}>
              Повторить проверку договора
            </Button>
          }
        />
      ) : (
        <>
          <Typography.Paragraph>
            <Typography.Text strong>
              {label} · {query.data.contractNumber}
            </Typography.Text>
          </Typography.Paragraph>
          <Typography.Paragraph>
            Покупатель: {query.data.customerName}
          </Typography.Paragraph>
          {!mandatory && (
            <Typography.Paragraph>
              Сумма: {rubleFormatter.format(Number(query.data.totalAmount))}
              {' · Предоплата: '}
              {rubleFormatter.format(Number(query.data.prepayment))}
            </Typography.Paragraph>
          )}
          {!!query.data.warnings.length && (
            <>
              <Alert
                type="warning"
                showIcon
                message="В договоре есть незаполненные поля"
                description="Заполните данные ниже или скачайте PDF с пропусками."
              />
              {groups.map((group) => {
                const warnings = query.data.warnings.filter((warning) =>
                  group.sources.includes(warning.source),
                );
                return warnings.length ? (
                  <div key={group.label} style={{ marginTop: 16 }}>
                    <Typography.Text strong>{group.label}</Typography.Text>
                    <ul>
                      {warnings.map((warning) => (
                        <li key={warning.key}>{warning.label}</li>
                      ))}
                    </ul>
                    {group.sources.includes('customer') && (
                      <>
                        <Link to="/clients">Заполнить данные покупателя</Link>
                        <Typography.Paragraph type="secondary">
                          После изменения данных покупателя откройте и сохраните
                          заказ, чтобы обновить реквизиты в договоре.
                        </Typography.Paragraph>
                        <Button onClick={onEditOrder}>Открыть заказ</Button>
                      </>
                    )}
                    {group.sources.includes('order') && (
                      <Button onClick={onEditOrder}>
                        Заполнить данные заказа
                      </Button>
                    )}
                    {group.sources.includes('shared') &&
                      (canManageTemplates ? (
                        <Link to="/contract-templates">
                          Открыть настройки договоров
                        </Link>
                      ) : (
                        <Typography.Paragraph>
                          Попросите администратора заполнить эти данные в
                          настройках договоров.
                        </Typography.Paragraph>
                      ))}
                  </div>
                ) : null;
              })}
            </>
          )}
          {!query.data.warnings.length && (
            <Typography.Paragraph>
              Проверьте покупателя и {mandatory ? 'номер договора' : 'суммы'},
              затем скачайте PDF.
            </Typography.Paragraph>
          )}
          {hasPrevious && (
            <Typography.Paragraph type="secondary" style={{ marginTop: 16 }}>
              Предыдущая версия PDF сохранится в истории.
            </Typography.Paragraph>
          )}
        </>
      )}
    </Modal>
  );
}
