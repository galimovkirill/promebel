import { useGetIdentity } from '@refinedev/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Descriptions,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { useState } from 'react';
import { api } from '../../api/client';
import { queryKeys } from '../../api/query-keys';
import type {
  BlacklistRequest,
  BlacklistRequestList,
  User,
} from '../../api/types';
import { canAccess } from '../../auth/permissions';
import { formatPhoneNumber } from '../../components/phone-input';
import {
  PAGE_SIZE_OPTIONS,
  russianPaginationItemRender,
} from '../../components/table-pagination';
import { UI_LOCALE } from '../../config/locale';

const STATUSES = {
  pending: { label: 'На рассмотрении', color: 'gold' },
  approved: { label: 'Одобрена', color: 'green' },
  rejected: { label: 'Отклонена', color: 'red' },
} as const;

const date = (value: string) =>
  new Intl.DateTimeFormat(UI_LOCALE, {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Europe/Moscow',
  }).format(new Date(value));

function Details({
  request,
  singleColumn = false,
}: {
  request: BlacklistRequest;
  singleColumn?: boolean;
}) {
  return (
    <Descriptions size="small" column={singleColumn ? 1 : { xs: 1, sm: 2 }}>
      <Descriptions.Item label="ФИО">{request.fullName}</Descriptions.Item>
      <Descriptions.Item label="Телефон">
        {formatPhoneNumber(request.phoneNumber) || 'Не указан'}
      </Descriptions.Item>
      <Descriptions.Item label="Причина">{request.reason}</Descriptions.Item>
      <Descriptions.Item label="Адрес">
        {request.address ?? 'Не указан'}
      </Descriptions.Item>
      <Descriptions.Item label="Номер заказа">
        {request.orderNumber ?? 'Не указан'}
      </Descriptions.Item>
      <Descriptions.Item label="Подал заявку">
        {request.createdBy.name}
      </Descriptions.Item>
      <Descriptions.Item label="Дата заявки">
        {date(request.createdAt)}
      </Descriptions.Item>
      {request.reviewedBy && (
        <Descriptions.Item label="Рассмотрел">
          {request.reviewedBy.name}
        </Descriptions.Item>
      )}
      {request.reviewedAt && (
        <Descriptions.Item label="Дата решения">
          {date(request.reviewedAt)}
        </Descriptions.Item>
      )}
      {request.rejectionReason && (
        <Descriptions.Item label="Причина отклонения">
          {request.rejectionReason}
        </Descriptions.Item>
      )}
      {request.status === 'approved' && !request.entryId && (
        <Descriptions.Item label="Запись в ЧС">
          Удалена администратором
        </Descriptions.Item>
      )}
    </Descriptions>
  );
}

