import { expect, fixtureShowroom, test } from './fixtures';

test('admin creates, edits and archives showrooms', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  await page.goto('/showrooms');
  await expect(page.getByRole('heading', { name: 'Салоны' })).toBeVisible();
  await expect(page.getByText(fixtureShowroom.name)).toBeVisible();

  await page.getByRole('button', { name: 'Создать салон' }).click();
  const createForm = page.getByRole('dialog', { name: 'Создать салон' });
  await expect(createForm.getByLabel('Электронная почта')).toHaveCount(0);
  await expect(createForm.getByLabel('Название')).toHaveAttribute(
    'placeholder',
    'Например, Салон на Ленинском',
  );
  await expect(createForm.getByLabel('Адрес')).toHaveAttribute(
    'placeholder',
    'Город, улица, дом',
  );
  await createForm.getByLabel('Код').fill('spb-01');
  await createForm.getByLabel('Название').fill('Салон на Невском');
  await createForm
    .getByLabel('Адрес')
    .fill('Санкт-Петербург, Невский проспект, 1');
  await createForm.getByLabel('Телефон').fill('+7 812 000-00-00');
  await createForm.getByLabel('Ссылка на оплату').fill('javascript:alert(1)');
  await createForm.getByRole('button', { name: 'Создать салон' }).click();
  await expect(createForm).toContainText('Введите ссылку http:// или https://');
  expect(api.mutations).toHaveLength(0);
  await createForm
    .getByLabel('Ссылка на оплату')
    .fill(' https://example.test/pay/new ');
  await createForm.screenshot({
    path: info.outputPath('showroom-payment-form.png'),
    animations: 'disabled',
  });
  await createForm.getByRole('button', { name: 'Создать салон' }).click();
  await expect(page.getByText('Салон создан.')).toBeVisible();
  expect(api.mutations[0].body).toEqual({
    code: 'SPB-01',
    name: 'Салон на Невском',
    address: 'Санкт-Петербург, Невский проспект, 1',
    phoneNumber: '+7 (812) 000-00-00',
    paymentUrl: 'https://example.test/pay/new',
  });
  await expect(page.getByText('Салон на Невском')).toBeVisible();

  await page
    .getByRole('button', {
      name: `Редактировать салон ${fixtureShowroom.name}`,
    })
    .click();
  const editForm = page.getByRole('dialog', { name: 'Редактировать салон' });
  await editForm.getByLabel('Название').fill('Салон на Ленинском проспекте');
  await editForm.getByLabel('Ссылка на оплату').fill('');
  await editForm.getByRole('button', { name: 'Сохранить изменения' }).click();
  await expect(page.getByText('Салон обновлён.')).toBeVisible();
  expect(api.mutations.at(-1)?.body?.paymentUrl).toBeNull();

  await page
    .getByRole('button', {
      name: `Архивировать салон Салон на Ленинском проспекте`,
    })
    .click();
  await expect(page.getByText('Салон архивирован.')).toBeVisible();
  await expect(page.getByText('В архиве')).toBeVisible();
  await page
    .getByRole('button', {
      name: 'Вернуть в работу салон Салон на Ленинском проспекте',
    })
    .click();
  await expect(page.getByText('Салон возвращён в работу.')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('showrooms.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

for (const role of ['designer'] as const) {
  test(`showroom management is admin-only for ${role}`, async ({
    page,
    api,
  }, info) => {
    api.role = role;
    api.allowMutations = true;
    await page.goto('/showrooms');
    await expect(page).toHaveURL((url) => url.pathname === '/showrooms');
    await expect(page.getByRole('heading', { name: 'Салоны' })).toBeVisible();
    await expect(page.getByText(fixtureShowroom.name)).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Создать салон' }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('columnheader', { name: 'Действия' }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', {
        name: /Редактировать салон|Архивировать салон|Вернуть в работу салон/,
      }),
    ).toHaveCount(0);
    await page.goto('/orders');
    await page.getByRole('link', { name: 'Салоны', exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/showrooms');
    await expect(page.getByText(fixtureShowroom.name)).toBeVisible();
    await page.screenshot({
      path: info.outputPath('showrooms-read-only.png'),
      fullPage: true,
      animations: 'disabled',
    });
    const responses = await page.evaluate(async () => {
      const list = await fetch('/api/v1/showrooms?page=1&pageSize=100');
      const create = await fetch('/api/v1/showrooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'TEST', name: 'Тестовый салон' }),
      });
      const edit = await fetch(
        '/api/v1/showrooms/10000000-0000-4000-8000-000000000001',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ version: 0, name: 'Недоступное изменение' }),
        },
      );
      return { list: list.status, create: create.status, edit: edit.status };
    });
    expect(responses).toEqual({ list: 200, create: 403, edit: 403 });
  });
}

