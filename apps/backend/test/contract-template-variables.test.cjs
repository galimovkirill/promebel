const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { mkdtempSync, writeFileSync, readFileSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { test } = require('node:test');
const { hash } = require('bcryptjs');
const request = require('supertest');
const PizZip = require('pizzip');
const {
  createOrderAssignments,
  deleteOrderAssignments,
} = require('./helpers/order-assignments.cjs');
require('../../../scripts/lib/database-approval.mjs').requireDatabaseApproval(
  'Contract-variable integration writes fixtures only to a dedicated test database.',
);
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl || !new URL(testUrl).pathname.endsWith('_test'))
  throw new Error('Use a dedicated TEST_DATABASE_URL ending in _test.');
process.env.DATABASE_URL = testUrl;
process.env.SESSION_SECRET = randomBytes(32).toString('hex');
process.env.APP_ORIGIN = 'http://localhost:5173';
process.env.NODE_ENV = 'test';
const storage = mkdtempSync(join(tmpdir(), 'promebel-contract-variables-'));
process.env.DOCUMENT_STORAGE_DIR = join(storage, 'pdfs');
process.env.DOCUMENT_TEMPLATE_OVERRIDE_DIR = join(storage, 'templates');
const converter = join(storage, 'soffice');
writeFileSync(
  converter,
  `#!/usr/bin/env node
const { copyFileSync, writeFileSync } = require('node:fs'); const { join } = require('node:path');
copyFileSync(process.argv.find(arg => arg.endsWith('.docx')), ${JSON.stringify(join(storage, 'rendered.docx'))});
writeFileSync(join(process.argv[process.argv.indexOf('--outdir')+1], 'contract.pdf'), '%PDF-1.4\\n%%EOF\\n');
`,
  { mode: 0o700 },
);
process.env.LIBREOFFICE_BINARY = converter;
const { createApp } = require('../dist/create-app');
const { PrismaService } = require('../dist/prisma/prisma.service');
const {
  DocumentsService,
} = require('../dist/modules/documents/documents.service');
const { OrdersService } = require('../dist/modules/orders/orders.service');

