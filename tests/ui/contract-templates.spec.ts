import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';
import type { components } from '../../apps/frontend/src/api/schema';
type Variable = components['schemas']['ContractVariableDto'];
type Candidate = components['schemas']['TemplateCandidateDto'];
type Revision = components['schemas']['TemplateRevisionDto'];
const templates = [
  ['furniture', 'Договор на мебель'],
  ['installment-furniture', 'Договор на мебель в рассрочку'],
  ['services', 'Договор на услуги'],
  ['mattress', 'Договор на матрас'],
  ['legal-furniture', 'Договор на мебель для юридического лица'],
  ['legal-services', 'Договор на услуги для юридического лица'],
  ['mandatory', 'Обязательный договор'],
].map(([id, name]) => ({
  id,
  name,
  filename: `${id}-contract.docx`,
  version: 0,
}));
const file = {
  name: 'replacement.docx',
  mimeType:
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  buffer: Buffer.from('fixture docx'),
};

async function templateFixture(page: Page) {
  const state = {
    templates: structuredClone(templates),
    variables: [
      {
        id: 'contract_number',
        key: 'contract_number',
        label: 'Номер договора',
        source: 'builtin',
        type: 'text',
        value: null,
        version: null,
        availableIn: templates.map((item) => item.id),
        usedBy: ['furniture'],
      },
      {
        id: 'seller_legal_name',
        key: 'seller_legal_name',
        label: 'Юридическое наименование продавца',
        source: 'factory',
        type: 'text',
        value: 'ООО «Фабрика»',
        version: null,
        availableIn: ['furniture'],
        usedBy: ['furniture'],
      },
    ] as Variable[],
    candidate: undefined as Candidate | undefined,
    candidateVariables: ['contract_number'],
    candidateExpiresAt: '2099-01-01T12:00:00Z',
    history: [] as Revision[],
    historyFailure: false,
    restoreFailure: false,
    loadFailure: false,
    uploadFailure: undefined as number | undefined,
    uploadMessage: 'Неизвестные переменные: custom_unknown.',
    referenceVariables: undefined as string[] | undefined,
    previewFailure: false,
    staleActivation: false,
    creates: 0,
    uploads: 0,
    previews: 0,
    activations: 0,
  };
  await page.route('**/api/v1/contract-templates**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace('/api/v1/contract-templates', '');
    const method = req.method();
    const failure = (status: number, message: string) =>
      route.fulfill({ status, json: { message } });
    if (method !== 'GET') expect(req.headers()['x-csrf-token']).toBeTruthy();
    if (path === '' && method === 'GET')
      return state.loadFailure
        ? failure(500, 'Internal error.')
        : route.fulfill({ json: state.templates });
    if (path === '/furniture/revisions' && method === 'GET') {
      if (state.historyFailure) return failure(500, 'Internal error.');
      const cursor = url.searchParams.get('beforeVersion');
      const rows = state.history
        .filter((item) => cursor === null || item.version < Number(cursor))
        .sort((a, b) => b.version - a.version);
      return route.fulfill({
        json: {
          currentVersion: state.templates[0].version,
          items: rows.slice(0, 20),
          nextBeforeVersion: rows.length > 20 ? rows[19].version : null,
        },
      });
    }
    const revisionPath = path.match(
      /^\/furniture\/revisions\/(\d+)\/(content|restore)$/,
    );
    if (revisionPath) {
      const version = Number(revisionPath[1]);
      if (!state.history.some((item) => item.version === version))
        return failure(404, 'Версия шаблона не найдена.');
      if (method === 'GET' && revisionPath[2] === 'content')
        return route.fulfill({
          contentType: file.mimeType,
          headers: {
            'Content-Disposition': `attachment; filename="furniture-v${version}.docx"`,
          },
          body: 'historical DOCX',
        });
      if (method === 'POST' && revisionPath[2] === 'restore') {
        if (state.restoreFailure)
          return failure(400, 'Неизвестные переменные: custom_deleted.');
        state.candidate = {
          id: '44444444-4444-4444-8444-444444444444',
          templateId: 'furniture',
          previewReady: false,
          expiresAt: state.candidateExpiresAt,
          variables: ['contract_number', 'seller_legal_name'],
          originalFilename: `furniture-v${version}.docx`,
          restoredFromVersion: version,
        };
        return route.fulfill({ json: state.candidate });
      }
    }
    if (path === '/variables') {
      if (method === 'GET') return route.fulfill({ json: state.variables });
      if (method === 'POST') {
        state.creates++;
        const body = req.postDataJSON() as {
          key: string;
          label: string;
          type: Variable['type'];
          value: string;
        };
        if (state.variables.some((item) => item.key === body.key))
          return failure(
            409,
            'Переменная с таким плейсхолдером уже существует.',
          );
        const variable: Variable = {
          ...body,
          id: '11111111-1111-4111-8111-111111111111',
          source: 'custom',
          version: 0,
          availableIn: templates.map((item) => item.id),
          usedBy: [],
        };
        state.variables.push(variable);
        return route.fulfill({ status: 201, json: variable });
      }
    }
    if (path.startsWith('/variables/')) {
      const variable = state.variables.find(
        (item) => item.id === path.split('/')[2],
      );
      if (!variable) return failure(404, 'Переменная не найдена.');
      if (method === 'PATCH') {
        const body = req.postDataJSON() as {
          label: string;
          value: string;
          version: number;
        };
        expect(Object.keys(body).sort()).toEqual(['label', 'value', 'version']);
        if (body.version !== variable.version)
          return failure(
            409,
            'Переменная уже изменена. Обновите список и повторите действие.',
          );
        Object.assign(variable, body, { version: body.version + 1 });
        return route.fulfill({ json: variable });
      }
      if (method === 'DELETE') {
        if (variable.usedBy.length)
          return failure(
            409,
            'Переменная используется в действующих шаблонах. Сначала замените эти шаблоны.',
          );
        expect(url.searchParams.get('version')).toBe(String(variable.version));
        state.variables = state.variables.filter((item) => item !== variable);
        return route.fulfill({ status: 204 });
      }
    }
    if (path === '/furniture/content') {
      if (method === 'GET')
        return route.fulfill({
          contentType:
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          headers: {
            'Content-Disposition':
              'attachment; filename="furniture-contract.docx"',
          },
          body: 'template',
        });
      if (method === 'PUT') {
        state.uploads++;
        expect(req.headers()['content-type']).toContain('multipart/form-data');
        expect(req.postData()).toContain('replacement.docx');
        if (state.uploadFailure)
          return failure(state.uploadFailure, state.uploadMessage);
        state.candidate = {
          id: '22222222-2222-4222-8222-222222222222',
          templateId: 'furniture',
          previewReady: false,
          expiresAt: state.candidateExpiresAt,
          variables: state.candidateVariables,
          referenceVariables: state.referenceVariables,
        };
        return route.fulfill({ json: state.candidate });
      }
    }
    if (path === `/furniture/candidates/${state.candidate?.id}/preview`) {
      if (method === 'POST') {
        state.previews++;
        if (state.previewFailure)
          return failure(
            400,
            'Не удалось сформировать тестовый PDF. Проверьте шаблон и повторите попытку.',
          );
        state.candidate!.previewReady = true;
        return route.fulfill({ json: state.candidate });
      }
      if (method === 'GET')
        return route.fulfill({
          contentType: 'application/pdf',
          headers: {
            'Content-Disposition': 'attachment; filename="test-furniture.pdf"',
          },
          body: '%PDF-1.4\n%%EOF\n',
        });
    }
    if (
      path === `/furniture/candidates/${state.candidate?.id}/activate` &&
      method === 'POST'
    ) {
      if (state.staleActivation)
        return failure(
          409,
          'Настройки или шаблон изменились. Сформируйте тестовый PDF заново.',
        );
      state.activations++;
      state.templates[0].version++;
      state.history.push({
        version: state.templates[0].version,
        publishedAt: '2026-11-12T12:00:00Z',
        recordedAt: '2026-11-12T12:00:00Z',
        publisherName: 'Тестовый С.',
        originalFilename:
          state.candidate?.originalFilename ?? 'replacement.docx',
        changeNote: req.postDataJSON()?.changeNote || null,
        restoredFromVersion: state.candidate?.restoredFromVersion ?? null,
      });
      return route.fulfill({ status: 204 });
    }
    throw new Error(`Unexpected template request: ${method} ${path}`);
  });
  return state;
}

