const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const request = require('supertest');
const PizZip = require('pizzip');
const { configureApi } = require('../dist/create-app');
const {
  ContractTemplatesController,
} = require('../dist/modules/documents/contract-templates.controller');
const {
  ContractTemplatesService,
  TEMPLATE_MAX_BYTES,
} = require('../dist/modules/documents/contract-templates.service');
const {
  candidateTemplatePath,
} = require('../dist/modules/documents/contract-templates');
const {
  canonicalVariableValue,
  formatVariableValue,
  fillTemplate,
  validateTemplate,
  compileTemplate,
} = require('../dist/modules/documents/contract-template-values');
const {
  SessionGuard,
  RolesGuard,
} = require('../dist/modules/auth/session.guard');
const { PrismaService } = require('../dist/prisma/prisma.service');
const { Prisma } = require('../dist/generated/prisma/client');
const {
  DocumentsService,
} = require('../dist/modules/documents/documents.service');
const {
  DocumentsController,
} = require('../dist/modules/documents/documents.controller');

function inMemoryPrisma() {
  const variables = new Map();
  const states = new Map();
  const revisions = new Map();
  let usages = [];
  const copy = (value) => (value ? structuredClone(value) : null);
  const fail = (code) => {
    throw new Prisma.PrismaClientKnownRequestError('Fixture conflict.', {
      code,
      clientVersion: 'test',
    });
  };
  const settings = {
    id: 1,
    sellerLegalName: 'ООО «Тестовый продавец»',
    sellerDirectorName: 'Тестовый Директор',
    sellerBik: '044525225',
    version: 0,
  };
  const prisma = {
    user: {
      findUnique: async ({ where }) =>
        ['1', '2', '3'].includes(String(where.id))
          ? {
              id: where.id,
              firstName: 'Тестовый',
              lastName: 'Сотрудник',
              middleName: null,
              email: 'employee@example.test',
              createdAt: new Date('2026-10-10'),
              role: String(where.id) === '2' ? 'designer' : 'admin',
            }
          : null,
    },
    factorySettings: { findUnique: async () => copy(settings) },
    contractTemplateVariable: {
      findMany: async () =>
        [...variables.values()]
          .map(copy)
          .sort((a, b) => a.key.localeCompare(b.key)),
      findUnique: async ({ where }) => copy(variables.get(where.id)),
      create: async ({ data }) => {
        if ([...variables.values()].some((item) => item.key === data.key))
          fail('P2002');
        const value = {
          version: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        variables.set(value.id, value);
        return copy(value);
      },
      update: async ({ where, data }) => {
        const old = variables.get(where.id);
        if (!old || old.version !== where.version) fail('P2025');
        const updated = { ...old, ...data, version: old.version + 1 };
        variables.set(old.id, updated);
        return copy(updated);
      },
      delete: async ({ where }) => {
        const old = variables.get(where.id);
        if (!old || old.version !== where.version) fail('P2025');
        if (usages.some((item) => item.variableId === old.id)) fail('P2003');
        variables.delete(old.id);
        return copy(old);
      },
    },
    contractTemplateState: {
      findMany: async () => [...states.values()].map(copy),
      findUnique: async ({ where }) => copy(states.get(where.id)),
      create: async ({ data }) => {
        if (states.has(data.id)) fail('P2002');
        const state = { ...data, version: 1, updatedAt: new Date() };
        states.set(data.id, state);
        return copy(state);
      },
      update: async ({ where, data }) => {
        const old = states.get(where.id);
        if (!old || old.version !== where.version) fail('P2025');
        const state = {
          ...old,
          ...data,
          version: old.version + 1,
          updatedAt: new Date(),
        };
        states.set(old.id, state);
        return copy(state);
      },
    },
    contractTemplateRevision: {
      findMany: async ({ where, take }) =>
        [...revisions.values()]
          .filter(
            (row) =>
              row.templateId === where.templateId &&
              (!where.version || row.version < where.version.lt),
          )
          .sort((a, b) => b.version - a.version)
          .slice(0, take)
          .map(copy),
      findUnique: async ({ where }) =>
        copy(
          revisions.get(
            `${where.templateId_version.templateId}:${where.templateId_version.version}`,
          ),
        ),
      create: async ({ data }) => {
        const key = `${data.templateId}:${data.version}`;
        if (revisions.has(key)) fail('P2002');
        const row = {
          publishedAt: null,
          publisherName: null,
          originalFilename: null,
          changeNote: null,
          restoredFromVersion: null,
          recordedAt: new Date(),
          ...data,
        };
        revisions.set(key, row);
        return copy(row);
      },
      createMany: async ({ data, skipDuplicates }) => {
        for (const row of data) {
          if (
            skipDuplicates &&
            revisions.has(`${row.templateId}:${row.version}`)
          )
            continue;
          await prisma.contractTemplateRevision.create({ data: row });
        }
        return { count: data.length };
      },
    },
    contractTemplateVariableUsage: {
      findMany: async ({ where } = {}) =>
        usages
          .filter((item) => !where || item.variableId === where.variableId)
          .map(copy),
      deleteMany: async ({ where }) => {
        usages = usages.filter((item) => item.templateId !== where.templateId);
        return { count: 1 };
      },
      createMany: async ({ data }) => {
        usages.push(...data);
        return { count: data.length };
      },
    },
    $transaction: async (run) => run(prisma),
  };
  return { prisma, settings };
}
function appendVariable(content, tag) {
  const zip = new PizZip(content);
  zip.file(
    'word/document.xml',
    zip
      .file('word/document.xml')
      .asText()
      .replace(
        '</w:body>',
        `<w:p><w:r><w:t>{{${tag}}}</w:t></w:r></w:p></w:body>`,
      ),
  );
  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

test('custom values preserve exact decimal strings, plain text and scalar-only DOCX snapshots', async () => {
  assert.equal(canonicalVariableValue('number', '-0.000'), '0');
  assert.equal(canonicalVariableValue('number', '123.4500'), '123.45');
  assert.equal(
    formatVariableValue({ type: 'number', value: '9007199254740993.123456' }),
    `${new Intl.NumberFormat('ru-RU').format(9007199254740993n)},123456`,
  );
  assert.throws(() => canonicalVariableValue('number', '1e6'));
  assert.throws(() => canonicalVariableValue('text', 'a\nb'));
  const original = await readFile('templates/mandatory-contract.docx');
  for (const tag of [
    '@contract_number',
    '#contract_number',
    'contract_number + 1',
    'constructor',
  ])
    assert.throws(() =>
      validateTemplate(appendVariable(original, tag), ['contract_number']),
    );
  const template = appendVariable(original, 'custom_text');
  const values = {
    contract_number: 'TEST',
    contract_date: '15 января 2026',
    total_amount: '1 000',
    customer_display_name: 'Тест',
    custom_text: '<текст> & значение\nВторая строка',
  };
  const filled = fillTemplate(template, values, true);
  assert.deepEqual(filled.variablesSnapshot, values);
  const text = new PizZip(filled.docx).file('word/document.xml').asText();
  assert.match(text, /ТЕСТОВЫЙ ДОКУМЕНТ/);
  assert.match(text, /&lt;текст&gt; &amp; значение/);
  assert.throws(() =>
    fillTemplate(template, { ...values, custom_text: undefined }),
  );
});

test('template administration enforces permissions, candidate ownership, validation, stale previews and usage restrictions without a database', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'promebel-templates-'));
  const previous = {
    override: process.env.DOCUMENT_TEMPLATE_OVERRIDE_DIR,
    converter: process.env.LIBREOFFICE_BINARY,
  };
  process.env.DOCUMENT_TEMPLATE_OVERRIDE_DIR = directory;
  const converter = join(directory, 'soffice');
  await writeFile(
    converter,
    `#!/usr/bin/env node
const { writeFileSync } = require('node:fs'); const { join } = require('node:path');
writeFileSync(join(process.argv[process.argv.indexOf('--outdir') + 1], 'contract.pdf'), '%PDF-1.4\\n%%EOF\\n');
`,
    { mode: 0o700 },
  );
  process.env.LIBREOFFICE_BINARY = converter;
  const fixture = inMemoryPrisma();
  class TestModule {}
  Module({
    controllers: [ContractTemplatesController, DocumentsController],
    providers: [
      ContractTemplatesService,
      SessionGuard,
      RolesGuard,
      { provide: PrismaService, useValue: fixture.prisma },
      {
        provide: DocumentsService,
        useValue: { check: async () => ({ orderVersion: 0, warnings: [] }) },
      },
    ],
  })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false });
  app.use((req, _res, next) => {
    req.session = { userId: req.get('x-test-user') };
    next();
  });
  configureApi(app);
  try {
    await app.init();
    const server = app.getHttpServer();
    const root = '/api/v1/contract-templates';
    for (const [user, status] of [
      ['', 401],
      ['999', 401],
      ['1', 200],
      ['2', 200],
    ]) {
      for (const path of ['check', 'mandatory/check'])
        await request(server)
          .get(
            `/api/v1/contracts/11111111-1111-4111-8111-111111111111/documents/${path}`,
          )
          .set('x-test-user', user)
          .expect(status);
    }
    const service = app.get(ContractTemplatesService);
    const path = `${root}/furniture/content`;
    const original = await readFile('templates/furniture-contract.docx');
    for (const [user, status] of [
      ['', 401],
      ['999', 401],
      ['2', 403],
    ]) {
      for (const target of [
        root,
        path,
        `${root}/variables`,
        `${root}/furniture/revisions`,
        `${root}/furniture/revisions/0/content`,
      ])
        await request(server)
          .get(target)
          .set('x-test-user', user)
          .expect(status);
      await request(server)
        .post(`${root}/furniture/revisions/0/restore`)
        .set('x-test-user', user)
        .expect(status);
      await request(server)
        .put(path)
        .set('x-test-user', user)
        .attach('file', original, 'test.docx')
        .expect(status);
      await request(server)
        .post(`${root}/variables`)
        .set('x-test-user', user)
        .send({})
        .expect(status);
      for (const method of ['patch', 'delete']) {
        const client = request(server);
        await client[method](
          `${root}/variables/11111111-1111-4111-8111-111111111111`,
        )
          .set('x-test-user', user)
          .send({})
          .expect(status);
      }
      for (const operation of ['preview', 'activate'])
        await request(server)
          .post(
            `${root}/furniture/candidates/11111111-1111-4111-8111-111111111111/${operation}`,
          )
          .set('x-test-user', user)
          .expect(status);
    }
    const list = (
      await request(server).get(root).set('x-test-user', '1').expect(200)
    ).body;
    assert.equal(list.length, 7);
    const initialCatalog = (
      await request(server)
        .get(`${root}/variables`)
        .set('x-test-user', '1')
        .expect(200)
    ).body;
    const assembly = initialCatalog.find(
      (item) => item.key === 'factory_assembly_percent',
    );
    assert.equal(assembly.source, 'factory');
    assert.equal(assembly.value, null);
    assert.equal(assembly.availableIn.length, 7);
    const sellerBik = initialCatalog.find((item) => item.key === 'seller_bik');
    assert.equal(sellerBik.source, 'factory');
    assert.equal(sellerBik.value, '044525225');
    assert.equal(
      initialCatalog.find((item) => item.key === 'seller_ogrn').value,
      null,
    );
    const missingSetting = (
      await request(server)
        .put(path)
        .set('x-test-user', '1')
        .attach(
          'file',
          appendVariable(original, 'factory_assembly_percent'),
          'test.docx',
        )
        .expect(200)
    ).body;
    const missingPreview = await request(server)
      .post(`${root}/furniture/candidates/${missingSetting.id}/preview`)
      .set('x-test-user', '1')
      .expect(400);
    assert.match(
      missingPreview.body.message,
      /Не заполнены переменные: factory_assembly_percent/,
    );
    for (const item of list) {
      const content = await readFile(join('templates', item.filename));
      const candidate = (
        await request(server)
          .put(`${root}/${item.id}/content`)
          .set('x-test-user', '1')
          .attach('file', content, item.filename)
          .expect(200)
      ).body;
      assert.equal(candidate.previewReady, false);
      assert.deepEqual((await service.download(item.id)).content, content);
      await request(server)
        .post(`${root}/${item.id}/candidates/${candidate.id}/activate`)
        .set('x-test-user', '1')
        .expect(409);
    }
    const input = {
      key: 'custom_warranty_months',
      label: 'Гарантийный срок',
      type: 'number',
      value: '24.000',
    };
    const variable = (
      await request(server)
        .post(`${root}/variables`)
        .set('x-test-user', '1')
        .send(input)
        .expect(201)
    ).body;
    assert.equal(variable.value, '24');
    await request(server)
      .post(`${root}/variables`)
      .set('x-test-user', '1')
      .send(input)
      .expect(409);
    await request(server)
      .post(`${root}/variables`)
      .set('x-test-user', '1')
      .send({ ...input, key: 'contract_number' })
      .expect(400);
    await request(server)
      .patch(`${root}/variables/${variable.id}`)
      .set('x-test-user', '1')
      .send({
        label: input.label,
        value: '25',
        version: 0,
        key: 'custom_other',
      })
      .expect(400);
    const content = appendVariable(original, input.key);
    const candidate = (
      await request(server)
        .put(path)
        .set('x-test-user', '1')
        .attach('file', content, 'test.docx')
        .expect(200)
    ).body;
    const candidateRoot = `${root}/furniture/candidates/${candidate.id}`;
    assert.deepEqual(candidate.referenceVariables, [
      ...compileTemplate(original).tags,
    ]);
    assert.equal(candidate.referenceVariables.includes(input.key), false);
    await request(server)
      .post(`${candidateRoot}/preview`)
      .set('x-test-user', '3')
      .expect(404);
    await request(server)
      .get(`${candidateRoot}/preview`)
      .set('x-test-user', '1')
      .expect(409);
    process.env.LIBREOFFICE_BINARY = join(directory, 'missing-converter');
    await request(server)
      .post(`${candidateRoot}/preview`)
      .set('x-test-user', '1')
      .expect(400);
    assert.deepEqual((await service.download('furniture')).content, original);
    process.env.LIBREOFFICE_BINARY = converter;
    await request(server)
      .post(`${candidateRoot}/preview`)
      .set('x-test-user', '1')
      .expect(200);
    await request(server)
      .get(`${candidateRoot}/preview`)
      .set('x-test-user', '1')
      .expect(200)
      .expect('Content-Type', /application\/pdf/);
    await request(server)
      .patch(`${root}/variables/${variable.id}`)
      .set('x-test-user', '1')
      .send({ label: input.label, value: '36', version: 0 })
      .expect(200);
    await request(server)
      .patch(`${root}/variables/${variable.id}`)
      .set('x-test-user', '1')
      .send({ label: input.label, value: '48', version: 0 })
      .expect(409);
    await request(server)
      .post(`${candidateRoot}/activate`)
      .set('x-test-user', '1')
      .expect(409);
    await request(server)
      .post(`${candidateRoot}/preview`)
      .set('x-test-user', '1')
      .expect(200);
    fixture.settings.version++;
    await request(server)
      .post(`${candidateRoot}/activate`)
      .set('x-test-user', '1')
      .expect(409);
    await request(server)
      .post(`${candidateRoot}/preview`)
      .set('x-test-user', '1')
      .expect(200);
    for (const changeNote of [null, 42, 'x'.repeat(1001)]) {
      await request(server)
        .post(`${candidateRoot}/activate`)
        .set('x-test-user', '1')
        .send({ changeNote })
        .expect(400);
    }
    await request(server)
      .post(`${candidateRoot}/activate`)
      .set('x-test-user', '1')
      .send({ changeNote: 'Проверены реквизиты' })
      .expect(204);
    const history = (
      await request(server)
        .get(`${root}/furniture/revisions`)
        .set('x-test-user', '1')
        .expect(200)
    ).body;
    assert.deepEqual(
      history.items.map((row) => row.version),
      [1, 0],
    );
    assert.equal(history.items[0].changeNote, 'Проверены реквизиты');
    assert.equal(history.items[0].publisherName, 'Сотрудник Тестовый');
    assert.equal(history.items[1].publishedAt, null);
    assert.equal(Object.hasOwn(history.items[0], 'storageReference'), false);
    const older = (
      await request(server)
        .get(`${root}/furniture/revisions?beforeVersion=1`)
        .set('x-test-user', '1')
        .expect(200)
    ).body;
    assert.deepEqual(
      older.items.map((row) => row.version),
      [0],
    );
    await request(server)
      .get(`${root}/furniture/revisions?beforeVersion=-1`)
      .set('x-test-user', '1')
      .expect(400);
    await request(server)
      .get(`${root}/furniture/revisions/99/content`)
      .set('x-test-user', '1')
      .expect(404);
    await request(server)
      .get(`${root}/furniture/revisions/0/content`)
      .set('x-test-user', '1')
      .expect(200);
    const restored = (
      await request(server)
        .post(`${root}/furniture/revisions/0/restore`)
        .set('x-test-user', '1')
        .expect(200)
    ).body;
    assert.equal(restored.restoredFromVersion, 0);
    assert.equal(restored.previewReady, false);
    await request(server)
      .post(`${root}/furniture/candidates/${restored.id}/activate`)
      .set('x-test-user', '1')
      .expect(409);
    assert.deepEqual(
      (await new ContractTemplatesService(fixture.prisma).download('furniture'))
        .content,
      content,
    );
    const render = await service.forRendering('furniture');
    assert.equal(render.options.customValues.custom_warranty_months, '36');
    const catalog = (
      await request(server)
        .get(`${root}/variables`)
        .set('x-test-user', '1')
        .expect(200)
    ).body;
    assert.deepEqual(catalog.find((item) => item.key === input.key).usedBy, [
      'furniture',
    ]);
    await request(server)
      .delete(`${root}/variables/${variable.id}?version=1`)
      .set('x-test-user', '1')
      .expect(409);
    for (const [data, filename] of [
      [Buffer.from('invalid'), 'test.docx'],
      [original, 'test.pdf'],
      [Buffer.alloc(0), 'empty.docx'],
      [appendVariable(original, 'custom_unknown'), 'unknown.docx'],
    ])
      await request(server)
        .put(path)
        .set('x-test-user', '1')
        .attach('file', data, filename)
        .expect(400);
    await request(server)
      .put(path)
      .set('x-test-user', '1')
      .attach('file', Buffer.alloc(TEMPLATE_MAX_BYTES + 1), 'large.docx')
      .expect(413);
    await request(server)
      .put(`${root}/unknown/content`)
      .set('x-test-user', '1')
      .attach('file', original, 'test.docx')
      .expect(404);
    // Replacement without the custom variable releases its active usage.
    const clean = (
      await request(server)
        .put(path)
        .set('x-test-user', '1')
        .attach('file', original, 'test.docx')
        .expect(200)
    ).body;
    const cleanRoot = `${root}/furniture/candidates/${clean.id}`;
    await request(server)
      .post(`${cleanRoot}/preview`)
      .set('x-test-user', '1')
      .expect(200);
    await request(server)
      .post(`${cleanRoot}/activate`)
      .set('x-test-user', '1')
      .expect(204);
    await request(server)
      .delete(`${root}/variables/${variable.id}?version=1`)
      .set('x-test-user', '1')
      .expect(204);
    const stored = JSON.parse(
      await readFile(candidateTemplatePath(candidate.id, 'json'), 'utf8'),
    );
    await writeFile(
      candidateTemplatePath(candidate.id, 'json'),
      JSON.stringify({ ...stored, expiresAt: '2000-01-01T00:00:00Z' }),
    );
    await request(server)
      .post(`${candidateRoot}/preview`)
      .set('x-test-user', '1')
      .expect(409);
    await request(server)
      .post(root)
      .set('x-test-user', '1')
      .send({ id: 'new' })
      .expect(404);
  } finally {
    await app.close();
    for (const [name, value] of [
      ['DOCUMENT_TEMPLATE_OVERRIDE_DIR', previous.override],
      ['LIBREOFFICE_BINARY', previous.converter],
    ]) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await rm(directory, { recursive: true, force: true });
  }
});