test('contract variables protect activation transactions and preserve values in immutable document revisions', async () => {
  const app = await createApp({ silent: true });
  await app.init();
  const prisma = app.get(PrismaService);
  const server = app.getHttpServer();
  const suffix = randomBytes(6).toString('hex');
  const root = '/api/v1/contract-templates';
  const ids = [];
  let assignments;
  let user;
  let order;
  const settingsBefore = await prisma.factorySettings.findUniqueOrThrow({
    where: { id: 1 },
  });
  const original = readFileSync('templates/furniture-contract.docx');
  try {
    user = await prisma.user.create({
      data: {
        firstName: 'Тестовый',
        lastName: 'Администратор',
        email: `templates-${suffix}@example.test`,
        role: 'admin',
        passwordHash: await hash('Templates-test-password-42', 4),
      },
    });
    const agent = request.agent(server);
    const csrf = (await agent.get('/api/v1/auth/csrf').expect(200)).body
      .csrfToken;
    const token = (
      await agent
        .post('/api/v1/auth/login')
        .set('X-CSRF-Token', csrf)
        .send({ email: user.email, password: 'Templates-test-password-42' })
        .expect(200)
    ).body.csrfToken;
    const variable = (
      await agent
        .post(`${root}/variables`)
        .set('X-CSRF-Token', token)
        .send({
          key: `custom_warranty_${suffix}`,
          label: 'Срок гарантии',
          type: 'number',
          value: '24',
        })
        .expect(201)
    ).body;
    ids.push(variable.id);
    const zip = new PizZip(original);
    zip.file(
      'word/document.xml',
      zip
        .file('word/document.xml')
        .asText()
        .replace(
          '</w:body>',
          `<w:p><w:r><w:t>{{${variable.key}}}</w:t></w:r></w:p></w:body>`,
        ),
    );
    const content = zip.generate({
      type: 'nodebuffer',
      compression: 'DEFLATE',
    });
    async function prepare(buffer = content) {
      return (
        await agent
          .put(`${root}/furniture/content`)
          .set('X-CSRF-Token', token)
          .attach('file', buffer, 'template.docx')
          .expect(200)
      ).body;
    }
    async function preview(candidate) {
      await agent
        .post(`${root}/furniture/candidates/${candidate.id}/preview`)
        .set('X-CSRF-Token', token)
        .expect(200);
    }
    const candidate = await prepare();
    await agent
      .post(`${root}/furniture/candidates/${candidate.id}/activate`)
      .expect(403);
    await preview(candidate);
    const previewXml = new PizZip(readFileSync(join(storage, 'rendered.docx')))
      .file('word/document.xml')
      .asText();
    assert.match(previewXml, /ТЕСТОВЫЙ ДОКУМЕНТ/);
    assert.equal(await prisma.contractDocument.count(), 0);
    const competitor = await prepare();
    await preview(competitor);
    const results = await Promise.all(
      [candidate, competitor].map((item) =>
        agent
          .post(`${root}/furniture/candidates/${item.id}/activate`)
          .set('X-CSRF-Token', token),
      ),
    );
    assert.deepEqual(
      results.map((response) => response.status).sort(),
      [204, 409],
    );
    assert.equal(
      (
        await prisma.contractTemplateState.findUniqueOrThrow({
          where: { id: 'furniture' },
        })
      ).version,
      1,
    );
    const initialHistory = await prisma.contractTemplateRevision.findMany({
      where: { templateId: 'furniture' },
      orderBy: { version: 'asc' },
    });
    assert.deepEqual(
      initialHistory.map((row) => row.version),
      [0, 1],
    );
    assert.equal(initialHistory[0].publishedAt, null);
    assert.equal(initialHistory[1].publishedById, user.id);
    assert.equal(
      await prisma.contractTemplateVariableUsage.count({
        where: { variableId: variable.id },
      }),
      1,
    );
    await assert.rejects(
      prisma.contractTemplateVariable.delete({ where: { id: variable.id } }),
      { code: 'P2003' },
    );
    await assert.rejects(
      prisma.$executeRaw`UPDATE contract_template_variables SET key='custom_changed' WHERE id=${variable.id}::uuid`,
    );
    await agent
      .delete(`${root}/variables/${variable.id}?version=0`)
      .set('X-CSRF-Token', token)
      .expect(409);
    assignments = await createOrderAssignments(prisma, suffix);
    await prisma.factorySettings.update({
      where: { id: 1 },
      data: { prepaymentPercent: '0' },
    });
    order = await app.get(OrdersService).create(
      {
        ...assignments,
        contractNumber: `ТЕСТ-${suffix}`,
        productType: 'cabinetFurniture',
        productCost: '100000',
        prepayment: '50000',
        hasFurniture: true,
        hasInstallment: false,
        deliveryCost: '1000',
        assemblyCost: '5000',
        deliveryDateFrom: '2026-12-01',
        deliveryDateTo: '2026-12-08',
      },
      String(user.id),
    );
    const contract = await prisma.contract.findFirstOrThrow({
      where: { orderId: order.id, kind: 'furniture' },
    });
    await app.get(DocumentsService).generate(contract.id, String(user.id));
    const first = await prisma.contractDocument.findFirstOrThrow({
      where: { contractId: contract.id },
      orderBy: { revision: 'desc' },
    });
    assert.equal(first.variablesSnapshot[variable.key], '24');
    assert.equal(first.variablesSnapshot.contract_number, contract.number);
    const pdf = readFileSync(
      join(process.env.DOCUMENT_STORAGE_DIR, first.storageReference),
    );
    await agent
      .patch(`${root}/variables/${variable.id}`)
      .set('X-CSRF-Token', token)
      .send({ label: 'Срок гарантии', value: '36', version: 0 })
      .expect(200);
    await app.get(DocumentsService).generate(contract.id, String(user.id));
    const second = await prisma.contractDocument.findFirstOrThrow({
      where: { contractId: contract.id },
      orderBy: { revision: 'desc' },
    });
    assert.equal(second.variablesSnapshot[variable.key], '36');
    assert.equal(
      (
        await prisma.contractDocument.findUniqueOrThrow({
          where: { id: first.id },
        })
      ).variablesSnapshot[variable.key],
      '24',
    );
    assert.deepEqual(
      readFileSync(
        join(process.env.DOCUMENT_STORAGE_DIR, first.storageReference),
      ),
      pdf,
    );
    const clean = await prepare(original);
    await preview(clean);
    await agent
      .post(`${root}/furniture/candidates/${clean.id}/activate`)
      .set('X-CSRF-Token', token)
      .expect(204);
    await agent
      .delete(`${root}/variables/${variable.id}?version=1`)
      .set('X-CSRF-Token', token)
      .expect(204);
    ids.length = 0;
    // Old DOCX files remain downloadable even if a custom placeholder was deleted.
    await agent.get(`${root}/furniture/revisions/1/content`).expect(200);
    await agent
      .post(`${root}/furniture/revisions/1/restore`)
      .set('X-CSRF-Token', token)
      .expect(400);
    const restored = (
      await agent
        .post(`${root}/furniture/revisions/0/restore`)
        .set('X-CSRF-Token', token)
        .expect(200)
    ).body;
    assert.equal(restored.restoredFromVersion, 0);
    await preview(restored);
    await agent
      .post(`${root}/furniture/candidates/${restored.id}/activate`)
      .set('X-CSRF-Token', token)
      .send({ changeNote: 'Восстановление проверенного оригинала' })
      .expect(204);
    const restoredRow = await prisma.contractTemplateRevision.findUniqueOrThrow(
      {
        where: { templateId_version: { templateId: 'furniture', version: 3 } },
      },
    );
    assert.equal(restoredRow.restoredFromVersion, 0);
    assert.equal(
      restoredRow.changeNote,
      'Восстановление проверенного оригинала',
    );
    const unchangedHistory = await prisma.contractTemplateRevision.findMany({
      where: { templateId: 'furniture', version: { lte: 1 } },
      orderBy: { version: 'asc' },
    });
    assert.deepEqual(unchangedHistory, initialHistory);
    assert.equal(
      (
        await prisma.contractDocument.findUniqueOrThrow({
          where: { id: first.id },
        })
      ).variablesSnapshot[variable.key],
      '24',
    );
    // A variable deleted between preview and activation cannot become an untracked dependency.
    const racing = await prisma.contractTemplateVariable.create({
      data: {
        id: randomUUID(),
        key: `custom_race_${suffix}`,
        label: 'Гонка',
        type: 'text',
        value: 'Тест',
      },
    });
    ids.push(racing.id);
    const raceZip = new PizZip(original);
    raceZip.file(
      'word/document.xml',
      raceZip
        .file('word/document.xml')
        .asText()
        .replace(
          '</w:body>',
          `<w:p><w:r><w:t>{{${racing.key}}}</w:t></w:r></w:p></w:body>`,
        ),
    );
    const raceCandidate = await prepare(
      raceZip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }),
    );
    await preview(raceCandidate);
    const race = await Promise.all([
      agent
        .post(`${root}/furniture/candidates/${raceCandidate.id}/activate`)
        .set('X-CSRF-Token', token),
      agent
        .delete(`${root}/variables/${racing.id}?version=0`)
        .set('X-CSRF-Token', token),
    ]);
    assert.ok(race.every((response) => [204, 409].includes(response.status)));
    assert.equal(race.filter((response) => response.status === 204).length, 1);
    const usages = await prisma.contractTemplateVariableUsage.findMany({
      where: { variableId: racing.id },
    });
    assert.equal(
      usages.length,
      await prisma.contractTemplateVariable.count({ where: { id: racing.id } }),
    );
  } finally {
    await prisma.contractTemplateRevision.deleteMany();
    await prisma.contractTemplateState.deleteMany();
    await prisma.contractTemplateVariable.deleteMany({
      where: { id: { in: ids } },
    });
    if (order) await prisma.order.delete({ where: { id: order.id } });
    await deleteOrderAssignments(prisma, assignments);
    if (user) await prisma.user.delete({ where: { id: user.id } });
    await prisma.factorySettings.update({
      where: { id: 1 },
      data: { prepaymentPercent: settingsBefore.prepaymentPercent },
    });
    await app.close();
    rmSync(storage, { recursive: true, force: true });
  }
});
