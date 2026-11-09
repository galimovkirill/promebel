import { test, expect, fixtureOrder } from './fixtures';

for (const scenario of [
  { value: 'cabinetFurniture', label: 'Корпусная мебель' },
  { value: 'bed', label: 'Кровать' },
  { value: null, label: 'Не указан' },
] as const) {
  test(`order product type appears in expanded table details: ${scenario.value ?? 'legacy'}`, async ({
    page,
    api,
  }, info) => {
    api.orders[0].productType = scenario.value;
    await page.goto('/orders');
    await page
      .getByRole('button', {
        name: `Показать подробности заказа ${fixtureOrder.number}`,
        exact: true,
      })
      .click();
    const details = page.getByLabel(
      `Подробная информация о заказе ${fixtureOrder.number}`,
    );
    const contract = details.locator(':scope > section').first();
    const productType = contract.locator('.ant-descriptions-item').filter({
      has: page.getByText('Тип изделия', { exact: true }),
    });
    await expect(productType).toBeVisible();
    await expect(
      productType.locator('.ant-descriptions-item-content'),
    ).toHaveText(scenario.label);
    await contract.screenshot({
      path: info.outputPath(
        `order-product-type-details-${scenario.value ?? 'legacy'}.png`,
      ),
      animations: 'disabled',
    });
  });
}
