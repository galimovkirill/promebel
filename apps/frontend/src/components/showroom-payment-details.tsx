import { Alert, App, Button, QRCode, Space, Typography } from 'antd';

export const MISSING_PAYMENT_URL =
  'У салона не указана ссылка на оплату. Выберите другой способ оплаты или обратитесь к администратору.';
export const MISSING_PAYMENT_SHOWROOM =
  'У заказа не указан салон. Укажите салон в заказе для оплаты по QR-коду.';

export function ShowroomPaymentDetails({
  paymentUrl,
}: {
  paymentUrl?: string | null;
}) {
  const { message } = App.useApp();
  if (!paymentUrl) {
    return (
      <Alert type="error" showIcon role="alert" message={MISSING_PAYMENT_URL} />
    );
  }
  return (
    <Space
      direction="vertical"
      size="middle"
      style={{ width: '100%' }}
      role="region"
      aria-label="Оплата по QR-коду"
    >
      <div role="img" aria-label="QR-код для оплаты">
        <QRCode value={paymentUrl} size={240} errorLevel="L" />
      </div>
      <Typography.Paragraph style={{ overflowWrap: 'anywhere', margin: 0 }}>
        {paymentUrl}
      </Typography.Paragraph>
      <Space wrap>
        <Button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(paymentUrl);
              void message.success('Ссылка скопирована.');
            } catch {
              void message.error(
                'Не удалось скопировать ссылку. Скопируйте её вручную.',
              );
            }
          }}
        >
          Скопировать ссылку
        </Button>
        <Button href={paymentUrl} target="_blank" rel="noopener noreferrer">
          Открыть ссылку
        </Button>
      </Space>
    </Space>
  );
}