test('order document metadata identifies main and mandatory PDFs without exposing storage or snapshots', () => {
  const { publicOrder } = require('../dist/modules/orders/order.presenter');
  const timestamp = new Date('2026-11-12T09:30:00.000Z');
  const document = {
    id: 'document-main',
    kind: 'main',
    revision: 3,
    generatedAt: timestamp,
    templateVersion: 'managed:fixture',
    storageReference: 'private/path',
    variablesSnapshot: { private: 'value' },
  };
  const contract = {
    id: 'contract',
    kind: 'furniture',
    number: 'ТЕСТ-1',
    totalAmount: new Prisma.Decimal('100'),
    requiredPrepayment: new Prisma.Decimal('50'),
    paymentScheme: 'regular',
    issuedAt: null,
    mandatoryIssuedAt: timestamp,
    payments: [],
    documents: [
      document,
      { ...document, id: 'document-mandatory', kind: 'mandatory', revision: 2 },
    ],
    mattressDetails: null,
    installmentPlan: null,
  };
  const order = {
    contracts: [contract],
    liftingCost: new Prisma.Decimal('0'),
    customer: { _count: { orders: 1 }, updatedAt: timestamp },
    createdBy: {
      id: 1n,
      lastName: 'Тестовый',
      firstName: 'Иван',
      middleName: null,
      role: 'admin',
    },
    orderDate: timestamp,
    deliveryDateFrom: timestamp,
    deliveryDateTo: timestamp,
  };
  const result = publicOrder(order).contracts[0];
  assert.deepEqual(result.latestDocument, {
    id: 'document-main',
    revision: 3,
    generatedAt: timestamp.toISOString(),
    templateVersion: 'managed:fixture',
  });
  assert.equal(result.issuedAt, null);
  assert.equal(result.latestMandatoryDocument.revision, 2);
  assert.equal(result.latestMandatoryDocument.id, 'document-mandatory');
  const empty = publicOrder({
    ...order,
    contracts: [{ ...contract, documents: [] }],
  }).contracts[0];
  assert.equal(empty.latestDocument, null);
  assert.equal(empty.latestMandatoryDocument, null);
});

