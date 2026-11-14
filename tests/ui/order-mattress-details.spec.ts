import { test, expect } from './fixtures';

test('order mattress specifications appear in expanded table details', async ({
  page,
  api,
}, info) => {
  const order = api.orders[0];
  for (const legacy of [false, true]) {
    order.contracts.push({
      ...structuredClone(order.contracts[0]),
      id: `mattress-${legacy}`,
      kind: 'mattress',
      number: `${order.number}/М-${legacy ? 2 : 1}`,
      totalAmount: '31700.50',
      requiredPrepayment: '15850.25',
      paymentScheme: 'regular',
      installmentPlan: null,
      mattressDetails: {
        catalogueVariantId: null,
        series: legacy ? 'Историческая серия' : 'Optimal',
        modelName: legacy ? null : 'Clipper',
        modelDescription: legacy
          ? null
          : 'Блок независимых пружин.\nСъёмный чехол на молнии.',
        widthMm: 800,
        lengthMm: 2000,
        cover: 'Жаккард',
        quantity: 2,
        unitPrice: '15850.25',
      },
    });
  }
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Показать подробности заказа ${order.number}`,
      exact: true,
    })
    .click();
  for (const legacy of [false, true]) {
    const section = page.getByRole('region', {
      name: `Матрас — ${order.number}/М-${legacy ? 2 : 1}`,
      exact: true,
    });
    for (const [label, value] of [
      ['Серия', legacy ? 'Историческая серия' : 'Optimal'],
      ['Модель', legacy ? 'Не указана' : 'Clipper'],
      ['Размер (Ш × Д), мм', '800 × 2 000'],
      ['Чехол', 'Жаккард'],
      ['Количество', '2'],
      ['Цена за единицу', '15 850,25 ₽'],
      ['Стоимость матрасов', '31 700,50 ₽'],
      ['Предоплата за матрас', '15 850,25 ₽'],
      [
        'Описание',
        legacy
          ? 'Не указано'
          : 'Блок независимых пружин. Съёмный чехол на молнии.',
      ],
    ]) {
      const item = section.locator('.ant-descriptions-item').filter({
        has: page.getByText(label, { exact: true }),
      });
      await expect(item.locator('.ant-descriptions-item-content')).toHaveText(
        value,
      );
    }
    await section.screenshot({
      path: info.outputPath(
        `order-mattress-details-${legacy ? 'legacy' : 'saved'}.png`,
      ),
      animations: 'disabled',
    });
  }
});