async function screenshot(page: Page, path: string) {
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({ path, fullPage: true, animations: 'disabled' });
}

test('contract templates validate candidates, preview before activation and recover from stale settings', async ({
  page,
}, info) => {
  const state = await templateFixture(page);
  state.loadFailure = true;
  await page.goto('/contract-templates');
  await expect(page.getByRole('alert')).toContainText(
    'Не удалось выполнить запрос.',
  );
  state.loadFailure = false;
  await page
    .getByRole('button', { name: 'Повторить загрузку', exact: true })
    .click();
  await expect(page.getByRole('button', { name: /Скачать:/ })).toHaveCount(7);
  await expect(page.getByRole('button', { name: /Загрузить:/ })).toHaveCount(7);
  const download = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Скачать: Договор на мебель', exact: true })
    .click();
  expect((await download).suggestedFilename()).toBe('furniture-contract.docx');
  const input = page.locator('input[type=file]').first();
  await input.setInputFiles({ ...file, name: 'invalid.pdf' });
  await expect(page.getByRole('alert')).toContainText('Выберите файл DOCX');
  expect(state.uploads).toBe(0);
  state.uploadFailure = 400;
  await input.setInputFiles(file);
  await expect(page.getByRole('alert')).toContainText(
    'Неизвестные переменные: custom_unknown.',
  );
  state.uploadFailure = 413;
  await input.setInputFiles(file);
  await expect(page.getByRole('alert')).toContainText(
    'Максимальный размер — 5 МБ.',
  );
  state.uploadFailure = undefined;
  await input.setInputFiles(file);
  await expect(
    page.getByText('Загружен черновик. Действующий шаблон пока не изменён.'),
  ).toBeVisible();
  const activate = page.getByRole('button', {
    name: 'Опубликовать: Договор на мебель',
    exact: true,
  });
  await expect(activate).toBeDisabled();
  expect(state.activations).toBe(0);
  state.previewFailure = true;
  await page
    .getByRole('button', {
      name: 'Тестовый PDF: Договор на мебель',
      exact: true,
    })
    .click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Не удалось сформировать' }),
  ).toBeVisible();
  await expect(activate).toBeDisabled();
  state.previewFailure = false;
  async function preview() {
    const pdf = page.waitForEvent('download');
    await page
      .getByRole('button', {
        name: 'Тестовый PDF: Договор на мебель',
        exact: true,
      })
      .click();
    expect((await pdf).suggestedFilename()).toBe('test-furniture.pdf');
    await expect(activate).toBeDisabled();
    await page
      .getByRole('checkbox', {
        name: 'Я проверил тестовый PDF и изменения шаблона',
      })
      .check();
    await expect(activate).toBeEnabled();
  }
  await preview();
  await screenshot(page, info.outputPath('contract-template-candidate.png'));
  state.staleActivation = true;
  await activate.click();
  await page.getByRole('button', { name: 'Опубликовать', exact: true }).click();
  await expect(
    page
      .getByRole('alert')
      .filter({ hasText: 'Настройки или шаблон изменились.' }),
  ).toBeVisible();
  await expect(activate).toBeDisabled();
  await screenshot(page, info.outputPath('contract-template-stale.png'));
  state.staleActivation = false;
  await preview();
  await activate.click();
  await page.getByRole('button', { name: 'Опубликовать', exact: true }).click();
  await expect(page.getByText('Шаблон договора опубликован.')).toBeVisible();
  expect(state.activations).toBe(1);
  await expect(page.getByText('Действующая версия: 1')).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(page.getByText('Шаблон договора опубликован.')).toBeHidden();
  await screenshot(page, info.outputPath('contract-templates.png'));
});

