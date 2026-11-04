import type { BlacklistRequest } from '../../apps/frontend/src/api/types';
import { test, expect } from './fixtures';

const request = (
  id: number,
  overrides: Partial<BlacklistRequest> = {},
): BlacklistRequest => ({
  id: `40000000-0000-4000-8000-${String(id).padStart(12, '0')}`,
  customerId: null,
  fullName: `Проверяемый Иван ${id}`,
  lastName: 'Проверяемый',
  firstName: 'Иван',
  middleName: String(id),
  phoneNumber: '+79991112233',
  address: null,
  orderNumber: null,
  reason: 'Нарушение договорённостей',
  createdBy: { id: '1', name: 'Тестовый сотрудник' },
  createdAt: '2026-10-27T10:00:00.000Z',
  status: 'pending',
  reviewedBy: null,
  reviewedAt: null,
  rejectionReason: null,
  entryId: null,
  ...overrides,
});

for (const role of ['designer'] as const) {
  test(`blacklist requests: ${role} submits a request without activating an entry`, async ({
    page,
    api,
  }, info) => {
    api.role = role;
    api.allowMutations = true;
    api.blacklistRequests = [
      request(8, { createdBy: { id: '2', name: 'Другой сотрудник' } }),
    ];
    await page.goto('/blacklist');
    await page
      .getByRole('button', { name: 'Подать заявку', exact: true })
      .click();
    const modal = page.getByRole('dialog', {
      name: 'Заявка на добавление в чёрный список',
    });
    await expect(
      modal.getByText(/только после одобрения администратором/),
    ).toBeVisible();
    await modal.getByRole('tab', { name: 'Новый человек' }).click();
    await modal.getByLabel('Фамилия').fill('Петров');
    await modal.getByLabel('Имя', { exact: true }).fill('Пётр');
    await modal.getByLabel('Телефон').fill('+7 900 111-22-33');
    await modal.getByLabel('Причина', { exact: true }).fill('Проверка заявки');
    api.fail('POST', '/api/v1/blacklist/requests', {
      status: 500,
      message: 'Internal server error',
    });
    await modal.getByRole('button', { name: 'Отправить заявку' }).click();
    await expect(
      modal
        .getByRole('alert')
        .filter({ hasText: 'Не удалось выполнить запрос' }),
    ).toBeVisible();
    await expect(modal.getByLabel('Причина', { exact: true })).toHaveValue(
      'Проверка заявки',
    );
    api.recover('POST', '/api/v1/blacklist/requests');
    await modal.getByRole('button', { name: 'Отправить заявку' }).click();
    await expect(modal).not.toBeVisible();
    await expect(page.getByRole('tab', { name: /^Заявки/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(
      page.getByRole('cell', { name: 'Петров Пётр', exact: true }),
    ).toBeVisible();
    expect(api.blacklist).toHaveLength(1);
    expect(api.blacklistRequests.at(0)?.status).toBe('pending');
    expect(api.mutations.at(-1)?.path).toBe('/api/v1/blacklist/requests');
    if (role === 'designer') {
      await expect(
        page.getByRole('cell', { name: 'Другой сотрудник', exact: true }),
      ).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: /^Одобрить заявку/ }),
      ).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: /^Отклонить заявку/ }),
      ).toHaveCount(0);
      const statuses = await page.evaluate(async () =>
        Promise.all(
          ['approve', 'reject'].map(
            async (action) =>
              (
                await fetch(
                  `/api/v1/blacklist/requests/40000000-0000-4000-8000-000000000008/${action}`,
                  {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ reason: 'Запрещено' }),
                  },
                )
              ).status,
          ),
        ),
      );
      expect(statuses).toEqual([403, 403]);
    }
    await page.screenshot({
      path: info.outputPath(`blacklist-request-${role}.png`),
      fullPage: true,
      animations: 'disabled',
    });
    await page.getByRole('tab', { name: 'Чёрный список', exact: true }).click();
    await expect(
      page.getByRole('cell', { name: 'Петров Пётр', exact: true }),
    ).toHaveCount(0);
  });
}

