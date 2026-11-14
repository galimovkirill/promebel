import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Modal, Space, Spin, Typography } from 'antd';
import { Link } from 'react-router';
import { api } from '../../api/client';
import type { components } from '../../api/schema';
import type { Contract } from '../../api/types';
import { rubleFormatter } from './money';

type Check = components['schemas']['DocumentCheckDto'];
const groups = [
  { source: 'customer', label: 'Данные покупателя' },
  { source: 'order', label: 'Поля заказа' },
  { source: 'shared', label: 'Общие значения' },
  { source: 'template', label: 'Текст шаблона' },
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
        hasPrevious
          ? 'Создать новую редакцию договора?'
          : 'Сформировать PDF договора?'
      }
      onCancel={close}
      closable={{ 'aria-label': 'Закрыть проверку договора' }}
      style={{ top: 24 }}
      styles={{
        body: { maxHeight: 'calc(100dvh - 240px)', overflowY: 'auto' },
      }}
      footer={
        <Space wrap>
          <Button onClick={close}>Вернуться к документам</Button>
          <Button
            type="primary"
            disabled={!query.isSuccess || query.isFetching}
            onClick={() => {
              if (query.data) onConfirm(query.data.orderVersion);
            }}
          >
            {hasPrevious
              ? 'Создать редакцию и скачать'
              : 'Сформировать и скачать'}
          </Button>
        </Space>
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
            Покупатель в договоре: {query.data.customerName}
          </Typography.Paragraph>
          <Typography.Paragraph type="secondary">
            Реквизиты покупателя берутся из сохранённого договора. После
            изменения карточки покупателя пересохраните заказ.
          </Typography.Paragraph>
          {!mandatory && (
            <>
              <Typography.Paragraph>
                Сумма: {rubleFormatter.format(Number(query.data.totalAmount))}
              </Typography.Paragraph>
              <Typography.Paragraph>
                Предоплата:{' '}
                {rubleFormatter.format(Number(query.data.prepayment))}
              </Typography.Paragraph>
            </>
          )}
          {!!query.data.warnings.length && (
            <>
              <Alert
                type="warning"
                showIcon
                message="Есть незаполненные сведения"
                description="Показаны только поля, используемые выбранным шаблоном. Это предупреждения: обязательность сведений проверьте по вашим правилам работы."
              />
              {groups.map((group) => {
                const warnings = query.data.warnings.filter(
                  (warning) => warning.source === group.source,
                );
                return warnings.length ? (
                  <div key={group.source} style={{ marginTop: 16 }}>
                    <Typography.Text strong>{group.label}</Typography.Text>
                    <ul>
                      {warnings.map((warning) => (
                        <li key={warning.key}>{warning.label}</li>
                      ))}
                    </ul>
                    {group.source === 'customer' && (
                      <>
                        <Link to="/clients">Проверить карточку покупателя</Link>
                        <Typography.Paragraph type="secondary">
                          В PDF используются реквизиты, сохранённые в договоре.
                          После изменения карточки покупателя пересохраните
                          заказ.
                        </Typography.Paragraph>
                      </>
                    )}
                    {group.source === 'order' && (
                      <Button onClick={onEditOrder}>
                        Проверить поля заказа
                      </Button>
                    )}
                    {(group.source === 'shared' ||
                      group.source === 'template') &&
                      (canManageTemplates ? (
                        <Link to="/contract-templates">
                          Проверить общие значения и шаблон
                        </Link>
                      ) : (
                        <Typography.Paragraph>
                          Обратитесь к администратору для проверки общих
                          значений или текста шаблона.
                        </Typography.Paragraph>
                      ))}
                  </div>
                ) : null;
              })}
            </>
          )}
          <Typography.Paragraph>
            {hasPrevious
              ? 'Будет создана новая редакция. Сохранённый PDF останется в истории.'
              : 'Будут использованы действующий шаблон и текущие общие значения.'}
          </Typography.Paragraph>
          <Button onClick={onEditOrder}>
            Открыть заказ и проверить реквизиты
          </Button>
        </>
      )}
    </Modal>
  );
}