test('contract variables suggest stable keys, preserve drafts, copy placeholders and restrict deletion by usage', async ({
  page,
  context,
}, info) => {
  const state = await templateFixture(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/contract-templates');
  await page.getByRole('tab', { name: 'Плейсхолдеры' }).click();
  await expect(
    page.getByRole('link', { name: 'Изменить настройки фабрики' }),
  ).toHaveCount(0);
  const automatic = page.getByRole('row').filter({ hasText: 'Номер договора' });
  await expect(automatic).toContainText('Подставляется из договора');
  await expect(
    automatic.getByRole('button', { name: /^Изменить:/ }),
  ).toHaveCount(0);
  await expect(
    automatic.getByRole('button', { name: /^Удалить:/ }),
  ).toHaveCount(0);
  await page
    .getByRole('combobox', { name: 'Группа плейсхолдеров' })
    .press('ArrowDown');
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('Автоматические значения', { exact: true })
    .click();
  await expect(automatic).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Изменить: Юридическое наименование продавца',
      exact: true,
    }),
  ).toHaveCount(0);
  await screenshot(page, info.outputPath('contract-placeholder-automatic.png'));
  await page
    .getByRole('combobox', { name: 'Группа плейсхолдеров' })
    .press('ArrowDown');
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('Все плейсхолдеры', { exact: true })
    .click();
  await page.getByRole('button', { name: 'Добавить плейсхолдер' }).click();
  const form = page.getByRole('dialog', { name: 'Новый плейсхолдер' });
  await form
    .getByLabel('Название плейсхолдера', { exact: true })
    .fill('Гарантийный срок');
  await expect(
    form.getByLabel('Имя плейсхолдера', { exact: true }),
  ).toHaveValue('custom_garantiynyy_srok');
  await form
    .getByLabel('Имя плейсхолдера', { exact: true })
    .fill('custom_warranty_months');
  await form.getByLabel('Тип значения', { exact: true }).press('ArrowDown');
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('Число', { exact: true })
    .click();
  await form.getByLabel('Значение плейсхолдера', { exact: true }).fill('1e2');
  await form.getByRole('button', { name: 'Сохранить плейсхолдер' }).click();
  await expect(
    form.getByText('Введите число: до 20 цифр до запятой и до 6 после неё.'),
  ).toBeVisible();
  expect(state.creates).toBe(0);
  await form.getByLabel('Значение плейсхолдера', { exact: true }).fill('24,5');
  await expect(
    form.getByText('Введите число: до 20 цифр до запятой и до 6 после неё.'),
  ).toBeHidden();
  await expect(
    form.getByRole('button', { name: 'Сохранить плейсхолдер' }),
  ).toBeInViewport();
  await expect(
    form.getByRole('button', { name: 'Закрыть', exact: true }),
  ).toBeInViewport();
  await screenshot(page, info.outputPath('contract-variable-create.png'));
  await form.getByRole('button', { name: 'Сохранить плейсхолдер' }).click();
  await expect(form).toHaveCount(0);
  expect(state.variables.at(-1)?.value).toBe('24.5');
  await page
    .getByRole('textbox', { name: 'Поиск плейсхолдеров' })
    .fill('custom_warranty');
  await page
    .getByRole('button', { name: 'Скопировать: Гарантийный срок', exact: true })
    .click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    '{{custom_warranty_months}}',
  );
  await page
    .getByRole('button', { name: 'Изменить: Гарантийный срок', exact: true })
    .click();
  const edit = page.getByRole('dialog', {
    name: 'Изменить плейсхолдер',
  });
  await expect(
    edit.getByLabel('Имя плейсхолдера', { exact: true }),
  ).toBeDisabled();
  await expect(edit.getByLabel('Тип значения', { exact: true })).toBeDisabled();
  await edit.getByLabel('Значение плейсхолдера', { exact: true }).fill('36');
  Object.assign(state.variables.at(-1)!, { version: 1, value: '30' });
  await edit.getByRole('button', { name: 'Сохранить плейсхолдер' }).click();
  await expect(edit.getByRole('alert')).toContainText(
    'Переменная уже изменена.',
  );
  await expect(
    edit.getByLabel('Значение плейсхолдера', { exact: true }),
  ).toHaveValue('36');
  await edit
    .getByRole('button', { name: 'Обновить список', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Изменить: Гарантийный срок', exact: true })
    .click();
  await expect(
    page.getByLabel('Значение плейсхолдера', { exact: true }),
  ).toHaveValue('30');
  await page.getByLabel('Значение плейсхолдера', { exact: true }).fill('36');
  await page.getByRole('button', { name: 'Сохранить плейсхолдер' }).click();
  await expect(edit).toHaveCount(0);
  state.variables.at(-1)!.usedBy = ['furniture'];
  await page.reload();
  await page.getByRole('tab', { name: 'Плейсхолдеры' }).click();
  await page
    .getByRole('textbox', { name: 'Поиск плейсхолдеров' })
    .fill('custom_warranty');
  await expect(
    page.getByRole('button', {
      name: 'Удалить: Гарантийный срок',
      exact: true,
    }),
  ).toBeDisabled();
  await page
    .getByRole('button', {
      name: 'Использование: Гарантийный срок',
      exact: true,
    })
    .click();
  await expect(
    page.getByText(
      'Удаление доступно после замены всех использующих плейсхолдер шаблонов.',
    ),
  ).toBeVisible();
  await page
    .getByRole('button', {
      name: 'Закрыть использование: Гарантийный срок',
      exact: true,
    })
    .click();
  await screenshot(page, info.outputPath('contract-variable-used.png'));
  state.variables.at(-1)!.usedBy = [];
  await page.reload();
  await page.getByRole('tab', { name: 'Плейсхолдеры' }).click();
  await page
    .getByRole('textbox', { name: 'Поиск плейсхолдеров' })
    .fill('custom_warranty');
  await page
    .getByRole('button', { name: 'Удалить: Гарантийный срок', exact: true })
    .click();
  await page.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(page.getByText('Плейсхолдеры не найдены')).toBeVisible();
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

test('seller settings edit in the variable catalog without changing calculation settings', async ({
  page,
  api,
}, info) => {
  const state = await templateFixture(page);
  api.allowMutations = true;
  api.settings.prepaymentPercent = null;
  api.settings.installmentPrepaymentPercent = null;
  api.settings.assemblyPercent = null;
  state.variables[1].value = api.settings.sellerLegalName;
  state.variables.push({
    id: 'seller_director_name',
    key: 'seller_director_name',
    label: 'ФИО генерального директора продавца',
    source: 'factory',
    type: 'text',
    value: api.settings.sellerDirectorName,
    version: null,
    availableIn: ['furniture'],
    usedBy: ['furniture'],
  });
  const sellerFields = {
    seller_inn_kpp: { name: 'sellerInnKpp', label: 'ИНН и КПП продавца' },
    seller_ogrn: { name: 'sellerOgrn', label: 'ОГРН продавца' },
    seller_bik: { name: 'sellerBik', label: 'БИК продавца' },
    seller_correspondent_account: {
      name: 'sellerCorrespondentAccount',
      label: 'Корреспондентский счёт продавца',
    },
    seller_settlement_account: {
      name: 'sellerSettlementAccount',
      label: 'Расчётный счёт продавца',
    },
    seller_bank_name: { name: 'sellerBankName', label: 'Банк продавца' },
    seller_legal_address: {
      name: 'sellerLegalAddress',
      label: 'Юридический адрес продавца',
    },
    seller_phone_numbers: {
      name: 'sellerPhoneNumbers',
      label: 'Телефоны продавца',
    },
  } as const;
  for (const [key, field] of Object.entries(sellerFields))
    state.variables.push({
      id: key,
      key,
      label: field.label,
      source: 'factory',
      type: 'text',
      value: null,
      version: null,
      availableIn: ['furniture'],
      usedBy: ['furniture'],
    });
  let failure = false;
  const writes: Record<string, unknown>[] = [];
  await page.route('**/api/v1/factory-settings/seller', async (route) => {
    expect(route.request().method()).toBe('PATCH');
    expect(route.request().headers()['x-csrf-token']).toBeTruthy();
    const body = route
      .request()
      .postDataJSON() as components['schemas']['UpdateSellerSettingsDto'];
    expect(Object.keys(body).sort()).toEqual(
      [
        'sellerLegalName',
        'sellerDirectorName',
        ...Object.values(sellerFields).map((field) => field.name),
        'version',
      ].sort(),
    );
    if (failure)
      return route.fulfill({
        status: 500,
        json: { message: 'Internal server error.' },
      });
    if (body.version !== api.settings.version)
      return route.fulfill({
        status: 409,
        json: { message: 'Настройки уже изменены другим администратором.' },
      });
    writes.push(body);
    api.settings = { ...api.settings, ...body, version: body.version + 1 };
    state.variables.find((item) => item.key === 'seller_legal_name')!.value =
      body.sellerLegalName;
    state.variables.find((item) => item.key === 'seller_director_name')!.value =
      body.sellerDirectorName;
    for (const [key, field] of Object.entries(sellerFields))
      state.variables.find((item) => item.key === key)!.value =
        body[field.name] ?? null;
    return route.fulfill({ json: api.settings });
  });
  await page.goto('/contract-templates');
  await page.getByRole('tab', { name: 'Плейсхолдеры' }).click();
  await page
    .getByRole('button', {
      name: 'Изменить: Юридическое наименование продавца',
      exact: true,
    })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Реквизиты продавца',
    exact: true,
  });
  await expect(
    dialog.getByLabel('Юридическое наименование продавца', { exact: true }),
  ).toHaveValue(api.settings.sellerLegalName);
  await dialog
    .getByLabel('Юридическое наименование продавца', { exact: true })
    .fill(' ');
  await dialog.getByRole('button', { name: 'Сохранить реквизиты' }).click();

  await expect(
    dialog.getByText('Укажите юридическое наименование продавца.'),
  ).toBeVisible();
  expect(writes).toHaveLength(0);
  await dialog
    .getByLabel('Юридическое наименование продавца', { exact: true })
    .fill('ООО «Новые реквизиты»');
  await dialog
    .getByLabel('ФИО генерального директора', { exact: true })
    .fill('Иванов Иван Иванович');
  failure = true;
  await dialog.getByRole('button', { name: 'Сохранить реквизиты' }).click();
  await page
    .getByRole('button', {
      name: 'Сохранить для новых документов',
      exact: true,
    })
    .click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Не удалось выполнить запрос.',
  );
  await expect(
    dialog.getByLabel('ФИО генерального директора', { exact: true }),
  ).toHaveValue('Иванов Иван Иванович');
  failure = false;
  api.settings.version++;
  api.settings.sellerDirectorName = 'Сидоров Сидор Сидорович';
  await dialog.getByRole('button', { name: 'Сохранить реквизиты' }).click();
  await page
    .getByRole('button', {
      name: 'Сохранить для новых документов',
      exact: true,
    })
    .click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Реквизиты уже изменены',
  );
  await expect(
    dialog.getByRole('button', { name: 'Сохранить реквизиты' }),
  ).toBeDisabled();
  await dialog
    .getByRole('button', { name: 'Загрузить актуальные реквизиты' })
    .click();
  await expect(
    dialog.getByLabel('ФИО генерального директора', { exact: true }),
  ).toHaveValue('Сидоров Сидор Сидорович');
  await dialog
    .getByLabel('Юридическое наименование продавца', { exact: true })
    .fill('ООО «Новые реквизиты»');
  await dialog
    .getByLabel('ФИО генерального директора', { exact: true })
    .fill('Иванов Иван Иванович');
  await expect(
    dialog.getByRole('button', { name: 'Сохранить реквизиты' }),
  ).toBeInViewport();
  await dialog.getByLabel('ИНН и КПП продавца', { exact: true }).fill('   ');
  await dialog.getByLabel('БИК продавца', { exact: true }).fill('044525225');
  await dialog
    .getByLabel('ОГРН продавца', { exact: true })
    .fill('1027700123456');
  await dialog
    .getByLabel('Банк продавца', { exact: true })
    .fill('Банк для договоров');
  await screenshot(page, info.outputPath('seller-settings-editor.png'));
  await dialog.getByRole('button', { name: 'Сохранить реквизиты' }).click();
  await page
    .getByRole('button', {
      name: 'Сохранить для новых документов',
      exact: true,
    })
    .click();
  await expect(dialog).toHaveCount(0);
  expect(writes).toHaveLength(1);
  expect(api.settings.sellerBik).toBe('044525225');
  expect(api.settings.sellerOgrn).toBe('1027700123456');
  expect(api.settings.sellerInnKpp).toBeNull();
  expect(api.settings.prepaymentPercent).toBeNull();
  expect(api.settings.installmentPrepaymentPercent).toBeNull();
  expect(api.settings.assemblyPercent).toBeNull();
  await expect(
    page.getByRole('table').getByText('ООО «Новые реквизиты»', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('{{seller_legal_name}}', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Удалить: Юридическое наименование продавца',
      exact: true,
    }),
  ).toHaveCount(0);
  await page
    .getByRole('textbox', { name: 'Поиск плейсхолдеров' })
    .fill('seller_bik');
  await expect(page.getByRole('table')).toContainText('044525225');
  await page
    .getByRole('button', { name: 'Изменить: БИК продавца', exact: true })
    .click();
  await expect(dialog.getByLabel('БИК продавца', { exact: true })).toHaveValue(
    '044525225',
  );
  await dialog.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await screenshot(page, info.outputPath('seller-placeholder-value.png'));
  await page.goto('/app-settings');
  await expect(
    page.getByLabel('Юридическое наименование продавца', { exact: true }),
  ).toHaveCount(0);
  for (const [name, value] of [
    ['Процент предоплаты', '70'],
    ['Процент предоплаты при рассрочке', '50'],
    ['Процент стоимости сборки', '8'],
    ['Процент стоимости подъёма', '1'],
  ] as const)
    await page.getByLabel(name, { exact: true }).fill(value);
  await page.getByRole('button', { name: 'Сохранить настройки' }).click();
  await expect(page.getByText('Настройки фабрики сохранены.')).toBeVisible();
  expect(api.settings.sellerLegalName).toBe('ООО «Новые реквизиты»');
  expect(api.settings.sellerDirectorName).toBe('Иванов Иван Иванович');
  expect(api.mutations.at(-1)?.body).not.toHaveProperty('sellerLegalName');
  await page.reload();
  await page.goto('/contract-templates');
  await page.getByRole('tab', { name: 'Плейсхолдеры' }).click();
  await page
    .getByRole('button', {
      name: 'Изменить: ФИО генерального директора продавца',
      exact: true,
    })
    .click();
  await expect(
    page.getByLabel('ФИО генерального директора', { exact: true }),
  ).toHaveValue('Иванов Иван Иванович');
});