test('document preflight warns only for used missing snapshot fields and preserves zero values without generating files', async () => {
  const original = await readFile('templates/furniture-contract.docx');
  const zip = new PizZip(original);
  const keys = [
    'customer_email',
    'customer_address',
    'floor',
    'seller_bank_name',
    'factory_prepayment_percent',
    'custom_zero',
    'custom_unset',
  ];
  zip.file(
    'word/document.xml',
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      keys
        .map((key) => `<w:p><w:r><w:t>{{${key}}}</w:t></w:r></w:p>`)
        .join('') +
      '</w:body></w:document>',
  );
  const template = zip.generate({ type: 'nodebuffer' });
  const contract = {
    id: 'contract',
    kind: 'furniture',
    paymentScheme: 'regular',
    number: 'ТЕСТ-1',
    customerSnapshot: {
      type: 'individual',
      lastName: 'Исторический',
      firstName: 'Покупатель',
      email: null,
    },
    sellerSnapshot: {},
    order: { version: 4, address: null, floor: 0 },
    totalAmount: new Prisma.Decimal('100'),
    requiredPrepayment: new Prisma.Decimal('0'),
  };
  const storage = {
    write() {
      assert.fail('Preflight must not create files.');
    },
  };
  const prisma = { contract: { findUnique: async () => contract } };
  const sellerSettings = {
    sellerLegalName: 'ООО «Продавец»',
    sellerDirectorName: 'Иванов Иван Иванович',
    sellerBankName: null,
  };
  const templates = {
    forRendering: async () => ({
      settings: sellerSettings,
      options: {
        template,
        customValues: {
          factory_prepayment_percent: '0',
          custom_zero: '0',
          custom_unset: ' ',
        },
      },
    }),
  };
  const service = new DocumentsService(prisma, templates, storage);
  const result = await service.check('contract');
  assert.equal(result.customerName, 'Исторический Покупатель');
  assert.equal(result.orderVersion, 4);
  assert.equal(result.prepayment, '0.00');
  assert.deepEqual(
    result.warnings.map((item) => item.key),
    ['customer_email', 'customer_address', 'seller_bank_name', 'custom_unset'],
  );
  assert.deepEqual(
    result.warnings.map((item) => item.source),
    ['customer', 'order', 'shared', 'shared'],
  );
  sellerSettings.sellerBankName = 'Банк из настроек';
  assert.equal(
    (await service.check('contract')).warnings.some(
      (item) => item.key === 'seller_bank_name',
    ),
    false,
  );
  sellerSettings.sellerBankName = null;
  contract.sellerSnapshot = { bankName: 'Банк из старого договора' };
  assert.equal(
    (await service.check('contract')).warnings.some(
      (item) => item.key === 'seller_bank_name',
    ),
    false,
  );
});

