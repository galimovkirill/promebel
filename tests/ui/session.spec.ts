import type { Page } from '@playwright/test';
import { test, expect, fixtureOrder } from './fixtures';

async function returnToTab(page: Page) {
  // Emit the browser visibility transition used by React Query, including in headless runs.
  await page.evaluate(() => {
    for (const state of ['hidden', 'visible']) {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: state,
      });
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    }
    Reflect.deleteProperty(document, 'visibilityState');
  });
}

for (const scenario of [
  {
    path: '/orders',
    action: 'Создать заказ',
    dialog: 'Создать заказ',
    field: 'Номер договора',
    draft: 'ЧЕРНОВИК-42',
  },
  {
    path: '/orders',
    action: `Редактировать заказ ${fixtureOrder.contractNumber}`,
    dialog: 'Редактировать заказ',
    field: 'Номер договора',
    draft: 'ИЗМЕНЕНИЕ-42',
  },
  {
    path: '/clients',
    action: 'Добавить клиента',
    dialog: 'Добавить клиента',
    field: 'Имя',
    draft: 'Мария',
  },
  {
    path: '/clients',
    action: 'Редактировать клиента Иванова Анна Сергеевна',
    dialog: 'Редактировать клиента',
    field: 'Имя',
    draft: 'Мария',
  },
  {
    path: '/admin/users',
    action: 'Создать пользователя',
    dialog: 'Создать пользователя',
    field: 'ФИО',
    draft: 'Новый сотрудник',
  },
]) {
  test(`tab return preserves draft: ${scenario.dialog}`, async ({
    page,
  }, info) => {
    await page.goto(scenario.path);
    await page
      .getByRole('button', { name: scenario.action, exact: true })
      .click();
    const form = page.getByRole('dialog', {
      name: scenario.dialog,
      exact: true,
    });
    if (scenario.path === '/orders')
      await form.getByRole('tab', { name: 'Заказ', exact: true }).click();
    const field = form.getByLabel(scenario.field, { exact: true });
    await field.fill(scenario.draft);

    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    let checks = 0;
    let completed = 0;
    page.on('requestfinished', (request) => {
      if (new URL(request.url()).pathname === '/api/v1/auth/me') completed++;
    });
    await page.route('**/api/v1/auth/me', async (route) => {
      checks++;
      await pending;
      await route.fallback();
    });
    try {
      await returnToTab(page);
      await expect.poll(() => checks).toBeGreaterThan(0);
      // Check while authentication is still pending, not just after a fast response.
      await expect(form).toBeVisible();
      await expect(field).toHaveValue(scenario.draft);
    } finally {
      release();
    }
    await expect.poll(() => completed).toBe(checks);
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        }),
    );
    await expect(form).toBeVisible();
    await expect(field).toHaveValue(scenario.draft);
    await page.screenshot({
      path: info.outputPath('tab-return-draft.png'),
      fullPage: true,
      animations: 'disabled',
    });
  });
}

test('tab return still redirects an expired session to Russian login', async ({
  page,
  api,
}) => {
  await page.goto('/orders');
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  api.fail('GET', '/api/v1/auth/me', { status: 401, message: 'Unauthorized' });
  await returnToTab(page);
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole('button', { name: 'Войти', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Unauthorized', { exact: true })).toHaveCount(0);
});
