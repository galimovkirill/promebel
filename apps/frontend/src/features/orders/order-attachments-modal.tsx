import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Empty,
  Input,
  List,
  Modal,
  Space,
  Typography,
  Upload,
} from 'antd';
import { useEffect, useState } from 'react';
import { api, downloadApiFile } from '../../api/client';
import { queryKeys } from '../../api/query-keys';
import type { Order, OrderAttachment } from '../../api/types';
import { ActionIcon } from '../../components/action-icon';

const numberFormatter = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 1,
});
const dateFormatter = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'short',
  timeStyle: 'short',
});

function formatSize(size: string) {
  const bytes = Number(size);
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${numberFormatter.format(bytes / 1024)} КБ`;
  return `${numberFormatter.format(bytes / (1024 * 1024))} МБ`;
}

function nameWithoutExtension(name: string) {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

export function OrderAttachmentsModal({
  order,
  onClose,
}: {
  order?: Order;
  onClose: () => void;
}) {
  const { message } = App.useApp();
  const [file, setFile] = useState<File>();
  const [displayName, setDisplayName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string>();
  const [renaming, setRenaming] = useState<OrderAttachment>();
  const [renameValue, setRenameValue] = useState('');
  const [renamePending, setRenamePending] = useState(false);
  const [renameError, setRenameError] = useState<string>();
  const attachments = useQuery({
    queryKey: queryKeys.orderAttachments(order?.id),
    queryFn: () =>
      api<OrderAttachment[]>(
        `/orders/${encodeURIComponent(order!.id)}/attachments`,
      ),
    enabled: Boolean(order),
    retry: false,
  });

  useEffect(() => {
    if (!order) {
      setFile(undefined);
      setDisplayName('');
      setUploadError(undefined);
      setRenaming(undefined);
    }
  }, [order]);

  const upload = async () => {
    if (!order || !file) return;
    setUploading(true);
    setUploadError(undefined);
    try {
      const body = new FormData();
      body.append('file', file);
      if (displayName.trim()) body.append('displayName', displayName.trim());
      await api<OrderAttachment>(
        `/orders/${encodeURIComponent(order.id)}/attachments`,
        { method: 'POST', body },
      );
      setFile(undefined);
      setDisplayName('');
      await attachments.refetch();
      void message.success('Файл успешно загружен.');
    } catch (error) {
      setUploadError(
        error instanceof Error
          ? error.message
          : 'Не удалось загрузить файл. Попробуйте ещё раз.',
      );
    } finally {
      setUploading(false);
    }
  };

  const saveName = async () => {
    if (!order || !renaming || !renameValue.trim()) return;
    setRenamePending(true);
    setRenameError(undefined);
    try {
      await api<OrderAttachment>(
        `/orders/${encodeURIComponent(order.id)}/attachments/${encodeURIComponent(renaming.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ displayName: renameValue.trim() }),
        },
      );
      setRenaming(undefined);
      await attachments.refetch();
      void message.success('Название файла изменено.');
    } catch (error) {
      setRenameError(
        error instanceof Error
          ? error.message
          : 'Не удалось изменить название файла.',
      );
    } finally {
      setRenamePending(false);
    }
  };

  return (
    <>
      <Modal
        title={`Файлы заказа ${order?.number ?? ''}`}
        open={Boolean(order)}
        onCancel={onClose}
        footer={null}
        width={680}
        closeIcon={<span aria-label="Закрыть">×</span>}
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          {uploadError && (
            <Alert type="error" showIcon message={uploadError} role="alert" />
          )}
          <Space direction="vertical" size="small" style={{ width: '100%' }}>
            <Space wrap>
              <Upload
                maxCount={1}
                showUploadList={false}
                beforeUpload={(selected) => {
                  setFile(selected);
                  setDisplayName(nameWithoutExtension(selected.name));
                  setUploadError(undefined);
                  return false;
                }}
              >
                <Button disabled={uploading}>Выбрать файл</Button>
              </Upload>
              <Typography.Text type={file ? undefined : 'secondary'}>
                {file?.name ?? 'Файл не выбран'}
              </Typography.Text>
            </Space>
            <Input
              aria-label="Название файла"
              placeholder="Название файла"
              value={displayName}
              maxLength={255}
              disabled={!file || uploading}
              onChange={(event) => setDisplayName(event.target.value)}
              onPressEnter={() => void upload()}
            />
            <Typography.Text type="secondary">
              Максимальный размер файла — 50 МБ. Формат файла не ограничен.
            </Typography.Text>
            <Button
              type="primary"
              loading={uploading}
              disabled={!file || !displayName.trim()}
              onClick={() => void upload()}
            >
              Прикрепить файл
            </Button>
          </Space>

          {attachments.isError ? (
            <Alert
              type="error"
              showIcon
              message="Не удалось загрузить список файлов."
              action={
                <Button onClick={() => void attachments.refetch()}>
                  Повторить
                </Button>
              }
            />
          ) : (
            <List
              loading={attachments.isLoading}
              locale={{
                emptyText: <Empty description="Файлы пока не прикреплены" />,
              }}
              dataSource={attachments.data ?? []}
              renderItem={(attachment) => (
                <List.Item>
                  <Space
                    direction="vertical"
                    size="small"
                    style={{ width: '100%', minWidth: 0 }}
                  >
                    <Typography.Text strong>
                      {attachment.displayName}
                    </Typography.Text>
                    <Typography.Text type="secondary">
                      {`${formatSize(attachment.sizeBytes)} · ${attachment.uploadedBy.name} · ${dateFormatter.format(new Date(attachment.createdAt))}`}
                    </Typography.Text>
                    <Space wrap>
                      <Button
                        icon={<ActionIcon action="edit" />}
                        aria-label={`Переименовать файл ${attachment.displayName}`}
                        onClick={() => {
                          setRenaming(attachment);
                          setRenameValue(attachment.displayName);
                          setRenameError(undefined);
                        }}
                      >
                        Переименовать
                      </Button>
                      <Button
                        icon={<ActionIcon action="download" />}
                        aria-label={`Скачать файл ${attachment.displayName}`}
                        onClick={() =>
                          void downloadApiFile(
                            `/orders/${order!.id}/attachments/${attachment.id}/content`,
                            attachment.originalName,
                          ).catch((error: unknown) =>
                            message.error(
                              error instanceof Error
                                ? error.message
                                : 'Не удалось скачать файл.',
                            ),
                          )
                        }
                      >
                        Скачать
                      </Button>
                    </Space>
                  </Space>
                </List.Item>
              )}
            />
          )}
        </Space>
      </Modal>

      <Modal
        title="Переименовать файл"
        open={Boolean(renaming)}
        onCancel={() => setRenaming(undefined)}
        onOk={() => void saveName()}
        okText="Сохранить"
        cancelText="Отмена"
        confirmLoading={renamePending}
        okButtonProps={{ disabled: !renameValue.trim() }}
        closeIcon={<span aria-label="Закрыть">×</span>}
      >
        {renameError && (
          <Alert type="error" showIcon message={renameError} role="alert" />
        )}
        <Input
          aria-label="Новое название файла"
          placeholder="Введите новое название"
          value={renameValue}
          maxLength={255}
          disabled={renamePending}
          onChange={(event) => setRenameValue(event.target.value)}
          onPressEnter={() => void saveName()}
        />
      </Modal>
    </>
  );
}