test('blacklist requests: admin approves and rejects with auditable reasons and error recovery', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  api.blacklistRequests = [request(1), request(2)];
  await page.goto('/blacklist');
  await page.getByRole('tab', { name: 'Заявки (2)' }).click();
  await page
    .getByRole('button', {
      name: 'Одобрить заявку Проверяемый Иван 1',
      exact: true,
    })
    .click();
  const approval = page.getByRole('dialog', { name: 'Одобрить заявку?' });
  await expect(
    approval.getByText('Нарушение договорённостей', { exact: true }),
  ).toBeVisible();
  await approval.getByRole('button', { name: 'Отмена', exact: true }).click();
  expect(api.mutations).toHaveLength(0);
  await page
    .getByRole('button', {
      name: 'Одобрить заявку Проверяемый Иван 1',
      exact: true,
    })
    .click();
  await approval
    .getByRole('button', { name: 'Одобрить и добавить в ЧС' })
    .click();
  await expect(approval).not.toBeVisible();
  await expect(page.getByRole('tab', { name: 'Заявки (1)' })).toBeVisible();
  expect(api.blacklist).toHaveLength(2);
  await page
    .getByRole('button', {
      name: 'Отклонить заявку Проверяемый Иван 2',
      exact: true,
    })
    .click();
  const rejection = page.getByRole('dialog', { name: 'Отклонить заявку?' });
  await rejection
    .getByRole('button', { name: 'Отклонить заявку', exact: true })
    .click();
  await expect(
    rejection.getByText('Укажите причину отклонения.'),
  ).toBeVisible();
  await rejection
    .getByLabel('Причина отклонения')
    .fill('Недостаточно оснований');
  const path = `/api/v1/blacklist/requests/${api.blacklistRequests[1].id}/reject`;
  api.fail('POST', path, { status: 500, message: 'Internal server error' });
  await rejection
    .getByRole('button', { name: 'Отклонить заявку', exact: true })
    .click();
  await expect(rejection.getByRole('alert')).toContainText(
    'Не удалось выполнить запрос',
  );
  await expect(rejection.getByLabel('Причина отклонения')).toHaveValue(
    'Недостаточно оснований',
  );
  await page.screenshot({
    path: info.outputPath('blacklist-request-rejection.png'),
    fullPage: true,
    animations: 'disabled',
  });
  api.recover('POST', path);
  await rejection
    .getByRole('button', { name: 'Отклонить заявку', exact: true })
    .click();
  await expect(rejection).not.toBeVisible();
  await expect(page.getByRole('tab', { name: 'Заявки (0)' })).toBeVisible();
  expect(api.blacklist).toHaveLength(2);
  await page
    .getByRole('button', {
      name: 'Показать подробности заявки Проверяемый Иван 2',
      exact: true,
    })
    .click();
  await expect(
    page.getByText('Недостаточно оснований', { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath('blacklist-request-decisions.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page.getByRole('tab', { name: 'Чёрный список', exact: true }).click();
  await expect(
    page.getByRole('cell', { name: 'Проверяемый Иван 1', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('cell', { name: 'Проверяемый Иван 2', exact: true }),
  ).toHaveCount(0);
});

test('blacklist requests: queue errors recover and stale admin decisions cannot overwrite a review', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  api.blacklistRequests = [request(1)];
  const query = '/api/v1/blacklist/requests';
  api.fail('GET', query, { status: 500, message: 'Internal server error' });
  await page.goto('/blacklist');
  await page.getByRole('tab', { name: /^Заявки/ }).click();
  const panel = page.getByRole('region', {
    name: 'Все заявки в чёрный список',
  });
  await expect(panel.getByRole('alert')).toContainText(
    'Не удалось загрузить заявки.',
    { timeout: 15000 },
  );
  api.recover('GET', query);
  await panel.getByRole('button', { name: 'Повторить' }).click();
  await panel
    .getByRole('button', {
      name: 'Одобрить заявку Проверяемый Иван 1',
      exact: true,
    })
    .click();
  api.blacklistRequests[0] = {
    ...api.blacklistRequests[0],
    status: 'rejected',
    reviewedBy: { id: '2', name: 'Другой администратор' },
    reviewedAt: '2026-10-28T12:00:00.000Z',
    rejectionReason: 'Уже рассмотрена',
  };
  const modal = page.getByRole('dialog', { name: 'Одобрить заявку?' });
  await modal.getByRole('button', { name: 'Одобрить и добавить в ЧС' }).click();
  await expect(modal.getByRole('alert')).toContainText(
    'Заявка уже рассмотрена. Обновите список.',
  );
  await page.screenshot({
    path: info.outputPath('blacklist-request-conflict.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await modal.getByRole('button', { name: 'Отмена', exact: true }).click();
  await expect(
    panel.getByRole('button', { name: /^Одобрить заявку/ }),
  ).toHaveCount(0);
  expect(api.blacklist).toHaveLength(1);
  await page
    .getByRole('combobox', { name: 'Статус заявки' })
    .press('ArrowDown');
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('На рассмотрении', { exact: true })
    .click();
  await expect(
    page.getByText('Заявки не найдены', { exact: true }),
  ).toBeVisible();
});

test('blacklist requests: reviewing the last filtered page resets pagination', async ({
  page,
  api,
}) => {
  api.allowMutations = true;
  api.blacklistRequests = Array.from({ length: 26 }, (_, index) =>
    request(index + 1),
  );
  await page.goto('/blacklist');
  await page.getByRole('tab', { name: /^Заявки/ }).click();
  await page
    .getByRole('combobox', { name: 'Статус заявки' })
    .press('ArrowDown');
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('На рассмотрении', { exact: true })
    .click();
  const panel = page.getByRole('region', {
    name: 'Все заявки в чёрный список',
  });
  await panel.getByLabel('Следующая страница', { exact: true }).click();
  await panel
    .getByRole('button', {
      name: 'Одобрить заявку Проверяемый Иван 26',
      exact: true,
    })
    .click();
  await page
    .getByRole('dialog', { name: 'Одобрить заявку?' })
    .getByRole('button', { name: 'Одобрить и добавить в ЧС' })
    .click();
  await expect(
    page.getByRole('dialog', { name: 'Одобрить заявку?' }),
  ).not.toBeVisible();
  await expect(
    panel.getByRole('cell', { name: 'Проверяемый Иван 1', exact: true }),
  ).toBeVisible();
});

test('blacklist requests: new designer submissions reset filters', async ({
  page,
  api,
}) => {
  api.role = 'designer';
  api.allowMutations = true;
  await page.goto('/blacklist');
  await page.getByRole('tab', { name: /^Заявки/ }).click();
  const panel = page.getByRole('region', {
    name: 'Мои заявки в чёрный список',
  });
  await page
    .getByRole('combobox', { name: 'Статус заявки' })
    .press('ArrowDown');
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('Отклонена', { exact: true })
    .click();
  await expect(
    panel.getByText('Заявки не найдены', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Подать заявку', exact: true })
    .click();
  const modal = page.getByRole('dialog', {
    name: 'Заявка на добавление в чёрный список',
  });
  await modal.getByRole('tab', { name: 'Новый человек' }).click();
  await modal.getByLabel('Фамилия').fill('Новая');
  await modal.getByLabel('Имя', { exact: true }).fill('Заявка');
  await modal.getByLabel('Телефон').fill('+7 900 111-22-33');
  await modal
    .getByLabel('Причина', { exact: true })
    .fill('Новая заявка после фильтра');
  await modal.getByRole('button', { name: 'Отправить заявку' }).click();
  await expect(modal).not.toBeVisible();
  await expect(
    panel.getByRole('cell', { name: 'Новая Заявка', exact: true }),
  ).toBeVisible();
});

test('blacklist approval dialog keeps request details readable', async ({
  page,
  api,
}, info) => {
  api.blacklistRequests = [
    request(1, {
      fullName: 'Васькович Васек',
      lastName: 'Васькович',
      firstName: 'Васек',
      middleName: null,
      phoneNumber: '+79114880238',
      reason: 'Просто так',
      createdBy: { id: '2', name: 'Мария Андреевна Кузнецова' },
    }),
  ];
  await page.goto('/blacklist');
  await page.getByRole('tab', { name: /^Заявки/ }).click();
  await page
    .getByRole('button', {
      name: 'Одобрить заявку Васькович Васек',
      exact: true,
    })
    .click();
  const modal = page.getByRole('dialog', { name: 'Одобрить заявку?' });
  const phone = modal.getByText('+7 (911) 488-02-38', { exact: true });
  await expect(phone).toBeVisible();
  await modal.screenshot({
    path: info.outputPath('blacklist-request-approval.png'),
    animations: 'disabled',
  });
  expect(
    await phone.evaluate(
      (element) =>
        element.getBoundingClientRect().height <=
        Number.parseFloat(getComputedStyle(element).lineHeight) + 1,
    ),
  ).toBe(true);
  expect(
    await modal.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  await expect(
    modal.getByText('Мария Андреевна Кузнецова', { exact: true }),
  ).toBeVisible();
});