test('order stores the selected showroom in its details', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Редактировать заказ ${api.orders[0].contractNumber}`,
    })
    .click();
  await expect(
    page
      .getByRole('dialog', { name: 'Редактировать заказ' })
      .getByText(`${fixtureShowroom.name} (${fixtureShowroom.code})`, {
        exact: true,
      }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Сохранить изменения' }).click();
  await expect(page.getByText('Заказ обновлён.')).toBeVisible();
  expect(api.mutations.at(-1)?.body?.showroomId).toBe(fixtureShowroom.id);
  await page
    .getByRole('button', {
      name: `Показать подробности заказа ${api.orders[0].number}`,
      exact: true,
    })
    .click();
  const details = page.getByLabel(
    `Подробная информация о заказе ${api.orders[0].number}`,
  );
  await expect(details).toContainText(
    `${fixtureShowroom.name} (${fixtureShowroom.code})`,
  );
  await page.screenshot({
    path: info.outputPath('order-showroom-details.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

for (const role of ['admin', 'designer'] as const) {
  test(`${role} views showroom payment QR and copies the exact URL`, async ({
    page,
    api,
  }, info) => {
    api.role = role;
    await page.goto('/showrooms');
    await page
      .getByRole('button', { name: `Оплата в салоне ${fixtureShowroom.name}` })
      .click();
    const dialog = page.getByRole('dialog', {
      name: `Оплата — ${fixtureShowroom.name}`,
    });
    const qr = dialog.getByRole('img', { name: 'QR-код для оплаты' });
    await expect(qr).toBeVisible();
    await expect(
      dialog.getByRole('link', { name: 'Открыть ссылку' }),
    ).toHaveAttribute('href', fixtureShowroom.paymentUrl!);
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (value: string) => {
            (
              window as Window & { copiedPaymentUrl?: string }
            ).copiedPaymentUrl = value;
          },
        },
      });
    });
    await dialog.getByRole('button', { name: 'Скопировать ссылку' }).click();
    expect(
      await page.evaluate(
        () =>
          (window as Window & { copiedPaymentUrl?: string }).copiedPaymentUrl,
      ),
    ).toBe(fixtureShowroom.paymentUrl);
    await dialog.screenshot({
      path: info.outputPath('showroom-payment-qr.png'),
      animations: 'disabled',
    });
    await qr.screenshot({ path: info.outputPath('showroom-qr-code.png') });
  });
}

test('QR payment requires the current showroom URL and recovers after admin setup', async ({
  page,
  api,
}, info) => {
  api.role = 'designer';
  api.allowMutations = true;
  api.showrooms[0].paymentUrl = null;
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Открыть платежи заказа ${api.orders[0].number}`,
      exact: true,
    })
    .click();
  const dialog = page.getByRole('dialog', {
    name: `Платежи по заказу ${api.orders[0].number}`,
  });
  const choose = async (label: string, value: string) => {
    await dialog.getByLabel(label, { exact: true }).press('Enter');
    await page
      .locator('.ant-select-dropdown:visible .ant-select-item-option')
      .filter({ hasText: new RegExp(`^${value}$`) })
      .click();
  };
  await choose('Способ оплаты', 'QR-код');
  await expect(dialog.getByRole('alert')).toContainText(
    'У салона не указана ссылка на оплату.',
  );
  const submit = dialog.getByRole('button', {
    name: 'Записать платёж',
    exact: true,
  });
  await expect(submit).toBeDisabled();
  await dialog.getByRole('alert').screenshot({
    path: info.outputPath('payment-missing-url.png'),
    animations: 'disabled',
  });
  await choose('Способ оплаты', 'Наличные');
  await expect(submit).toBeEnabled();
  await expect(
    dialog.getByRole('img', { name: 'QR-код для оплаты' }),
  ).toHaveCount(0);
  api.showrooms[0].paymentUrl =
    'https://example.test/pay/replaced?bank=1&showroom=2';
  api.showrooms[0].isActive = false;
  await choose('Способ оплаты', 'QR-код');
  await expect(
    dialog.getByRole('link', { name: 'Открыть ссылку' }),
  ).toHaveAttribute('href', api.showrooms[0].paymentUrl);
  await expect(submit).toBeEnabled();
  await choose('Назначение платежа', 'Предоплата');
  await dialog.getByRole('region', { name: 'Оплата по QR-коду' }).screenshot({
    path: info.outputPath('payment-showroom-qr.png'),
    animations: 'disabled',
  });
  const paymentPath = `/api/v1/contracts/${api.orders[0].contracts[0].id}/payments`;
  api.fail('POST', paymentPath, {
    status: 400,
    message:
      'У салона не указана ссылка на оплату. Выберите другой способ оплаты или обратитесь к администратору.',
  });
  await submit.click();
  await expect(dialog.getByRole('alert')).toContainText(
    'У салона не указана ссылка на оплату.',
  );
  expect(api.mutations).toHaveLength(0);
  api.recover('POST', paymentPath);
  await submit.click();
  await expect(dialog).not.toBeVisible();
  expect(api.mutations.at(-1)?.body?.method).toBe('QR-код');
});