test('contract placeholders open for the selected template with grouped used and available views', async ({
  page,
  context,
}, info) => {
  const state = await templateFixture(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  state.variables.push(
    {
      id: 'customer_full_name',
      key: 'customer_full_name',
      label: 'ФИО покупателя',
      source: 'builtin',
      type: 'text',
      value: null,
      version: null,
      availableIn: ['furniture'],
      usedBy: ['furniture'],
    },
    {
      id: 'customer_legal_name',
      key: 'customer_legal_name',
      label: 'Наименование организации',
      source: 'builtin',
      type: 'text',
      value: null,
      version: null,
      availableIn: ['legal-furniture'],
      usedBy: ['legal-furniture'],
    },
    {
      id: '22222222-2222-4222-8222-222222222223',
      key: 'custom_warranty_months',
      label: 'Гарантийный срок',
      source: 'custom',
      type: 'number',
      value: '24.5',
      version: 0,
      availableIn: templates.map((item) => item.id),
      usedBy: [],
    },
  );
  let failed = true;
  await page.route('**/api/v1/contract-templates/variables', async (route) => {
    expect(route.request().method()).toBe('GET');
    return failed
      ? route.fulfill({ status: 500, json: { message: 'Internal error.' } })
      : route.fulfill({ json: state.variables });
  });
  await page.goto('/contract-templates');
  await page
    .getByRole('button', {
      name: 'Плейсхолдеры: Договор на мебель',
      exact: true,
    })
    .click();
  const drawer = page.getByRole('dialog', {
    name: 'Плейсхолдеры договора',
    exact: true,
  });
  await expect(drawer.getByRole('alert')).toContainText(
    'Не удалось выполнить запрос.',
  );
  failed = false;
  await drawer
    .getByRole('button', { name: 'Повторить загрузку плейсхолдеров' })
    .click();
  await expect(
    drawer.getByRole('heading', { name: 'Договор на мебель', exact: true }),
  ).toBeVisible();
  await expect(
    drawer.getByRole('tab', { name: 'В шаблоне · 3', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(
    drawer.getByRole('tab', { name: 'Все доступные · 4', exact: true }),
  ).toBeVisible();
  await expect(drawer.locator('.ant-collapse-header')).toHaveCount(3);
  for (const header of await drawer.locator('.ant-collapse-header').all()) {
    await expect(header).toHaveAttribute('aria-expanded', 'false');
  }
  await screenshot(
    page,
    info.outputPath('contract-placeholders-collapsed.png'),
  );
  await drawer.getByRole('button', { name: /Договор 1$/ }).click();
  await drawer.getByRole('button', { name: /Покупатель 1$/ }).click();
  await expect(
    drawer.getByRole('button', {
      name: 'Скопировать: Наименование организации',
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    drawer.getByRole('button', {
      name: 'Скопировать: Гарантийный срок',
      exact: true,
    }),
  ).toHaveCount(0);
  await drawer
    .getByRole('button', { name: 'Скопировать: Номер договора', exact: true })
    .click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    '{{contract_number}}',
  );
  await drawer.locator('summary').filter({ hasText: 'Номер договора' }).click();
  await expect(
    drawer.getByText('Пример: НШ2801', { exact: true }),
  ).toBeVisible();
  await expect(
    drawer.getByRole('button', {
      name: 'Скопировать: ФИО покупателя',
      exact: true,
    }),
  ).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(
    page.getByText('Плейсхолдер скопирован.', { exact: true }),
  ).toBeHidden();
  await screenshot(page, info.outputPath('contract-placeholders-grouped.png'));
  await drawer
    .getByRole('textbox', { name: 'Поиск плейсхолдеров' })
    .fill('24,5');
  await expect(drawer.getByText('Плейсхолдеры не найдены')).toBeVisible();
  await drawer
    .getByRole('button', { name: 'Искать среди всех доступных' })
    .click();
  await expect(
    drawer.getByRole('button', {
      name: 'Скопировать: Гарантийный срок',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    drawer.getByRole('button', {
      name: 'Скопировать: Номер договора',
      exact: true,
    }),
  ).toHaveCount(0);
  await drawer
    .locator('summary')
    .filter({ hasText: 'Гарантийный срок' })
    .click();
  await expect(
    drawer.getByText('Значение: 24,5', { exact: true }),
  ).toBeVisible();
  await screenshot(page, info.outputPath('contract-placeholders-search.png'));
  await drawer
    .getByRole('button', { name: 'Закрыть плейсхолдеры', exact: true })
    .click();
  await expect(drawer).toHaveCount(0);
  await page
    .getByRole('button', {
      name: 'Плейсхолдеры: Договор на мебель для юридического лица',
      exact: true,
    })
    .click();
  await expect(
    drawer.getByRole('heading', {
      name: 'Договор на мебель для юридического лица',
      exact: true,
    }),
  ).toBeVisible();
  for (const header of await drawer.locator('.ant-collapse-header').all()) {
    await expect(header).toHaveAttribute('aria-expanded', 'false');
  }
  await drawer.getByRole('button', { name: /Покупатель 1$/ }).click();
  await expect(
    drawer.getByRole('button', {
      name: 'Скопировать: Наименование организации',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    drawer.getByRole('button', {
      name: 'Скопировать: ФИО покупателя',
      exact: true,
    }),
  ).toHaveCount(0);
  await drawer
    .getByRole('button', { name: 'Закрыть плейсхолдеры', exact: true })
    .click();
  await page.getByRole('tab', { name: 'Плейсхолдеры' }).click();
  await expect(
    page.getByRole('button', {
      name: 'Скопировать: Номер договора',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Скопировать: ФИО покупателя',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Скопировать: Гарантийный срок',
      exact: true,
    }),
  ).toBeVisible();
});

test('contract settings stay compact with pagination, usage details and long values', async ({
  page,
}, info) => {
  const state = await templateFixture(page);
  state.variables.push({
    id: 'seller_director_name',
    key: 'seller_director_name',
    label: 'ФИО генерального директора продавца',
    source: 'factory',
    type: 'text',
    value: 'Иванов Иван Иванович',
    version: null,
    availableIn: templates.map((item) => item.id),
    usedBy: templates.map((item) => item.id),
  });
  const longValue = 'Инструкция для обращения.\n'.repeat(12);
  for (let index = 0; index < 18; index++)
    state.variables.push({
      id: `33333333-3333-4333-8333-${String(index).padStart(12, '0')}`,
      key:
        index === 0
          ? `custom_${'warranty_'.repeat(6)}key`
          : `custom_setting_${index}`,
      label: `Своя настройка ${index + 1}`,
      source: 'custom',
      type: index === 0 ? 'multiline' : 'text',
      value: index === 0 ? longValue : `Значение ${index + 1}`,
      version: 0,
      availableIn: templates.map((item) => item.id),
      usedBy: index === 0 ? templates.map((item) => item.id) : [],
    });
  await page.goto('/contract-templates');
  await page.getByRole('tab', { name: 'Плейсхолдеры' }).click();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.locator('.ant-table-tbody tr[data-row-key]')).toHaveCount(
    info.project.name === 'mobile' ? 6 : 10,
  );
  await expect(
    page.getByRole('button', {
      name: 'Изменить: Своя настройка 9',
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByText('Всего плейсхолдеров: 21', { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('table')
      .getByText('Договор на услуги для юридического лица', { exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole('button', {
      name: 'Использование: Своя настройка 1',
      exact: true,
    })
    .click();
  await expect(
    page
      .getByRole('tooltip')
      .getByText('Договор на услуги для юридического лица', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', {
      name: 'Закрыть использование: Своя настройка 1',
      exact: true,
    })
    .click();
  await page
    .getByRole('button', {
      name: 'Показать значение: Своя настройка 1',
      exact: true,
    })
    .click();
  await expect(page.locator('.contract-variable-full-value')).toHaveText(
    longValue,
  );
  await page
    .getByRole('button', {
      name: 'Закрыть значение: Своя настройка 1',
      exact: true,
    })
    .click();
  await expect(page.locator('.contract-variable-full-value')).toBeHidden();
  await screenshot(page, info.outputPath('contract-settings-table.png'));
  await expect(page.getByTitle('Next Page', { exact: true })).toHaveCount(0);
  await page.locator('.ant-pagination-next button').click();
  await expect(
    page.getByRole('button', {
      name: 'Изменить: Своя настройка 9',
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole('textbox', { name: 'Поиск плейсхолдеров' })
    .fill('Своя настройка 1');
  await expect(
    page.getByRole('button', {
      name: 'Изменить: Своя настройка 1',
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole('textbox', { name: 'Поиск плейсхолдеров' })
    .fill('несуществующая настройка');
  await expect(
    page.getByText('Плейсхолдеры не найдены', { exact: true }),
  ).toBeVisible();
});

test('contract safety reviews shared value impact and protects unsaved edits', async ({
  page,
}, info) => {
  const state = await templateFixture(page);
  state.variables.push({
    id: '33333333-3333-4333-8333-333333333333',
    key: 'custom_warranty_months',
    label: 'Гарантийный срок, месяцев',
    source: 'custom',
    type: 'number',
    value: '6',
    version: 0,
    availableIn: templates.map((item) => item.id),
    usedBy: ['furniture', 'services'],
  });
  await page.goto('/contract-templates');
  await page.getByRole('tab', { name: 'Плейсхолдеры' }).click();
  await expect(
    page.getByText('Общее значение · системный').first(),
  ).toBeVisible();
  await page
    .getByRole('button', {
      name: 'Изменить: Гарантийный срок, месяцев',
      exact: true,
    })
    .click();
  const editor = page.getByRole('dialog', {
    name: 'Изменить плейсхолдер',
    exact: true,
  });
  await editor
    .getByLabel('Значение плейсхолдера', { exact: true })
    .fill('12,500');
  await expect(editor.getByLabel('Предпросмотр значения')).toHaveText('12,5');
  await editor.getByRole('button', { name: 'Отмена', exact: true }).click();
  const discard = page.getByRole('dialog', { name: 'Закрыть без сохранения?' });
  await discard
    .getByRole('button', { name: 'Продолжить редактирование' })
    .click();
  await expect(
    editor.getByLabel('Значение плейсхолдера', { exact: true }),
  ).toHaveValue('12,500');
  await editor
    .getByRole('button', { name: 'Сохранить плейсхолдер', exact: true })
    .click();
  const impact = page.getByRole('dialog', {
    name: 'Изменить значение для новых документов?',
  });
  await expect(impact).toContainText('Затронуто шаблонов: 2.');
  await expect(
    impact.getByText('Договор на услуги', { exact: true }),
  ).toBeVisible();
  await expect(impact.locator('del')).toHaveText('6');
  await expect(impact.getByLabel('Новое значение')).toHaveText('12,5');
  expect(state.variables.at(-1)?.value).toBe('6');
  await screenshot(page, info.outputPath('contract-shared-impact.png'));
  await impact
    .getByRole('button', { name: 'Вернуться к редактированию' })
    .click();
  expect(state.variables.at(-1)?.value).toBe('6');
  await editor
    .getByRole('button', { name: 'Сохранить плейсхолдер', exact: true })
    .click();
  await page
    .getByRole('button', {
      name: 'Сохранить для новых документов',
      exact: true,
    })
    .click();
  await expect(editor).toHaveCount(0);
  expect(state.variables.at(-1)?.value).toBe('12.5');
  await page
    .getByRole('button', {
      name: 'Изменить: Гарантийный срок, месяцев',
      exact: true,
    })
    .click();
  await editor
    .getByLabel('Название плейсхолдера', { exact: true })
    .fill('Срок гарантии, месяцев');
  await editor
    .getByRole('button', { name: 'Сохранить плейсхолдер', exact: true })
    .click();
  await expect(editor).toHaveCount(0);
  await expect(impact).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Добавить плейсхолдер', exact: true })
    .click();
  const duplicate = page.getByRole('dialog', {
    name: 'Новый плейсхолдер',
    exact: true,
  });
  await duplicate
    .getByLabel('Название плейсхолдера', { exact: true })
    .fill('Срок гарантии, месяцев');
  await expect(
    duplicate.getByText('Плейсхолдер с таким названием уже есть'),
  ).toBeVisible();
  await duplicate.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await page
    .getByRole('button', { name: 'Закрыть без сохранения', exact: true })
    .click();
  await expect(duplicate).toHaveCount(0);
  expect(state.creates).toBe(0);
});

test('contract safety restores draft review after reload but requires a fresh PDF and explicit publication', async ({
  page,
}, info) => {
  const state = await templateFixture(page);
  await page.goto('/contract-templates');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await expect(
    page.getByText('Из нового файла удалены плейсхолдеры'),
  ).toBeVisible();
  await expect(
    page
      .locator('.contract-template-review')
      .getByText('Юридическое наименование продавца', { exact: true }),
  ).toBeVisible();
  const publish = page.getByRole('button', {
    name: 'Опубликовать: Договор на мебель',
    exact: true,
  });
  await expect(publish).toBeDisabled();
  const download = page.waitForEvent('download');
  await page
    .getByRole('button', {
      name: 'Тестовый PDF: Договор на мебель',
      exact: true,
    })
    .click();
  await download;
  await page
    .getByRole('checkbox', {
      name: 'Я проверил тестовый PDF и изменения шаблона',
    })
    .check();
  await page.getByText('Показать PDF в браузере', { exact: true }).click();
  await expect(
    page.getByTitle('Тестовый PDF — Договор на мебель', { exact: true }),
  ).toHaveAttribute('src', /^blob:/);
  await expect(publish).toBeEnabled();
  await page.reload();
  await expect(
    page.getByText('Загружен черновик. Действующий шаблон пока не изменён.'),
  ).toBeVisible();
  await expect(publish).toBeDisabled();
  await expect(
    page.getByRole('checkbox', {
      name: 'Я проверил тестовый PDF и изменения шаблона',
    }),
  ).toHaveCount(0);
  expect(state.activations).toBe(0);
  await screenshot(page, info.outputPath('contract-restored-draft.png'));
  const refreshed = page.waitForEvent('download');
  await page
    .getByRole('button', {
      name: 'Тестовый PDF: Договор на мебель',
      exact: true,
    })
    .click();
  await refreshed;
  await page
    .getByRole('checkbox', {
      name: 'Я проверил тестовый PDF и изменения шаблона',
    })
    .check();
  await publish.click();
  const confirmation = page.getByRole('dialog', {
    name: 'Опубликовать новую версию шаблона?',
  });
  await expect(confirmation).toContainText('replacement.docx');
  await expect(confirmation).toContainText('Версия: 0 → 1');
  await confirmation
    .getByRole('button', { name: 'Вернуться к проверке' })
    .click();
  expect(state.activations).toBe(0);
  await publish.click();
  await page.getByRole('button', { name: 'Опубликовать', exact: true }).click();
  await expect(page.getByText('Шаблон договора опубликован.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Действующая версия: 1')).toBeVisible();
  await expect(
    page.getByText('Загружен черновик. Действующий шаблон пока не изменён.'),
  ).toHaveCount(0);
});

test('contract safety warns about empty templates and prevents publishing an expired draft', async ({
  page,
}, info) => {
  const state = await templateFixture(page);
  state.candidateVariables = [];
  const now = new Date('2026-11-12T12:00:00Z');
  state.candidateExpiresAt = new Date(now.getTime() + 60_000).toISOString();
  await page.clock.install({ time: now });
  await page.goto('/contract-templates');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await expect(
    page.getByText('В файле нет плейсхолдеров', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Из нового файла удалены плейсхолдеры', { exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(60_001);
  await expect(
    page.getByText('Срок действия черновика истёк', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Тестовый PDF: Договор на мебель',
      exact: true,
    }),
  ).toBeDisabled();
  await expect(
    page.getByRole('button', {
      name: 'Опубликовать: Договор на мебель',
      exact: true,
    }),
  ).toBeDisabled();
  expect(state.activations).toBe(0);
  await screenshot(page, info.outputPath('contract-expired-draft.png'));
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Договор на мебель', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Загружен черновик. Действующий шаблон пока не изменён.'),
  ).toHaveCount(0);
});

test('contract history paginates versions, preserves active files and restores through PDF review', async ({
  page,
}, info) => {
  const state = await templateFixture(page);
  state.templates[0].version = 22;
  state.history = Array.from({ length: 23 }, (_, version) => ({
    version,
    publishedAt: version ? '2026-11-10T12:00:00Z' : null,
    recordedAt: '2026-11-10T12:00:00Z',
    publisherName: version ? 'Иванов Иван Иванович' : null,
    originalFilename: version ? `furniture-v${version}.docx` : null,
    changeNote:
      version === 21 ? 'Исправлено оформление\nПроверены суммы' : null,
    restoredFromVersion: null,
  }));
  state.historyFailure = true;
  await page.goto('/contract-templates');
  await page
    .getByRole('button', { name: 'История: Договор на мебель', exact: true })
    .click();
  const history = page.getByRole('dialog', {
    name: 'История версий шаблона',
    exact: true,
  });
  await expect(history.getByRole('alert')).toContainText(
    'Не удалось выполнить запрос.',
  );
  state.historyFailure = false;
  await history
    .getByRole('button', { name: 'Повторить загрузку истории' })
    .click();
  await expect(history.getByRole('article')).toHaveCount(20);
  await expect(
    history.getByRole('button', {
      name: 'Восстановить версию 22',
      exact: true,
    }),
  ).toBeDisabled();
  await history
    .getByRole('button', { name: 'Показать более ранние версии' })
    .click();
  await expect(history.getByRole('article')).toHaveCount(23);
  const baseline = history.getByRole('article', {
    name: 'Версия 0',
    exact: true,
  });
  await expect(baseline).toContainText('Дата публикации неизвестна');
  await expect(baseline).toContainText('Автор: неизвестен');
  const download = page.waitForEvent('download');
  await baseline
    .getByRole('button', { name: 'Скачать DOCX версии 0', exact: true })
    .click();
  expect((await download).suggestedFilename()).toBe('furniture-v0.docx');
  await baseline
    .getByRole('button', { name: 'Восстановить версию 0', exact: true })
    .click();
  await page
    .getByRole('dialog', { name: 'Восстановить версию 0?' })
    .getByRole('button', { name: 'Отмена', exact: true })
    .click();
  expect(state.candidate).toBeUndefined();
  state.restoreFailure = true;
  await baseline
    .getByRole('button', { name: 'Восстановить версию 0', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Создать черновик', exact: true })
    .click();
  await expect(history.getByRole('alert')).toContainText(
    'Неизвестные переменные: custom_deleted.',
  );
  expect(state.templates[0].version).toBe(22);
  state.restoreFailure = false;
  await baseline.scrollIntoViewIfNeeded();
  await screenshot(page, info.outputPath('contract-history-legacy.png'));
  await baseline
    .getByRole('button', { name: 'Восстановить версию 0', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Создать черновик', exact: true })
    .click();
  await expect(history).toHaveCount(0);
  await expect(
    page.getByText('Черновик из версии 0', { exact: true }),
  ).toBeVisible();
  const publish = page.getByRole('button', {
    name: 'Опубликовать: Договор на мебель',
    exact: true,
  });
  await expect(publish).toBeDisabled();
  const pdf = page.waitForEvent('download');
  await page
    .getByRole('button', {
      name: 'Тестовый PDF: Договор на мебель',
      exact: true,
    })
    .click();
  await pdf;
  await page
    .getByRole('checkbox', {
      name: 'Я проверил тестовый PDF и изменения шаблона',
    })
    .check();
  await page
    .getByRole('textbox', { name: 'Комментарий к публикации', exact: true })
    .fill('Восстановлено оформление версии 0');
  await publish.click();
  const confirm = page.getByRole('dialog', {
    name: 'Опубликовать новую версию шаблона?',
  });
  await expect(confirm).toContainText('Версия: 22 → 23');
  await expect(confirm).toContainText('Восстановлено оформление версии 0');
  await confirm
    .getByRole('button', { name: 'Опубликовать', exact: true })
    .click();
  await expect(page.getByText('Шаблон договора опубликован.')).toBeVisible();
  await page
    .getByRole('button', { name: 'История: Договор на мебель', exact: true })
    .click();
  await expect(
    history.getByRole('article', { name: 'Версия 23', exact: true }),
  ).toContainText('Восстановлена из версии 0');
  await expect(
    history.getByRole('article', { name: 'Версия 23', exact: true }),
  ).toContainText('Восстановлено оформление версии 0');
  await expect(page.getByText('Шаблон договора опубликован.')).toBeHidden();
  await screenshot(page, info.outputPath('contract-history-published.png'));
});

test('contract guidance suggests only compatible placeholder corrections and opens shared values', async ({
  page,
  context,
}, info) => {
  const state = await templateFixture(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  state.variables.push(
    {
      id: 'customer_full_name',
      key: 'customer_full_name',
      label: 'ФИО покупателя',
      source: 'builtin',
      type: 'text',
      value: null,
      version: null,
      availableIn: ['furniture'],
      usedBy: ['furniture'],
    },
    {
      id: 'customer_legal_name',
      key: 'customer_legal_name',
      label: 'Наименование покупателя',
      source: 'builtin',
      type: 'text',
      value: null,
      version: null,
      availableIn: ['legal-furniture'],
      usedBy: ['legal-furniture'],
    },
  );
  state.uploadFailure = 400;
  state.uploadMessage =
    'Неизвестные переменные: customer_full_nmae, customer_legal_name.';
  await page.goto('/contract-templates');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await expect(page.getByText('Возможно, вы имели в виду:')).toBeVisible();
  await expect(
    page.getByText('Не подходит для этого вида договора.', { exact: false }),
  ).toContainText('Договор на мебель для юридического лица');
  await expect(
    page.getByRole('button', {
      name: 'Скопировать: Наименование покупателя',
      exact: true,
    }),
  ).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Скопировать: ФИО покупателя', exact: true })
    .click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    '{{customer_full_name}}',
  );
  await expect(
    page.getByText('Плейсхолдер скопирован.', { exact: true }),
  ).toBeHidden();
  await screenshot(
    page,
    info.outputPath('contract-placeholder-corrections.png'),
  );
  expect(state.activations).toBe(0);
  state.uploadMessage = 'Не заполнены переменные: seller_legal_name.';
  await page.locator('input[type=file]').first().setInputFiles(file);
  await expect(
    page.getByText('Не задано значение: Юридическое наименование продавца.'),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Заполнить общее значение', exact: true })
    .click();
  await expect(
    page.getByRole('tab', { name: 'Плейсхолдеры', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(
    page.getByRole('button', {
      name: 'Изменить: Юридическое наименование продавца',
      exact: true,
    }),
  ).toBeVisible();
});

test('contract guidance compares new templates with the bundled reference without inventing mandatory fields', async ({
  page,
}, info) => {
  const state = await templateFixture(page);
  state.referenceVariables = [
    'contract_number',
    'contract_date',
    'seller_legal_name',
  ];
  await page.goto('/contract-templates');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page
    .getByRole('button', {
      name: /Сверка с исходным DOCX: отсутствуют плейсхолдеры/,
    })
    .click();
  await expect(page.getByText('Не найдены: 1', { exact: true })).toHaveCount(2);
  await expect(
    page.getByText(
      'Это ориентир по исходному шаблону приложения, а не юридическая проверка.',
      { exact: false },
    ),
  ).toBeVisible();
  await screenshot(page, info.outputPath('contract-reference-coverage.png'));
  const download = page.waitForEvent('download');
  await page
    .getByRole('button', {
      name: 'Тестовый PDF: Договор на мебель',
      exact: true,
    })
    .click();
  await download;
  await page
    .getByRole('checkbox', {
      name: 'Я проверил тестовый PDF и изменения шаблона',
    })
    .check();
  await expect(
    page.getByRole('button', {
      name: 'Опубликовать: Договор на мебель',
      exact: true,
    }),
  ).toBeEnabled();
  expect(state.activations).toBe(0);
});