test('mandatory PDFs retain optional seller fields after publishing a template and clearing settings', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'promebel-mandatory-seller-'));
  const previous = {
    override: process.env.DOCUMENT_TEMPLATE_OVERRIDE_DIR,
    converter: process.env.LIBREOFFICE_BINARY,
  };
  const optionalFields = [
    ['sellerInnKpp', 'seller_inn_kpp', 'innKpp'],
    ['sellerOgrn', 'seller_ogrn', 'ogrn'],
    ['sellerBik', 'seller_bik', 'bik'],
    [
      'sellerCorrespondentAccount',
      'seller_correspondent_account',
      'correspondentAccount',
    ],
    [
      'sellerSettlementAccount',
      'seller_settlement_account',
      'settlementAccount',
    ],
    ['sellerBankName', 'seller_bank_name', 'bankName'],
    ['sellerLegalAddress', 'seller_legal_address', 'legalAddress'],
    ['sellerPhoneNumbers', 'seller_phone_numbers', 'phoneNumbers'],
  ];
  try {
    process.env.DOCUMENT_TEMPLATE_OVERRIDE_DIR = directory;
    const converter = join(directory, 'soffice');
    await writeFile(
      converter,
      `#!/usr/bin/env node
const { writeFileSync } = require('node:fs'); const { join } = require('node:path');
writeFileSync(join(process.argv[process.argv.indexOf('--outdir') + 1], 'contract.pdf'), '%PDF-1.4\\n%%EOF\\n');
`,
      { mode: 0o700 },
    );
    process.env.LIBREOFFICE_BINARY = converter;
    const fixture = inMemoryPrisma();
    const legacySeller = Object.fromEntries(
      optionalFields.map(([, , field]) => [field, `legacy-${field}`]),
    );
    for (const [field] of optionalFields)
      fixture.settings[field] = `configured-${field}`;
    const contract = {
      id: 'mandatory-seller-contract',
      kind: 'services',
      paymentScheme: 'regular',
      number: 'ТЕСТ-1/У',
      version: 0,
      contractDate: new Date('2026-11-15'),
      customerSnapshot: {
        type: 'individual',
        firstName: 'Тестовый',
        lastName: 'Покупатель',
      },
      sellerSnapshot: { ...legacySeller },
      order: { version: 0, address: null, floor: 0 },
      totalAmount: new Prisma.Decimal('100'),
      requiredPrepayment: new Prisma.Decimal('0'),
    };
    const revisions = [];
    fixture.prisma.contract = {
      findUnique: async () => contract,
      updateMany: async ({ where, data }) => {
        assert.equal(where.version, contract.version);
        Object.assign(contract, data, { version: contract.version + 1 });
        return { count: 1 };
      },
    };
    fixture.prisma.contractDocument = {
      findFirst: async () => revisions.at(-1) ?? null,
      create: async ({ data }) => {
        revisions.push(structuredClone(data));
        return data;
      },
    };
    const templates = new ContractTemplatesService(fixture.prisma);
    const storage = {
      write: async (_id, pdf) => {
        assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
        return `memory-${revisions.length}`;
      },
      delete: async () => {},
    };
    const documents = new DocumentsService(fixture.prisma, templates, storage);
    let content = await readFile('templates/mandatory-contract.docx');
    for (const [, key] of optionalFields)
      content = appendVariable(content, key);
    const candidate = await templates.prepare('mandatory', '1', {
      originalname: 'mandatory-seller.docx',
      buffer: content,
    });
    await templates.preview('mandatory', candidate.id, '1');
    await templates.activate('mandatory', candidate.id, '1');

    const check = () => documents.check(contract.id, 'mandatory');
    const generate = () => documents.generateMandatory(contract.id, '1');
    assert.deepEqual((await check()).warnings, []);
    await generate();
    for (const [setting, key] of optionalFields)
      assert.equal(
        revisions[0].variablesSnapshot[key],
        `configured-${setting}`,
      );
    const firstSnapshot = structuredClone(revisions[0].variablesSnapshot);

    // A supported settings edit after publication must not break the active DOCX.
    for (const [field] of optionalFields) fixture.settings[field] = null;
    fixture.settings.version++;
    contract.sellerSnapshot = { ...legacySeller };
    assert.deepEqual((await check()).warnings, []);
    await generate();
    for (const [, key, field] of optionalFields)
      assert.equal(revisions[1].variablesSnapshot[key], legacySeller[field]);

    contract.sellerSnapshot = {};
    assert.deepEqual(
      (await check()).warnings.map((warning) => warning.key).sort(),
      optionalFields.map(([, key]) => key).sort(),
    );
    await generate();
    for (const [, key] of optionalFields) {
      assert.equal(typeof revisions[2].variablesSnapshot[key], 'string');
      assert.ok(revisions[2].variablesSnapshot[key].length);
      assert.ok(!revisions[2].variablesSnapshot[key].startsWith('legacy-'));
    }
    assert.equal(revisions[2].variablesSnapshot.seller_bik, '________');
    assert.deepEqual(revisions[0].variablesSnapshot, firstSnapshot);

    // Preview must use the same printable fallback when company settings are unset.
    const missingCandidate = await templates.prepare('mandatory', '1', {
      originalname: 'mandatory-missing.docx',
      buffer: content,
    });
    assert.equal(
      (await templates.preview('mandatory', missingCandidate.id, '1'))
        .previewReady,
      true,
    );
  } finally {
    for (const [name, value] of [
      ['DOCUMENT_TEMPLATE_OVERRIDE_DIR', previous.override],
      ['LIBREOFFICE_BINARY', previous.converter],
    ]) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await rm(directory, { recursive: true, force: true });
  }
});
