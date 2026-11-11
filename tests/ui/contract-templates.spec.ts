import { test, expect } from './fixtures';

const templates = [
  ['furniture', 'Договор на мебель'],
  ['installment-furniture', 'Договор на мебель в рассрочку'],
  ['services', 'Договор на услуги'],
  ['mattress', 'Договор на матрас'],
  ['legal-furniture', 'Договор на мебель для юридического лица'],
  ['legal-services', 'Договор на услуги для юридического лица'],
  ['mandatory', 'Обязательный договор'],
].map(([id, name]) => ({ id, name, filename: `${id}-contract.docx` }));

test('contract templates fixed catalog downloads, uploads and recovers from errors', async ({
  page,
}, info) => {
  let loadFailure = true;
  let uploadFailure: number | undefined = 400;
  let downloadFailure = false;
  let uploads = 0;
  await page.route('**/api/v1/contract-templates**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/v1/contract-templates' && request.method() === 'GET') {
      return loadFailure
        ? route.fulfill({ status: 500, json: { message: 'Internal error.' } })
        : route.fulfill({ json: templates });
    }
    if (path === '/api/v1/contract-templates/furniture/content') {
      if (request.method() === 'GET') {
        return downloadFailure
          ? route.fulfill({ status: 500, json: { message: 'Internal error.' } })
          : route.fulfill({
              contentType:
                'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              headers: {
                'Content-Disposition':
                  'attachment; filename="furniture-contract.docx"',
              },
              body: 'template',
            });
      }
      if (request.method() === 'PUT') {
        expect(request.headers()['x-csrf-token']).toBeTruthy();
        expect(request.headers()['content-type']).toContain(
          'multipart/form-data',
        );
        expect(request.postData()).toContain('replacement.docx');
        uploads++;
        return uploadFailure
          ? route.fulfill({
              status: uploadFailure,
              json: { message: 'Invalid DOCX.' },
            })
          : route.fulfill({ status: 204 });
      }
    }
    throw new Error(`Unexpected template request: ${request.method()} ${path}`);
  });
  await page.goto('/contract-templates');
  await expect(page.getByRole('alert')).toContainText(
    'Не удалось выполнить запрос.',
  );
  loadFailure = false;
  await page.getByRole('button', { name: 'Повторить загрузку' }).click();
  for (const template of templates) {
    await expect(
      page.getByRole('heading', { name: template.name, exact: true }),
    ).toBeVisible();
  }
  await expect(page.getByRole('button', { name: /Скачать:/ })).toHaveCount(7);
  await expect(page.getByRole('button', { name: /Загрузить:/ })).toHaveCount(7);
  await expect(
    page.getByRole('button', { name: /Добавить|Удалить|Переименовать/ }),
  ).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Открыть разделы управления' })
    .click();
  await expect(
    page.getByRole('link', { name: 'Шаблоны договоров' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Открыть разделы управления' })
    .click();
  const download = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Скачать: Договор на мебель', exact: true })
    .click();
  expect((await download).suggestedFilename()).toBe('furniture-contract.docx');
  downloadFailure = true;
  await page
    .getByRole('button', { name: 'Скачать: Договор на мебель', exact: true })
    .click();
  await expect(page.getByRole('alert')).toBeVisible();
  const input = page.locator('input[type=file]').first();
  await input.setInputFiles({
    name: 'invalid.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('bad'),
  });
  await expect(page.getByRole('alert')).toContainText(
    'Выберите файл DOCX размером до 5 МБ.',
  );
  expect(uploads).toBe(0);
  const file = {
    name: 'replacement.docx',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: Buffer.from('fixture docx'),
  };
  await input.setInputFiles(file);
  await expect(page.getByRole('alert')).toContainText(
    'Некорректный шаблон DOCX.',
  );
  await page.screenshot({
    path: info.outputPath('contract-templates-error.png'),
    fullPage: true,
    animations: 'disabled',
  });
  uploadFailure = 413;
  await input.setInputFiles(file);
  await expect(page.getByRole('alert')).toContainText(
    'Максимальный размер — 5 МБ.',
  );
  uploadFailure = undefined;
  await input.setInputFiles(file);
  await expect(page.getByText('Шаблон договора загружен.')).toBeVisible();
  expect(uploads).toBe(3);
  await page.mouse.move(0, 0);
  await expect(page.getByText('Шаблон договора загружен.')).toBeHidden();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('contract-templates.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

test('contract templates page denies designer and anonymous access', async ({
  page,
  api,
}) => {
  api.role = 'designer';
  await page.goto('/contract-templates');
  await expect(page).toHaveURL(/\/orders$/);
  await expect(
    page.getByRole('link', { name: 'Шаблоны договоров' }),
  ).toHaveCount(0);
  expect(api.mutations).toHaveLength(0);
  api.fail('GET', '/api/v1/auth/me', {
    status: 401,
    message: 'Session expired.',
  });
  await page.reload();
  await page.goto('/contract-templates');
  await expect(page).toHaveURL(/\/login$/);
});
