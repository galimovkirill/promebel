import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';

const progressKey = 'promebel:onboarding:main:1:1';

async function openAsFirstVisit(page: Page) {
  await page.goto('/orders');
  await page.evaluate((key) => {
    sessionStorage.setItem('promebel:test:enable-onboarding', 'true');
    localStorage.removeItem(key);
  }, progressKey);
  await page.reload();
}

test('first visit offers and completes role-aware onboarding', async ({
  page,
  api,
}, info) => {
  api.role = 'admin';
  await openAsFirstVisit(page);

  const welcome = page.getByRole('dialog', {
    name: 'Добро пожаловать в «Промебель»',
  });
  await expect(welcome).toBeVisible();
  await expect(welcome).toContainText('за 1–2 минуты');
  await expect(welcome).toContainText('как начать создание заказа');
  await page.screenshot({
    path: info.outputPath('onboarding-welcome.png'),
    fullPage: true,
    animations: 'disabled',
  });

  await welcome.getByRole('button', { name: 'Начать обучение' }).click();
  await expect(
    page.getByText('Разделы системы', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('1 из 8', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Открыть разделы управления' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Далее' }).click();
  await expect(
    page.getByText('Создание заказа', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('[data-onboarding="create-order"]')).toBeVisible();

  for (const title of [
    'Поиск нужного заказа',
    'Работа с заказами',
    'Статистика',
    'Клиенты',
    'Инструменты администратора',
    'Готово',
  ]) {
    await page.getByRole('button', { name: 'Далее' }).click();
    await expect(
      page.locator('.ant-tour-title').getByText(title, { exact: true }),
    ).toBeVisible();
  }

  await page.screenshot({
    path: info.outputPath('onboarding-finish.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'Завершить' }).click();
  await expect(page.getByText('Готово', { exact: true })).not.toBeVisible();
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), progressKey))
    .toContain('completed');

  await page.reload();
  await expect(welcome).not.toBeVisible();
});

test('onboarding omits unavailable actions and can be restarted', async ({
  page,
  api,
}) => {
  api.role = 'technologist';
  await openAsFirstVisit(page);

  const welcome = page.getByRole('dialog', {
    name: 'Добро пожаловать в «Промебель»',
  });
  await expect(welcome).not.toContainText('как начать создание заказа');
  await expect(welcome).not.toContainText('статистикой');
  await welcome.getByRole('button', { name: 'Пропустить' }).click();
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), progressKey))
    .toContain('skipped');

  await page.getByRole('button', { name: /Меню пользователя:/ }).click();
  await page.getByRole('button', { name: 'Пройти обучение' }).click();
  await expect(
    page.getByText('Разделы системы', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('1 из 5', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Далее' }).click();
  await expect(
    page.getByText('Поиск нужного заказа', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Создание заказа', { exact: true })).toHaveCount(
    0,
  );
});

test('remind later postpones onboarding only for the current tab', async ({
  page,
}) => {
  await openAsFirstVisit(page);
  const welcome = page.getByRole('dialog', {
    name: 'Добро пожаловать в «Промебель»',
  });
  await welcome
    .getByRole('button', { name: 'Напомнить позже', exact: true })
    .click();
  await page.reload();
  await expect(welcome).not.toBeVisible();
  expect(
    await page.evaluate((key) => localStorage.getItem(key), progressKey),
  ).toBeNull();
});