export function BlacklistRequests() {
  const { data: user } = useGetIdentity<User>();
  const canReview =
    !!user && canAccess(user.role, 'blacklist-requests', 'edit');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [status, setStatus] = useState<BlacklistRequest['status']>();
  const [decision, setDecision] = useState<{
    request: BlacklistRequest;
    approve: boolean;
  }>();
  const [error, setError] = useState<string>();
  const [form] = Form.useForm<{ reason: string }>();
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  const search = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    ...(status ? { status } : {}),
  }).toString();
  const query = useQuery({
    queryKey: queryKeys.blacklist.requests(search),
    queryFn: () => api<BlacklistRequestList>(`/blacklist/requests?${search}`),
  });
  const review = useMutation({
    mutationFn: ({
      request,
      approve,
      reason,
    }: {
      request: BlacklistRequest;
      approve: boolean;
      reason?: string;
    }) =>
      api<BlacklistRequest>(
        `/blacklist/requests/${encodeURIComponent(request.id)}/${approve ? 'approve' : 'reject'}`,
        {
          method: 'POST',
          ...(approve ? {} : { body: JSON.stringify({ reason }) }),
        },
      ),
    onSuccess: (_, variables) => {
      setDecision(undefined);
      setPage(1);
      setError(undefined);
      form.resetFields();
      void queryClient.invalidateQueries({ queryKey: queryKeys.blacklist.all });
      void message.success(
        variables.approve
          ? 'Заявка одобрена. Человек добавлен в чёрный список.'
          : 'Заявка отклонена.',
      );
    },
    onError: (failure: Error) => {
      setError(failure.message);
      void queryClient.invalidateQueries({ queryKey: queryKeys.blacklist.all });
    },
  });
  const openDecision = (request: BlacklistRequest, approve: boolean) => {
    setError(undefined);
    form.resetFields();
    setDecision({ request, approve });
  };

  return (
    <section
      aria-label={
        canReview ? 'Все заявки в чёрный список' : 'Мои заявки в чёрный список'
      }
    >
      <Typography.Paragraph type="secondary">
        {canReview
          ? 'Рассмотрите заявки сотрудников. Только одобрение добавляет человека в чёрный список.'
          : 'Здесь показаны ваши заявки. До одобрения администратором они не блокируют создание заказов.'}
      </Typography.Paragraph>
      <Form layout="vertical">
        <Form.Item label="Статус заявки" htmlFor="blacklist-request-status">
          <Select
            id="blacklist-request-status"
            allowClear
            value={status}
            placeholder="Все статусы"
            style={{ width: '100%', maxWidth: 320 }}
            onChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
            options={Object.entries(STATUSES).map(([value, { label }]) => ({
              value,
              label,
            }))}
          />
        </Form.Item>
      </Form>
      {query.isError && (
        <Alert
          className="form-alert"
          role="alert"
          type="error"
          showIcon
          message="Не удалось загрузить заявки."
          description={query.error.message}
          action={
            <Button onClick={() => void query.refetch()}>Повторить</Button>
          }
        />
      )}
      <div className="table-card" aria-busy={query.isFetching}>
        <div className="table-caption">
          <Typography.Text strong>
            {canReview ? 'Все заявки' : 'Мои заявки'}
          </Typography.Text>
          <Typography.Text type="secondary">
            Заявок:{' '}
            {query.data && !query.isError
              ? new Intl.NumberFormat(UI_LOCALE).format(query.data.total)
              : '—'}
          </Typography.Text>
        </div>
        <Table<BlacklistRequest>
          rowKey="id"
          dataSource={query.isError ? [] : (query.data?.data ?? [])}
          loading={query.isFetching}
          scroll={{ x: canReview ? 1120 : 900 }}
          locale={{
            emptyText: query.isError
              ? 'Заявки недоступны'
              : 'Заявки не найдены',
          }}
          pagination={{
            current: page,
            pageSize,
            total: query.isError ? 0 : (query.data?.total ?? 0),
            showSizeChanger: true,
            pageSizeOptions: PAGE_SIZE_OPTIONS,
            itemRender: russianPaginationItemRender,
            onChange: (next, size) => {
              setPage(size !== pageSize ? 1 : next);
              setPageSize(size);
            },
          }}
          expandable={{
            expandedRowRender: (request) => <Details request={request} />,
            columnWidth: 48,
            expandIcon: ({ expanded, onExpand, record }) => (
              <Button
                type="text"
                size="small"
                aria-expanded={expanded}
                aria-label={`${expanded ? 'Скрыть' : 'Показать'} подробности заявки ${record.fullName}`}
                onClick={(event) => onExpand(record, event)}
              >
                {expanded ? '−' : '+'}
              </Button>
            ),
          }}
        >
          <Table.Column<BlacklistRequest>
            title="ФИО"
            dataIndex="fullName"
            width={230}
          />
          <Table.Column<BlacklistRequest>
            title="Причина"
            dataIndex="reason"
            width={260}
          />
          <Table.Column<BlacklistRequest>
            title="Статус"
            dataIndex="status"
            width={160}
            render={(value: BlacklistRequest['status']) => (
              <Tag color={STATUSES[value].color}>{STATUSES[value].label}</Tag>
            )}
          />
          <Table.Column<BlacklistRequest>
            title="Подал заявку"
            dataIndex="createdBy"
            width={180}
            render={(creator: BlacklistRequest['createdBy']) => creator.name}
          />
          <Table.Column<BlacklistRequest>
            title="Дата заявки"
            dataIndex="createdAt"
            width={160}
            render={date}
          />
          {canReview && (
            <Table.Column<BlacklistRequest>
              title="Действия"
              key="actions"
              fixed="right"
              width={140}
              render={(_, request) =>
                request.status === 'pending' ? (
                  <Space wrap>
                    <Button
                      size="small"
                      aria-label={`Одобрить заявку ${request.fullName}`}
                      onClick={() => openDecision(request, true)}
                    >
                      Одобрить
                    </Button>
                    <Button
                      size="small"
                      danger
                      aria-label={`Отклонить заявку ${request.fullName}`}
                      onClick={() => openDecision(request, false)}
                    >
                      Отклонить
                    </Button>
                  </Space>
                ) : (
                  '—'
                )
              }
            />
          )}
        </Table>
      </div>
      <Modal
        title={decision?.approve ? 'Одобрить заявку?' : 'Отклонить заявку?'}
        open={!!decision}
        onCancel={() => {
          if (!review.isPending) {
            setDecision(undefined);
            setError(undefined);
            form.resetFields();
          }
        }}
        confirmLoading={review.isPending}
        okButtonProps={{
          'aria-label': decision?.approve
            ? 'Одобрить и добавить в ЧС'
            : 'Отклонить заявку',
          disabled: review.isPending,
        }}
        cancelButtonProps={{ disabled: review.isPending }}
        okText={
          decision?.approve ? 'Одобрить и добавить в ЧС' : 'Отклонить заявку'
        }
        cancelText="Отмена"
        onOk={() => {
          if (!decision || review.isPending) return;
          if (decision.approve) review.mutate(decision);
          else form.submit();
        }}
        forceRender
      >
        {decision && <Details request={decision.request} singleColumn />}
        <Form
          form={form}
          layout="vertical"
          requiredMark={false}
          onFinish={({ reason }) => {
            if (decision && !review.isPending)
              review.mutate({ ...decision, reason });
          }}
        >
          {decision?.approve ? (
            <Typography.Paragraph style={{ marginTop: '16px' }}>
              После одобрения создание новых заказов для этого человека будет
              запрещено.
            </Typography.Paragraph>
          ) : (
            <Form.Item
              name="reason"
              label="Причина отклонения"
              style={{ marginTop: 16, marginBottom: 32 }}
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: 'Укажите причину отклонения.',
                },
              ]}
            >
              <Input.TextArea
                maxLength={4000}
                rows={3}
                showCount
                placeholder="Объясните, почему заявка отклонена"
              />
            </Form.Item>
          )}
        </Form>
        {error && (
          <Alert
            className="form-alert"
            type="error"
            showIcon
            role="alert"
            message={error}
          />
        )}
      </Modal>
    </section>
  );
}