test('new orders require showroom selection while historical orders remain editable', async ({
  page,
  api,
}) => {
  api.allowMutations = true;
  api.orders[0].showroom = null;
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Открыть платежи заказа ${api.orders[0].number}`,
      exact: true,
    })
    .click();
  let dialog = page.getByRole('dialog', {
    name: `Платежи по заказу ${api.orders[0].number}`,
  });
  await dialog.getByLabel('Способ оплаты').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: /^QR-код$/ })
    .click();
  await expect(dialog.getByRole('alert')).toContainText(
    'У заказа не указан салон.',
  );
  await expect(
    dialog.getByRole('button', { name: 'Записать платёж' }),
  ).toBeDisabled();
  await dialog.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await page
    .getByRole('button', {
      name: `Редактировать заказ ${api.orders[0].contractNumber}`,
      exact: true,
    })
    .click();
  dialog = page.getByRole('dialog', { name: 'Редактировать заказ' });
  await dialog.getByRole('button', { name: 'Сохранить изменения' }).click();
  await expect(dialog).not.toBeVisible();
  expect(api.mutations.at(-1)?.body?.showroomId).toBeNull();
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  dialog = page.getByRole('dialog', { name: 'Создать заказ', exact: true });
  await dialog
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(
    dialog.getByText('Выберите салон.', { exact: true }),
  ).toBeVisible();
});

test('showroom loading failure requires retry for creation and preserves the draft', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  api.fail('GET', '/api/v1/showrooms', 'network');
  await page.goto('/orders');
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Создать заказ',
    exact: true,
  });
  const warning = dialog
    .getByRole('alert')
    .filter({ hasText: 'Не удалось загрузить салоны.' });
  await expect(warning).toContainText(
    'Повторите загрузку и выберите салон перед сохранением заказа.',
  );
  await expect(warning).not.toContainText('Можно сохранить заказ без салона');
  await dialog.getByRole('tab', { name: 'Заказ', exact: true }).click();
  await dialog
    .getByLabel('Номер договора', { exact: true })
    .fill('САЛОН-ПОВТОР');
  for (const label of [
    'Стоимость изделия',
    'Стоимость доставки',
    'Стоимость сборки',
  ]) {
    await dialog.getByLabel(label, { exact: true }).fill('0');
  }
  await dialog
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(
    dialog.getByText('Выберите салон.', { exact: true }),
  ).toBeVisible();
  expect(api.mutations).toHaveLength(0);
  await warning.screenshot({
    path: info.outputPath('order-showroom-creation-load-error.png'),
    animations: 'disabled',
  });
  api.recover('GET', '/api/v1/showrooms');
  await warning.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(warning).toHaveCount(0);
  await dialog.getByRole('combobox', { name: 'Салон', exact: true }).click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: fixtureShowroom.name })
    .click();
  await dialog.getByRole('tab', { name: 'Заказ', exact: true }).click();
  await expect(
    dialog.getByLabel('Номер договора', { exact: true }),
  ).toHaveValue('САЛОН-ПОВТОР');
  await expect(
    dialog.getByLabel('Стоимость сборки', { exact: true }),
  ).toHaveValue('0');
  await dialog
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  expect(api.mutations.at(-1)?.body).toMatchObject({
    contractNumber: 'САЛОН-ПОВТОР',
    showroomId: fixtureShowroom.id,
  });
});

test('showroom loading failure permits historical order editing without a showroom', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  api.orders[0].showroom = null;
  api.fail('GET', '/api/v1/showrooms', 'network');
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Редактировать заказ ${api.orders[0].contractNumber}`,
      exact: true,
    })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Редактировать заказ',
    exact: true,
  });
  const warning = dialog
    .getByRole('alert')
    .filter({ hasText: 'Не удалось загрузить салоны.' });
  await expect(warning).toContainText(
    'Можно сохранить заказ с текущими данными или повторить загрузку.',
  );
  await warning.screenshot({
    path: info.outputPath('order-showroom-edit-load-error.png'),
    animations: 'disabled',
  });
  await dialog
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  expect(api.mutations.at(-1)?.body?.showroomId).toBeNull();
});
