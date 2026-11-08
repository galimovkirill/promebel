import { selectOrderAssignments } from './order-form';
import { test, expect, fixtureOrder } from './fixtures';

for (const role of ['admin', 'designer'] as const) {
  test(`order comment creates, survives errors, edits and clears: ${role}`, async ({
    page,
    api,
  }, info) => {
    api.role = role;
    api.allowMutations = true;
    await page.goto('/orders');
    await page
      .getByRole('button', { name: 'Создать заказ', exact: true })
      .click();
    const dialog = page.getByRole('dialog');
    await selectOrderAssignments(page, dialog);
    await dialog.getByRole('tab', { name: 'Заказ', exact: true }).click();
    await dialog
      .getByLabel('Номер договора', { exact: true })
      .fill('КОММЕНТАРИЙ');
    for (const label of [
      'Стоимость изделия',
      'Стоимость доставки',
      'Стоимость сборки',
    ]) {
      await dialog.getByLabel(label, { exact: true }).fill('0');
    }
    const comment = dialog.getByLabel('Комментарий', { exact: true });
    await expect(comment).toHaveAttribute('maxlength', '5000');
    const text = '  Позвонить за час.\nКод домофона: 123  ';
    await comment.fill(text);
    api.fail('POST', '/api/v1/orders', 'network');
    await dialog
      .getByRole('button', { name: 'Создать заказ', exact: true })
      .click();
    await expect(dialog.getByRole('alert')).toContainText(
      'Нет связи с сервером.',
    );
    await expect(comment).toHaveValue(text);
    await dialog
      .getByRole('tab', { name: 'Заказ', exact: true })
      .scrollIntoViewIfNeeded();
    await page.screenshot({
      path: info.outputPath('order-comment.png'),
      fullPage: true,
      animations: 'disabled',
    });
    api.recover('POST', '/api/v1/orders');
    await dialog
      .getByRole('button', { name: 'Создать заказ', exact: true })
      .click();
    await expect(dialog).not.toBeVisible();
    expect(api.mutations.at(-1)?.body).toMatchObject({ comment: text.trim() });
    const edit = page.getByRole('button', {
      name: 'Редактировать заказ КОММЕНТАРИЙ',
      exact: true,
    });
    await edit.click();
    await dialog.getByRole('tab', { name: 'Заказ', exact: true }).click();
    await expect(comment).toHaveValue(text.trim());
    await comment.fill('Обновлённый комментарий');
    await dialog
      .getByRole('button', { name: 'Сохранить изменения', exact: true })
      .click();
    await expect(dialog).not.toBeVisible();
    expect(api.mutations.at(-1)?.body).toMatchObject({
      comment: 'Обновлённый комментарий',
    });
    await edit.click();
    await dialog.getByRole('tab', { name: 'Заказ', exact: true }).click();
    await expect(comment).toHaveValue('Обновлённый комментарий');
    await comment.fill('  ');
    await dialog
      .getByRole('button', { name: 'Сохранить изменения', exact: true })
      .click();
    await expect(dialog).not.toBeVisible();
    expect(api.mutations.at(-1)?.body).toMatchObject({ comment: null });
    await page
      .getByRole('button', { name: 'Создать заказ', exact: true })
      .click();
    await dialog.getByRole('tab', { name: 'Заказ', exact: true }).click();
    await expect(comment).toHaveValue('');
  });
}

for (const scenario of [
  {
    name: 'multiline',
    comment: `Позвонить за час.\nКод домофона: 123\n${'ДлинныйКомментарий'.repeat(12)}`,
  },
  { name: 'empty', comment: null },
]) {
  test(`order comment appears in expanded table details: ${scenario.name}`, async ({
    page,
    api,
  }, info) => {
    api.orders[0].comment = scenario.comment;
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
    const comment = contract
      .locator('.ant-descriptions-item')
      .filter({ has: page.getByText('Комментарий', { exact: true }) });
    await expect(comment).toBeVisible();
    await expect(comment.locator('.ant-descriptions-item-content')).toHaveText(
      scenario.comment ?? 'Не указан',
    );
    if (scenario.comment) {
      await expect(
        comment.locator('.ant-descriptions-item-content > span'),
      ).toHaveCSS('white-space', 'pre-wrap');
      await expect(
        comment.locator('.ant-descriptions-item-content > span'),
      ).toHaveCSS('overflow-wrap', 'anywhere');
    }
    await contract.screenshot({
      path: info.outputPath(`order-comment-details-${scenario.name}.png`),
      animations: 'disabled',
    });
  });
}
