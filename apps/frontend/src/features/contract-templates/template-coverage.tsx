import { Collapse, Typography } from 'antd';
import type { ContractVariable } from './contract-variables';

export function TemplateCoverage({
  reference,
  actual,
  variables,
}: {
  reference: string[] | undefined;
  actual: string[];
  variables: ContractVariable[];
}) {
  if (!reference)
    return (
      <Typography.Paragraph type="secondary">
        Сверка с исходным DOCX недоступна. Проверьте полноту сведений вручную.
      </Typography.Paragraph>
    );
  const missing = reference.filter((key) => !actual.includes(key));
  const sections = [
    {
      label: 'Номер и дата договора',
      keys: reference.filter(
        (key) => key.includes('contract_number') || key === 'contract_date',
      ),
    },
    {
      label: 'Данные покупателя',
      keys: reference.filter((key) => key.startsWith('customer_')),
    },
    {
      label: 'Реквизиты продавца',
      keys: reference.filter((key) => key.startsWith('seller_')),
    },
    {
      label: 'Оплата, товар и сроки',
      keys: reference.filter(
        (key) =>
          !key.startsWith('customer_') &&
          !key.startsWith('seller_') &&
          !key.includes('contract_number') &&
          key !== 'contract_date',
      ),
    },
  ];
  return (
    <Collapse
      items={[
        {
          key: 'coverage',
          label: missing.length
            ? `Сверка с исходным DOCX: отсутствуют плейсхолдеры (${missing.length.toLocaleString('ru-RU')})`
            : 'Сверка с исходным DOCX: все плейсхолдеры присутствуют',
          children: (
            <>
              <Typography.Paragraph>
                Это ориентир по исходному шаблону приложения, а не юридическая
                проверка. Сведения могут быть записаны обычным текстом.
                Отсутствие плейсхолдера не запрещает публикацию.
              </Typography.Paragraph>
              {sections
                .filter((section) => section.keys.length)
                .map((section) => {
                  const absent = section.keys.filter((key) =>
                    missing.includes(key),
                  );
                  return (
                    <div
                      key={section.label}
                      className="contract-coverage-section"
                    >
                      <Typography.Text strong>{section.label}</Typography.Text>
                      <div>
                        {absent.length
                          ? `Не найдены: ${absent.length.toLocaleString('ru-RU')}`
                          : 'Плейсхолдеры присутствуют'}
                      </div>
                      {!!absent.length && (
                        <ul>
                          {absent.map((key) => (
                            <li key={key}>
                              {variables.find(
                                (variable) => variable.key === key,
                              )?.label ?? key}{' '}
                              <code>{`{{${key}}}`}</code>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
            </>
          ),
        },
      ]}
    />
  );
}
