const {
  createOrderAssignments,
  deleteOrderAssignments,
} = require('./helpers/order-assignments.cjs');
const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const {
  chmodSync,
  readdirSync,
  existsSync,
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
} = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const request = require('supertest');
const { hash } = require('bcryptjs');

require('../../../scripts/lib/database-approval.mjs').requireDatabaseApproval(
  'Order API tests create, update and delete fixtures in a dedicated test database.',
);
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl || !new URL(testUrl).pathname.endsWith('_test'))
  throw new Error('Use a dedicated TEST_DATABASE_URL ending in _test.');
process.env.DATABASE_URL = testUrl;
process.env.SESSION_SECRET = randomBytes(32).toString('hex');
process.env.APP_ORIGIN = 'http://localhost:5173';
process.env.NODE_ENV = 'test';
const documentStorage = mkdtempSync(join(tmpdir(), 'promebel-documents-'));
process.env.DOCUMENT_STORAGE_DIR = documentStorage;
const fakeLibreOffice = join(documentStorage, 'soffice');
writeFileSync(
  fakeLibreOffice,
  `#!/usr/bin/env node
const { existsSync, writeFileSync, copyFileSync } = require('node:fs');
const { join } = require('node:path');
const outdirIndex = process.argv.indexOf('--outdir');
if (outdirIndex < 0 || !process.argv[outdirIndex + 1]) process.exit(2);
copyFileSync(process.argv.find(arg => arg.endsWith('.docx')), ${JSON.stringify(join(documentStorage, 'last-rendered.docx'))});
const startedFile = process.env.PROMEBEL_TEST_RENDER_STARTED_FILE;
const releaseFile = process.env.PROMEBEL_TEST_RENDER_RELEASE_FILE;
if (startedFile && releaseFile) {
  writeFileSync(startedFile, 'started');
  const deadline = Date.now() + 10000;
  while (!existsSync(releaseFile)) {
    if (Date.now() > deadline) process.exit(3);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
  }
}
writeFileSync(join(process.argv[outdirIndex + 1], 'contract.pdf'), '%PDF-1.4\\n%%EOF\\n');
`,
  { mode: 0o700 },
);
chmodSync(fakeLibreOffice, 0o700);
process.env.LIBREOFFICE_BINARY = fakeLibreOffice;
const { createApp } = require('../dist/create-app');
const { PrismaService } = require('../dist/prisma/prisma.service');

async function waitForFile(path) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (existsSync(path)) return;
    await delay(10);
  }
  throw new Error(`Timed out waiting for ${path}.`);
}

test('employees manage orders; only administrators may delete', async (t) => {
  const app = await createApp({ silent: true });
  await app.init();
  const prisma = app.get(PrismaService);
  const server = app.getHttpServer();
  async function readOrder(agent, id) {
    for (let page = 1; ; page += 1) {
      const result = await agent
        .get('/api/v1/orders')
        .query({ page, pageSize: 100 })
        .expect(200);
      const order = result.body.data.find((row) => row.id === id);
      if (order) return { body: order };
      assert.ok(
        page * 100 < result.body.total,
        `Order ${id} was not found in the list.`,
      );
    }
  }
  async function generateDocument(agent, contractId, kind) {
    const response = await agent
      .post(
        `/api/v1/contracts/${contractId}/documents${kind === 'mandatory' ? '/mandatory' : ''}`,
      )
      .set('X-CSRF-Token', agent.token)
      .expect(204);
    assert.equal(response.text, '');
    const document = await prisma.contractDocument.findFirstOrThrow({
      where: { contractId, kind },
      orderBy: { revision: 'desc' },
    });
    return { body: document };
  }
  async function serviceCost(orderId) {
    const result = await prisma.serviceContractLine.aggregate({
      where: { contract: { orderId }, kind: { in: ['delivery', 'assembly'] } },
      _sum: { lineTotal: true },
    });
    return result._sum.lineTotal?.toFixed(2) ?? '0.00';
  }
  const suffix = randomBytes(6).toString('hex');
  let assignments;
  const catalogueSeriesId = randomUUID();
  const catalogueCoverId = randomUUID();
  const catalogueModelId = randomUUID();
  const catalogueVariants = Object.fromEntries(
    ['60000', '30000', '100.03', '50'].map((price) => [price, randomUUID()]),
  );
  const password = 'Orders-test-password-42';
  const agents = {};
  const users = {};
  const ids = [];
  const customerIds = [];
  const originalSellerSettings = await prisma.factorySettings.findUniqueOrThrow(
    {
      where: { id: 1 },
      select: {
        sellerLegalName: true,
        sellerDirectorName: true,
        sellerBik: true,
        sellerOgrn: true,
      },
    },
  );
  const roles = ['admin', 'designer'];
  const input = {
    contractNumber: `Договор-${suffix}`,
    productCost: '125000.50',
    prepayment: '62500.25',
    productType: 'cabinetFurniture',
    deliveryDateFrom: '2026-11-08',
    deliveryDateTo: '2026-11-15',
    deliveryCost: '1250.99',
    assemblyCost: '5000.25',
  };
  try {
    await prisma.mattressSeries.create({
      data: { id: catalogueSeriesId, name: `Order test ${suffix}` },
    });
    await prisma.mattressCover.create({
      data: { id: catalogueCoverId, name: `Test cover ${suffix}` },
    });
    await prisma.mattressModel.create({
      data: {
        id: catalogueModelId,
        seriesId: catalogueSeriesId,
        name: 'Order model',
        description: 'Catalogue snapshot test',
      },
    });
    await prisma.mattressVariant.createMany({
      data: Object.entries(catalogueVariants).map(([price, id]) => ({
        id,
        modelId: catalogueModelId,
        coverId: catalogueCoverId,
        widthMm: { 60000: 800, 30000: 900, 100.03: 1000, 50: 1100 }[price],
        lengthMm: 2000,
        unitPrice: price,
      })),
    });
    assignments = await createOrderAssignments(prisma, suffix);
    Object.assign(input, assignments);
    for (const role of roles) {
      users[role] = await prisma.user.create({
        data: {
          firstName: role,
          lastName: `Сотрудник-${suffix}`,
          email: `${role}-${suffix}@orders.test`,
          role,
          passwordHash: await hash(password, 4),
        },
      });
      users[role].name = `${users[role].lastName} ${users[role].firstName}`;
      agents[role] = request.agent(server);
      const csrf = (await agents[role].get('/api/v1/auth/csrf')).body.csrfToken;
      const login = await agents[role]
        .post('/api/v1/auth/login')
        .set('X-CSRF-Token', csrf)
        .send({ email: users[role].email, password })
        .expect(200);
      agents[role].token = login.body.csrfToken;
    }
    const create = (role, data) =>
      agents[role]
        .post('/api/v1/orders')
        .set('X-CSRF-Token', agents[role].token)
        .send(data);
    const update = (role, id, data) =>
      agents[role]
        .patch(`/api/v1/orders/${id}`)
        .set('X-CSRF-Token', agents[role].token)
        .send(data);
    const remove = (role, id) =>
      agents[role]
        .delete(`/api/v1/orders/${id}`)
        .set('X-CSRF-Token', agents[role].token);
    await t.test(
      'catalogue mattresses validate availability and price, preserve snapshots and roll back invalid replacements',
      async () => {
        const line = {
          catalogueVariantId: catalogueVariants['60000'],
          series: 'forged series',
          widthMm: 1,
          lengthMm: 2,
          cover: 'forged cover',
          quantity: 1,
          unitPrice: '60000',
          requiredPrepayment: '20000',
          modelName: 'forged model',
          modelDescription: 'forged description',
        };
        const manual = { ...line };
        delete manual.catalogueVariantId;
        const before = await prisma.order.count();
        await create('designer', {
          ...input,
          contractNumber: `Catalogue-missing-${suffix}`,
          mattresses: [manual],
        }).expect(400);
        await create('designer', {
          ...input,
          contractNumber: `Catalogue-price-${suffix}`,
          mattresses: [{ ...line, unitPrice: '1' }],
        }).expect(409);
        for (const [table, id] of [
          [prisma.mattressVariant, line.catalogueVariantId],
          [prisma.mattressModel, catalogueModelId],
          [prisma.mattressCover, catalogueCoverId],
          [prisma.mattressSeries, catalogueSeriesId],
        ]) {
          await table.update({ where: { id }, data: { isActive: false } });
          try {
            await create('designer', {
              ...input,
              contractNumber: `Catalogue-inactive-${suffix}`,
              mattresses: [line],
            }).expect(400);
          } finally {
            await table.update({ where: { id }, data: { isActive: true } });
          }
        }
        assert.equal(await prisma.order.count(), before);
        const created = (
          await create('designer', {
            ...input,
            contractNumber: `Catalogue-${suffix}`,
            mattresses: [line],
          }).expect(201)
        ).body;
        ids.push(created.id);
        const mattress = created.contracts.find(
          (contract) => contract.kind === 'mattress',
        );
        assert.equal(
          mattress.mattressDetails.catalogueVariantId,
          line.catalogueVariantId,
        );
        assert.equal(mattress.mattressDetails.modelName, 'Order model');
        assert.equal(
          mattress.mattressDetails.modelDescription,
          'Catalogue snapshot test',
        );
        assert.equal(mattress.mattressDetails.series, `Order test ${suffix}`);
        assert.equal(mattress.mattressDetails.widthMm, 800);
        assert.equal(mattress.mattressDetails.cover, `Test cover ${suffix}`);
        await prisma.mattressModel.update({
          where: { id: catalogueModelId },
          data: {
            name: 'Renamed',
            description: 'New description',
            isActive: false,
          },
        });
        await prisma.mattressVariant.update({
          where: { id: line.catalogueVariantId },
          data: { unitPrice: '61000' },
        });
        try {
          const saved = (
            await update('designer', created.id, {
              ...input,
              contractNumber: created.number,
              version: created.version,
              mattresses: [{ ...line, id: mattress.id, quantity: 2 }],
            }).expect(200)
          ).body;
          const details = saved.contracts.find(
            (contract) => contract.kind === 'mattress',
          ).mattressDetails;
          assert.deepEqual(details, {
            ...mattress.mattressDetails,
            quantity: 2,
          });
          await update('designer', created.id, {
            ...input,
            contractNumber: created.number,
            version: saved.version,
            comment: 'Must roll back',
            mattresses: [
              {
                ...line,
                id: mattress.id,
                catalogueVariantId: catalogueVariants['30000'],
                unitPrice: '30000',
              },
            ],
          }).expect(400);
          const unchanged = (await readOrder(agents.designer, created.id)).body;
          assert.equal(unchanged.version, saved.version);
          assert.equal(unchanged.comment, saved.comment);
          assert.deepEqual(
            unchanged.contracts.find((contract) => contract.kind === 'mattress')
              .mattressDetails,
            details,
          );
        } finally {
          await prisma.mattressModel.update({
            where: { id: catalogueModelId },
            data: {
              name: 'Order model',
              description: 'Catalogue snapshot test',
              isActive: true,
            },
          });
          await prisma.mattressVariant.update({
            where: { id: line.catalogueVariantId },
            data: { unitPrice: '60000' },
          });
        }
        const spare = await prisma.mattressVariant.create({
          data: {
            id: randomUUID(),
            modelId: catalogueModelId,
            coverId: catalogueCoverId,
            widthMm: 999,
            lengthMm: 2000,
            unitPrice: '60000',
          },
        });
        const linked = (
          await create('admin', {
            ...input,
            contractNumber: `Catalogue-delete-${suffix}`,
            mattresses: [{ ...line, catalogueVariantId: spare.id }],
          }).expect(201)
        ).body;
        ids.push(linked.id);
        const linkedDetails = linked.contracts.find(
          (contract) => contract.kind === 'mattress',
        ).mattressDetails;
        await prisma.mattressVariant.delete({ where: { id: spare.id } });
        const detached = (
          await readOrder(agents.admin, linked.id)
        ).body.contracts.find(
          (contract) => contract.kind === 'mattress',
        ).mattressDetails;
        assert.deepEqual(detached, {
          ...linkedDetails,
          catalogueVariantId: null,
        });
        const otherModelId = randomUUID();
        try {
          await prisma.mattressModel.create({
            data: {
              id: otherModelId,
              seriesId: catalogueSeriesId,
              name: 'Different model',
              description: 'Same size and cover',
            },
          });
          const otherVariant = await prisma.mattressVariant.create({
            data: {
              id: randomUUID(),
              modelId: otherModelId,
              coverId: catalogueCoverId,
              widthMm: 800,
              lengthMm: 2000,
              unitPrice: '60000',
            },
          });
          const distinct = (
            await create('designer', {
              ...input,
              contractNumber: `Catalogue-models-${suffix}`,
              mattresses: [
                line,
                { ...line, catalogueVariantId: otherVariant.id },
              ],
            }).expect(201)
          ).body;
          ids.push(distinct.id);
          assert.deepEqual(
            distinct.contracts
              .filter((contract) => contract.kind === 'mattress')
              .map((contract) => contract.mattressDetails.modelName)
              .sort(),
            ['Different model', 'Order model'],
          );
        } finally {
          await prisma.mattressVariant.deleteMany({
            where: { modelId: otherModelId },
          });
          await prisma.mattressModel.deleteMany({
            where: { id: otherModelId },
          });
        }
      },
    );
    await t.test(
      'authentication, CSRF and user management boundaries',
      async () => {
        await request(server).get('/api/v1/orders').expect(401);
        const anon = request.agent(server);
        const token = (await anon.get('/api/v1/auth/csrf')).body.csrfToken;
        await anon
          .post('/api/v1/orders')
          .set('X-CSRF-Token', token)
          .send(input)
          .expect(401);
        await agents.admin.post('/api/v1/orders').send(input).expect(403);
        await agents.admin
          .post('/api/v1/orders')
          .set('X-CSRF-Token', agents.admin.token)
          .set('Origin', 'https://other.test')
          .send(input)
          .expect(403);
        await agents.designer.get('/api/v1/users').expect(403);
        await agents.designer.get('/api/v1/payment-recipients').expect(403);
        await agents.designer
          .post('/api/v1/users')
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            firstName: 'Нарушитель',
            lastName: 'Тестовый',
            email: 'intruder@orders.test',
            password,
            role: 'admin',
          })
          .expect(403);
      },
    );
    await t.test(
      'exact decimal prices persist and removed fields are absent',
      async () => {
        const response = await create('admin', input).expect(201);
        ids.push(response.body.id);
        assert.equal(response.body.productCost, '125000.50');
        assert.equal(response.body.prepayment, '62500.25');
        assert.equal(response.body.assemblyCost, '5000.25');
        assert.equal(response.body.hasInstallment, false);
        assert.equal(response.body.installmentPeriod, null);
        assert.equal(response.body.installmentSum, null);
        assert.equal(response.body.installmentMonthlyPayment, null);
        assert.equal(await serviceCost(response.body.id), '6251.24');
        assert.equal(response.body.version, 0);
        assert.equal(response.body.deliveryCost, '1250.99');
        assert.equal(response.body.productionDays, 25);
        assert.deepEqual(response.body.createdBy, {
          id: users.admin.id.toString(),
          name: users.admin.name,
          role: 'admin',
        });
        const stored = await prisma.order.findUnique({
          where: { id: response.body.id },
          include: {
            contracts: {
              where: { kind: 'furniture' },
              include: { installmentPlan: true },
            },
          },
        });
        assert.equal(stored.customerId, assignments.customerId);
        assert.equal(stored.showroomId, assignments.showroomId);
        assert.equal(stored.createdById, users.admin.id);
        for (const field of [
          'status',
          'designer',
          'technologist',
          'installationAt',
        ]) {
          assert.ok(!(field in response.body));
        }
        assert.equal(stored.contracts[0].totalAmount.toFixed(2), '125000.50');
        assert.equal(
          stored.contracts[0].requiredPrepayment.toFixed(2),
          '62500.25',
        );
        for (const role of roles) {
          const list = await agents[role]
            .get('/api/v1/orders?page=1&pageSize=100')
            .expect(200);
          assert.ok(list.body.data.some((order) => order.id === stored.id));
          assert.ok(!JSON.stringify(list.body).includes('passwordHash'));
          assert.ok(!JSON.stringify(list.body).includes('@orders.test'));
        }
      },
    );
    await t.test(
      'product types persist and legacy orders require selection on edit',
      async () => {
        const created = await create('admin', {
          ...input,
          contractNumber: `Тип-${suffix}`,
          productType: 'bed',
        }).expect(201);
        ids.push(created.body.id);
        assert.equal(created.body.productType, 'bed');
        assert.equal(
          (
            await prisma.order.findUniqueOrThrow({
              where: { id: created.body.id },
            })
          ).productType,
          'bed',
        );
        await prisma.order.update({
          where: { id: created.body.id },
          data: { productType: null },
        });
        assert.equal(
          (await readOrder(agents.admin, created.body.id)).body.productType,
          null,
        );
        await update('designer', created.body.id, {
          ...input,
          contractNumber: created.body.number,
          productType: undefined,
          version: 0,
        }).expect(400);
        const updated = await update('designer', created.body.id, {
          ...input,
          contractNumber: created.body.number,
          productType: 'cabinetFurniture',
          version: 0,
        }).expect(200);
        assert.equal(updated.body.productType, 'cabinetFurniture');
        assert.equal(
          (
            await prisma.order.findUniqueOrThrow({
              where: { id: created.body.id },
            })
          ).productType,
          'cabinetFurniture',
        );
      },
    );
    await t.test(
      'overview furniture mix and detail exports reconcile product types including legacy orders',
      async () => {
        const types = ['cabinetFurniture', 'bed', null];
        for (const [index, productType] of types.entries()) {
          const productCost = ['100.01', '200.02', '300.03'][index];
          const created = await create('admin', {
            ...input,
            contractNumber: `Аналитика-тип-${suffix}-${index}`,
            orderDate: '2001-01-15',
            productType: productType ?? 'cabinetFurniture',
            productCost,
            prepayment: productCost,
            deliveryCost: '10',
            assemblyCost: '0',
            liftingCost: '0',
            mattresses: [
              {
                series: 'Тест',
                widthMm: 900,
                lengthMm: 2000,
                cover: 'Тест',
                quantity: 1,
                catalogueVariantId: catalogueVariants['50'],
                unitPrice: '50',
                requiredPrepayment: '50',
              },
            ],
          }).expect(201);
          ids.push(created.body.id);
          if (productType === null)
            await prisma.order.update({
              where: { id: created.body.id },
              data: { productType: null },
            });
        }
        const params = new URLSearchParams({
          dateFrom: '2001-01-15',
          dateTo: '2001-01-15',
          comparison: 'none',
          creatorIds: users.admin.id.toString(),
          showroomIds: assignments.showroomId,
        });
        const base = '/api/v1/statistics/company';
        const overview = (
          await agents.admin.get(`${base}/overview?${params}`).expect(200)
        ).body;
        assert.deepEqual(overview.mix, {
          furniture: '600.06',
          cabinetFurniture: '400.04',
          bed: '200.02',
          mattress: '150.00',
          services: '30.00',
        });
        assert.equal(overview.summary.salesAmount, '780.06');
        for (const [productType, total, count] of [
          ['cabinetFurniture', '400.04', 2],
          ['bed', '200.02', 1],
        ]) {
          const filter = `${params}&view=orders&kind=furniture&productType=${productType}`;
          const details = (
            await agents.admin.get(`${base}/details?${filter}`).expect(200)
          ).body;
          assert.equal(details.totalAmount, total);
          assert.equal(details.total, count);
          assert.equal(details.data.length, count);
          const csv = await agents.admin
            .get(`${base}/details.csv?${filter}`)
            .expect(200);
          assert.ok(
            csv.text.includes(
              productType === 'bed' ? 'Кровати' : 'Корпусная мебель',
            ),
          );
          assert.ok(csv.text.includes(total.replace('.', ',')));
        }
        const selected = (
          await agents.admin
            .get(
              `${base}/details?${params}&view=orders&kind=furniture&productType=cabinetFurniture&pageSize=1&page=2`,
            )
            .expect(200)
        ).body;
        assert.equal(selected.totalAmount, '400.04');
        assert.equal(selected.total, 2);
        assert.equal(selected.data.length, 1);
        assert.equal(
          (await prisma.order.findUniqueOrThrow({ where: { id: ids.at(-1) } }))
            .productType,
          null,
        );
      },
    );
    await t.test(
      'lifting is informational and excluded from all contract and analytics totals',
      async () => {
        const fixtures = [
          {
            productCost: '1000.01',
            deliveryCost: '10.10',
            assemblyCost: '20.20',
            liftingCost: '30.30',
            mattress: true,
          },
          {
            productCost: '0',
            deliveryCost: '0',
            assemblyCost: '0',
            liftingCost: '55.55',
            mattress: false,
          },
          {
            productCost: '200.02',
            deliveryCost: '5.05',
            assemblyCost: '0',
            liftingCost: '0',
            mattress: false,
          },
        ];
        const createdOrders = [];
        for (const [index, fixture] of fixtures.entries()) {
          const { mattress, ...costs } = fixture;
          const order = (
            await create('designer', {
              ...input,
              ...costs,
              prepayment: costs.productCost,
              orderDate: '2002-01-15',
              contractNumber: `Без-подъёма-${suffix}-${index}`,
              mattresses: mattress
                ? [
                    {
                      catalogueVariantId: catalogueVariants['100.03'],
                      series: 'Проверка',
                      widthMm: 900,
                      lengthMm: 2000,
                      cover: 'Тест',
                      quantity: 1,
                      unitPrice: '100.03',
                      requiredPrepayment: '100.03',
                    },
                  ]
                : [],
            }).expect(201)
          ).body;
          ids.push(order.id);
          createdOrders.push(order);
        }
        const params = new URLSearchParams({
          dateFrom: '2002-01-15',
          dateTo: '2002-01-15',
          comparison: 'none',
          creatorIds: users.designer.id.toString(),
          showroomIds: assignments.showroomId,
        });
        const base = '/api/v1/statistics/company';
        const overview = (
          await agents.admin.get(`${base}/overview?${params}`).expect(200)
        ).body;
        assert.equal(overview.summary.salesAmount, '1335.41');
        assert.equal(overview.summary.orderCount, 3);
        assert.equal(overview.summary.averageOrderAmount, '445.14');
        assert.equal(overview.mix.services, '35.35');
        const team = (
          await agents.admin.get(`${base}/team?${params}`).expect(200)
        ).body;
        assert.equal(team.summary.salesAmount, '1335.41');
        assert.equal(team.daily[0].salesAmount, '1335.41');
        assert.equal(
          team.showrooms.find((row) => row.id === assignments.showroomId)
            .metrics.salesAmount,
          '1335.41',
        );
        assert.equal(
          team.creators.find((row) => row.id === users.designer.id.toString())
            .metrics.salesAmount,
          '1335.41',
        );
        const composition = (
          await agents.admin.get(`${base}/composition?${params}`).expect(200)
        ).body;
        assert.equal(composition.summary.orderCount, 3);
        assert.equal(Object.hasOwn(composition.summary, 'salesAmount'), false);
        for (const [filter, expected] of [
          ['', '1335.41'],
          ['&kind=services', '35.35'],
        ]) {
          const detail = (
            await agents.admin
              .get(`${base}/details?${params}&view=orders${filter}`)
              .expect(200)
          ).body;
          assert.equal(detail.totalAmount, expected);
          const csv = await agents.admin
            .get(`${base}/details.csv?${params}&view=orders${filter}`)
            .expect(200);
          assert.ok(csv.text.includes(expected.replace('.', ',')));
        }
        await agents.admin
          .get(
            `${base}/details?${params}&view=orders&kind=services&serviceKind=lifting`,
          )
          .expect(400);
        await agents.admin
          .get(`${base}/composition.csv?${params}&table=services`)
          .expect(400);
        const mine = (
          await agents.designer
            .get('/api/v1/statistics/me?dateFrom=2002-01-15&dateTo=2002-01-15')
            .expect(200)
        ).body;
        assert.equal(mine.summary.salesAmount, '1335.41');
        assert.equal(mine.summary.serviceAmount, '35.35');
        assert.equal(mine.summary.productAmount, '1300.06');
        assert.equal(mine.daily[0].salesAmount, '1335.41');
        assert.equal(createdOrders[0].totalCost, '1130.34');
        assert.equal(createdOrders[1].totalCost, '0.00');
        assert.equal(createdOrders[0].liftingCost, '30.30');
        assert.equal(createdOrders[1].liftingCost, '55.55');
        assert.equal(
          await prisma.serviceContractLine.count({
            where: { kind: 'lifting' },
          }),
          0,
        );
        assert.equal(
          (
            await prisma.contract.findFirstOrThrow({
              where: { orderId: createdOrders[0].id, kind: 'services' },
            })
          ).totalAmount.toFixed(2),
          '30.30',
        );
      },
    );
    await t.test(
      'historical service overpayments survive informational edits but cannot be increased by reducing prices',
      async () => {
        const created = (
          await create('designer', {
            ...input,
            contractNumber: `Переплата-подъём-${suffix}`,
            deliveryCost: '100',
            assemblyCost: '20',
            liftingCost: '30.25',
          }).expect(201)
        ).body;
        ids.push(created.id);
        const contract = await prisma.contract.findFirstOrThrow({
          where: { orderId: created.id, kind: 'services' },
        });
        // Represents an immutable receipt retained by the approved migration.
        const payment = await prisma.contractPayment.create({
          data: {
            id: randomUUID(),
            contractId: contract.id,
            amount: '150.25',
            receivedAt: new Date('2026-01-01T10:00:00Z'),
            recordedById: users.admin.id,
          },
        });
        const edited = (
          await update('designer', created.id, {
            ...input,
            contractNumber: created.contractNumber,
            version: created.version,
            deliveryCost: '100',
            assemblyCost: '20',
            liftingCost: '999.99',
          }).expect(200)
        ).body;
        const services = edited.contracts.find(
          (row) => row.kind === 'services',
        );
        assert.equal(services.totalAmount, '120.00');
        assert.equal(services.paidAmount, '150.25');
        assert.equal(edited.balance, '124970.25');
        assert.deepEqual(
          await prisma.contractPayment.findUnique({
            where: { id: payment.id },
          }),
          payment,
        );
        await update('designer', created.id, {
          ...input,
          contractNumber: created.contractNumber,
          version: edited.version,
          deliveryCost: '99',
          assemblyCost: '20',
          liftingCost: '0',
        }).expect(409);
        await agents.admin
          .post(`/api/v1/contracts/${contract.id}/payments`)
          .set('X-CSRF-Token', agents.admin.token)
          .send({ amount: '1', receivedAt: '2026-01-02T10:00:00Z' })
          .expect(400);
      },
    );
    await t.test(
      'admins and designers create orders with zero prices',
      async () => {
        for (const role of ['admin', 'designer']) {
          const response = await create(role, {
            ...input,
            contractNumber: `${input.contractNumber}-${role}`,
            productCost: '0',
            prepayment: '0',
            productType: 'cabinetFurniture',
            deliveryDateFrom: '2026-11-08',
            deliveryDateTo: '2026-11-15',
            deliveryCost: '0',
            assemblyCost: '0',
          }).expect(201);
          ids.push(response.body.id);
          assert.equal(response.body.productCost, '0.00');
          assert.equal(await serviceCost(response.body.id), '0.00');
          assert.deepEqual(response.body.createdBy, {
            id: users[role].id.toString(),
            name: users[role].name,
            role,
          });
        }
      },
    );
    await t.test(
      'orders create separate furniture, services and grouped mattress contracts with independent payments',
      async () => {
        const response = await create('admin', {
          ...input,
          contractNumber: `Агрегат-${suffix}`,
          mattresses: [
            {
              catalogueVariantId: catalogueVariants['60000'],
              series: 'Privilege Mustang',
              widthMm: 1800,
              lengthMm: 1900,
              cover: 'Jersey',
              quantity: 1,
              unitPrice: '60000',
              requiredPrepayment: '20000',
            },
            {
              catalogueVariantId: catalogueVariants['60000'],
              series: ' privilege mustang ',
              widthMm: 1800,
              lengthMm: 1900,
              cover: ' jersey ',
              quantity: 1,
              unitPrice: '60000',
              requiredPrepayment: '20000',
            },
          ],
        }).expect(201);
        ids.push(response.body.id);
        assert.equal(response.body.number, `Агрегат-${suffix}`);
        assert.equal(response.body.contracts.length, 3);
        const furniture = response.body.contracts.find(
          (contract) => contract.kind === 'furniture',
        );
        const services = response.body.contracts.find(
          (contract) => contract.kind === 'services',
        );
        const mattress = response.body.contracts.find(
          (contract) => contract.kind === 'mattress',
        );
        assert.equal(furniture.number, `Агрегат-${suffix}`);
        assert.equal(services.number, `Агрегат-${suffix}/У`);
        assert.equal(mattress.number, `Агрегат-${suffix}/М-1`);
        assert.equal(mattress.mattressDetails.quantity, 2);
        assert.equal(mattress.totalAmount, '120000.00');
        assert.equal(response.body.totalCost, '251251.74');
        assert.equal(response.body.paidAmount, '0.00');

        const recipients = await agents.admin
          .get('/api/v1/payment-recipients')
          .expect(200);
        assert.deepEqual(
          new Set(recipients.body.data.map((recipient) => recipient.role)),
          new Set(['admin', 'designer']),
        );
        await agents.admin
          .post(`/api/v1/contracts/${mattress.id}/payments`)
          .set('X-CSRF-Token', agents.admin.token)
          .send({
            amount: '20000',
            receivedAt: '2026-10-11T12:00:00.000Z',
            method: 'Безналичные',
            purpose: 'Предоплата',
          })
          .expect(400);
        await agents.admin
          .post(`/api/v1/contracts/${mattress.id}/payments`)
          .set('X-CSRF-Token', agents.admin.token)
          .send({
            amount: '20000',
            receivedAt: '2026-10-11T12:00:00.000Z',
            method: 'Безналичные',
            purpose: 'Предоплата',
            note: 'Удалённое поле',
            recordedById: users.designer.id.toString(),
          })
          .expect(400);
        await agents.designer
          .post(`/api/v1/contracts/${mattress.id}/payments`)
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            amount: '1',
            receivedAt: '2026-10-11T12:00:00.000Z',
            method: 'Наличные',
          })
          .expect(400);
        assert.equal(
          await prisma.contractPayment.count({
            where: { contractId: mattress.id },
          }),
          0,
        );
        const payment = await agents.admin
          .post(`/api/v1/contracts/${mattress.id}/payments`)
          .set('X-CSRF-Token', agents.admin.token)
          .send({
            amount: '20000',
            receivedAt: '2026-10-11T12:00:00.000Z',
            method: 'Безналичные',
            purpose: 'Предоплата',
            recordedById: users.designer.id.toString(),
          })
          .expect(201);
        assert.equal(payment.body.amount, '20000.00');
        assert.equal('note' in payment.body, false);
        assert.equal(payment.body.recordedById, users.designer.id.toString());
        assert.equal(payment.body.recordedBy.name, users.designer.name);
        await agents.designer
          .post(`/api/v1/contracts/${mattress.id}/payments`)
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            amount: '1',
            receivedAt: '2026-10-11T12:05:00.000Z',
            method: 'Наличные',
            purpose: 'Предоплата',
          })
          .expect(409);
        assert.equal(
          (
            await agents.designer
              .get(`/api/v1/contracts/${mattress.id}/payments`)
              .expect(200)
          ).body.paidAmount,
          '20000.00',
        );
        const servicesPayment = await agents.designer
          .post(`/api/v1/contracts/${services.id}/payments`)
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            amount: '1000',
            receivedAt: '2026-10-11T12:15:00.000Z',
            method: 'QR-код',
          })
          .expect(201);
        assert.equal(servicesPayment.body.purpose, 'Оплата');
        assert.equal(
          (
            await prisma.contractPayment.findUniqueOrThrow({
              where: { id: servicesPayment.body.id },
              select: { purpose: true },
            })
          ).purpose,
          'Оплата',
        );
        await agents.designer
          .post(`/api/v1/contracts/${mattress.id}/payments`)
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            amount: '100001',
            receivedAt: '2026-10-11T12:30:00.000Z',
          })
          .expect(400);
        await agents.designer
          .post(`/api/v1/contracts/${mattress.id}/payments`)
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            amount: '1000',
            receivedAt: '2026-10-11T13:30:00.000Z',
            method: 'Наличные',
            purpose: 'Доплата',
          })
          .expect(201);
        const history = await agents.admin
          .get(`/api/v1/contracts/${mattress.id}/payments`)
          .expect(200);
        assert.equal(history.body.paidAmount, '21000.00');
        assert.ok(
          history.body.data.every(
            (row) => !('direction' in row) && !('reversesId' in row),
          ),
        );

        await prisma.factorySettings.update({
          where: { id: 1 },
          data: {
            sellerLegalName: 'ООО «Продавец из настроек»',
            sellerDirectorName: 'Сидоров Сидор Сидорович',
            sellerBik: '044525225',
            sellerOgrn: '1027700123456',
          },
        });
        const document = await generateDocument(
          agents.admin,
          furniture.id,
          'main',
        );
        assert.equal(document.body.revision, 1);
        assert.equal(document.body.kind, 'main');
        assert.match(
          document.body.templateVersion,
          /^furniture-docx-v1-[0-9a-f]{12}$/,
        );
        const generatedContract = await prisma.contract.findUniqueOrThrow({
          where: { id: furniture.id },
          select: { sellerSnapshot: true },
        });
        assert.equal(
          generatedContract.sellerSnapshot.legalName,
          'ООО «Продавец из настроек»',
        );
        assert.equal(
          generatedContract.sellerSnapshot.directorName,
          'Сидоров Сидор Сидорович',
        );
        assert.equal(generatedContract.sellerSnapshot.bik, '044525225');
        assert.equal(generatedContract.sellerSnapshot.ogrn, '1027700123456');
        const savedRevision = await prisma.contractDocument.findFirstOrThrow({
          where: { contractId: furniture.id, kind: 'main' },
        });
        assert.equal(savedRevision.variablesSnapshot.seller_bik, '044525225');
        await prisma.factorySettings.update({
          where: { id: 1 },
          data: { sellerBik: '044525999' },
        });
        const unchangedRevision =
          await prisma.contractDocument.findUniqueOrThrow({
            where: { id: savedRevision.id },
          });
        assert.deepEqual(
          unchangedRevision.variablesSnapshot,
          savedRevision.variablesSnapshot,
        );
        const servicesDocument = await generateDocument(
          agents.designer,
          services.id,
          'main',
        );
        assert.match(
          servicesDocument.body.templateVersion,
          /^services-docx-v1-[0-9a-f]{12}$/,
        );
        const renderedServiceXml = new (require('pizzip'))(
          readFileSync(join(documentStorage, 'last-rendered.docx')),
        )
          .file('word/document.xml')
          .asText();
        assert.ok(!renderedServiceXml.includes('{{'));
        assert.ok(
          renderedServiceXml
            .replace(/[\u00a0\u202f]/g, ' ')
            .includes('6 251,24'),
        );
        assert.ok(!renderedServiceXml.includes('lifting_amount'));
        assert.ok(
          !/Стоимость подъ[её]ма|Стоимость услуг по подъ[её]му/iu.test(
            renderedServiceXml,
          ),
        );

        const mattressDocument = await generateDocument(
          agents.admin,
          mattress.id,
          'main',
        );
        assert.match(
          mattressDocument.body.templateVersion,
          /^mattress-docx-v1-[0-9a-f]{12}$/,
        );
        const renderedMattressXml = new (require('pizzip'))(
          readFileSync(join(documentStorage, 'last-rendered.docx')),
        )
          .file('word/document.xml')
          .asText();
        assert.ok(renderedMattressXml.includes('Order model'));
        assert.ok(renderedMattressXml.includes(`Order test ${suffix}`));
        assert.ok(!renderedMattressXml.includes('{{'));

        const download = await agents.designer
          .get(`/api/v1/contracts/${furniture.id}/documents/latest`)
          .expect('Content-Type', /application\/pdf/)
          .expect(200);
        assert.ok(Buffer.isBuffer(download.body));
        assert.equal(download.body.subarray(0, 4).toString(), '%PDF');
        await agents.designer
          .post(`/api/v1/contracts/${furniture.id}/documents/mandatory`)
          .expect(403);
        const mandatoryDocument = await generateDocument(
          agents.designer,
          furniture.id,
          'mandatory',
        );
        assert.equal(mandatoryDocument.body.kind, 'mandatory');
        assert.equal(mandatoryDocument.body.revision, 1);
        assert.match(
          mandatoryDocument.body.templateVersion,
          /^mandatory-contract-docx-v1-[0-9a-f]{12}$/,
        );
        const mandatoryDownload = await agents.designer
          .get(`/api/v1/contracts/${furniture.id}/documents/mandatory/latest`)
          .expect('Content-Type', /application\/pdf/)
          .expect(200);
        assert.ok(Buffer.isBuffer(mandatoryDownload.body));
        assert.equal(mandatoryDownload.body.subarray(0, 4).toString(), '%PDF');
        const issuedOrder = (await readOrder(agents.admin, response.body.id))
          .body;
        assert.ok(
          issuedOrder.contracts.find((contract) => contract.id === furniture.id)
            .issuedAt,
        );
        assert.equal(
          issuedOrder.contracts.find((contract) => contract.id === furniture.id)
            .latestDocument.id,
          document.body.id,
        );
        assert.ok(
          issuedOrder.contracts.find((contract) => contract.id === furniture.id)
            .mandatoryIssuedAt,
        );
        assert.equal(
          issuedOrder.contracts.find((contract) => contract.id === furniture.id)
            .latestMandatoryDocument.id,
          mandatoryDocument.body.id,
        );
        const issuedMattress = issuedOrder.contracts.find(
          (contract) => contract.kind === 'mattress',
        );
        const mattressAdded = await update('admin', response.body.id, {
          ...input,
          contractNumber: response.body.number,
          mattresses: [
            {
              id: issuedMattress.id,
              series: issuedMattress.mattressDetails.series,
              widthMm: issuedMattress.mattressDetails.widthMm,
              lengthMm: issuedMattress.mattressDetails.lengthMm,
              cover: issuedMattress.mattressDetails.cover,
              quantity: issuedMattress.mattressDetails.quantity,
              unitPrice: issuedMattress.mattressDetails.unitPrice,
              requiredPrepayment: issuedMattress.requiredPrepayment,
            },
            {
              catalogueVariantId: catalogueVariants['30000'],
              series: 'Separate model',
              widthMm: 900,
              lengthMm: 2000,
              cover: 'Cotton',
              quantity: 1,
              unitPrice: '30000',
              requiredPrepayment: '10000',
            },
          ],
          version: issuedOrder.version,
        }).expect(200);
        assert.ok(
          mattressAdded.body.contracts.find(
            (contract) => contract.id === furniture.id,
          ).issuedAt,
        );
        assert.equal(
          mattressAdded.body.contracts.filter(
            (contract) => contract.kind === 'mattress',
          ).length,
          2,
        );

        const edited = await update('admin', response.body.id, {
          ...input,
          contractNumber: response.body.number,
          productionDays: 35,
          version: mattressAdded.body.version,
        }).expect(200);
        assert.equal(edited.body.productionDays, 35);
        const editedFurniture = edited.body.contracts.find(
          (contract) => contract.id === furniture.id,
        );
        assert.equal(editedFurniture.issuedAt, null);
        assert.equal(editedFurniture.mandatoryIssuedAt, null);
        assert.equal(editedFurniture.latestDocument.id, document.body.id);
        assert.equal(
          editedFurniture.latestMandatoryDocument.id,
          mandatoryDocument.body.id,
        );

        const regenerated = await generateDocument(
          agents.designer,
          furniture.id,
          'main',
        );
        assert.equal(regenerated.body.revision, 2);
        const regeneratedMandatory = await generateDocument(
          agents.admin,
          furniture.id,
          'mandatory',
        );
        assert.equal(regeneratedMandatory.body.revision, 2);
        const reissuedOrder = (await readOrder(agents.admin, response.body.id))
          .body;
        assert.ok(
          reissuedOrder.contracts.find(
            (contract) => contract.id === furniture.id,
          ).issuedAt,
        );

        const mattressOnly = await create('designer', {
          ...input,
          contractNumber: `Только-матрас-${suffix}`,
          hasFurniture: false,
          productCost: undefined,
          prepayment: undefined,
          productType: 'cabinetFurniture',
          deliveryDateFrom: '2026-11-08',
          deliveryDateTo: '2026-11-15',
          deliveryCost: '0',
          assemblyCost: '0',
          mattresses: [
            {
              catalogueVariantId: catalogueVariants['30000'],
              series: 'Solo',
              widthMm: 900,
              lengthMm: 2000,
              cover: 'Jersey',
              quantity: 1,
              unitPrice: '30000',
              requiredPrepayment: '10000',
            },
          ],
        }).expect(201);
        ids.push(mattressOnly.body.id);
        assert.equal(mattressOnly.body.hasFurniture, false);
        assert.deepEqual(
          mattressOnly.body.contracts.map((contract) => contract.kind).sort(),
          ['mattress', 'services'],
        );
        assert.equal(mattressOnly.body.totalCost, '30000.00');
      },
    );
    await t.test(
      'contract BASE is the public order number and survives an unchanged edit',
      async () => {
        const historical = await prisma.order.create({
          data: {
            deliveryDateFrom: new Date('2026-11-08T00:00:00Z'),
            deliveryDateTo: new Date('2026-11-15T00:00:00Z'),
            id: randomUUID(),
            createdById: users.admin.id,
            showroomId: assignments.showroomId,
            customerId: assignments.customerId,
            contracts: {
              create: {
                id: randomUUID(),
                kind: 'furniture',
                number: `Д-${suffix}`,
                contractDate: new Date(),
                totalAmount: '125000.50',
                requiredPrepayment: '62500.25',
              },
            },
          },
        });
        ids.push(historical.id);

        const before = (await readOrder(agents.admin, historical.id)).body;
        assert.equal(before.number, `Д-${suffix}`);
        assert.equal(before.contractNumber, `Д-${suffix}`);

        const response = await update('admin', historical.id, {
          ...input,
          contractNumber: `Д-${suffix}`,
          version: before.version,
        }).expect(200);
        assert.equal(response.body.number, `Д-${suffix}`);
      },
    );
    await t.test(
      'recorded payments prevent destructive contract and order changes',
      async () => {
        const created = await create('admin', {
          ...input,
          contractNumber: `Payment-history-${suffix}`,
          mattresses: [
            {
              catalogueVariantId: catalogueVariants['30000'],
              series: 'Protected mattress',
              widthMm: 1600,
              lengthMm: 2000,
              cover: 'Cotton',
              quantity: 1,
              unitPrice: '30000',
              requiredPrepayment: '20000',
            },
          ],
        }).expect(201);
        ids.push(created.body.id);
        const furniture = created.body.contracts.find(
          (contract) => contract.kind === 'furniture',
        );
        const services = created.body.contracts.find(
          (contract) => contract.kind === 'services',
        );
        const mattress = created.body.contracts.find(
          (contract) => contract.kind === 'mattress',
        );
        for (const [contract, amount, purpose] of [
          [furniture, '50000', 'Предоплата'],
          [services, '1000', undefined],
          [mattress, '20000', 'Предоплата'],
        ]) {
          await agents.designer
            .post(`/api/v1/contracts/${contract.id}/payments`)
            .set('X-CSRF-Token', agents.designer.token)
            .send({
              amount,
              purpose,
              receivedAt: '2026-10-13T12:00:00.000Z',
            })
            .expect(201);
        }

        await update('admin', created.body.id, {
          ...input,
          contractNumber: created.body.number,
          productCost: '49999.99',
          prepayment: '0',
          mattresses: [
            {
              id: mattress.id,
              ...mattress.mattressDetails,
              requiredPrepayment: mattress.requiredPrepayment,
            },
          ],
          version: created.body.version,
        }).expect(409);
        await update('admin', created.body.id, {
          ...input,
          contractNumber: created.body.number,
          productType: 'cabinetFurniture',
          deliveryDateFrom: '2026-11-08',
          deliveryDateTo: '2026-11-15',
          deliveryCost: '0',
          assemblyCost: '0',
          mattresses: [
            {
              id: mattress.id,
              ...mattress.mattressDetails,
              requiredPrepayment: mattress.requiredPrepayment,
            },
          ],
          version: created.body.version,
        }).expect(409);
        await update('admin', created.body.id, {
          ...input,
          contractNumber: created.body.number,
          mattresses: [
            {
              id: mattress.id,
              ...mattress.mattressDetails,
              unitPrice: '19999.99',
              requiredPrepayment: '10000',
            },
          ],
          version: created.body.version,
        }).expect(409);
        await update('admin', created.body.id, {
          ...input,
          contractNumber: created.body.number,
          mattresses: [],
          version: created.body.version,
        }).expect(409);
        await update('admin', created.body.id, {
          ...input,
          contractNumber: created.body.number,
          hasFurniture: false,
          productCost: undefined,
          prepayment: undefined,
          mattresses: [
            {
              id: mattress.id,
              ...mattress.mattressDetails,
              requiredPrepayment: mattress.requiredPrepayment,
            },
          ],
          version: created.body.version,
        }).expect(409);
        await remove('admin', created.body.id).expect(409);

        const preserved = await readOrder(agents.admin, created.body.id);
        assert.equal(preserved.body.version, created.body.version);
        assert.equal(preserved.body.paidAmount, '71000.00');
        assert.equal(
          await prisma.contractPayment.count({
            where: { contract: { orderId: created.body.id } },
          }),
          3,
        );
      },
    );
    await t.test(
      'reviewed document generation rejects stale orders and retains legacy empty bodies',
      async () => {
        const created = await create('admin', {
          ...input,
          contractNumber: `Reviewed-${suffix}`,
        }).expect(201);
        ids.push(created.body.id);
        const contract = created.body.contracts.find(
          (item) => item.kind === 'furniture',
        );
        const root = `/api/v1/contracts/${contract.id}/documents`;
        const check = (await agents.admin.get(root + '/check').expect(200))
          .body;
        assert.equal(check.orderVersion, created.body.version);
        assert.equal(check.contractNumber, contract.number);
        for (const expectedOrderVersion of [null, -1, '0', 0.5, 2147483648]) {
          await agents.admin
            .post(root)
            .set('X-CSRF-Token', agents.admin.token)
            .send({ expectedOrderVersion })
            .expect(400);
        }
        const edited = await update('admin', created.body.id, {
          ...input,
          contractNumber: created.body.number,
          comment: 'Изменение после проверки',
          version: created.body.version,
        }).expect(200);
        for (const path of [root, root + '/mandatory']) {
          const stale = await agents.admin
            .post(path)
            .set('X-CSRF-Token', agents.admin.token)
            .send({ expectedOrderVersion: check.orderVersion })
            .expect(409);
          assert.match(stale.body.message, /Данные заказа изменились/);
        }
        assert.equal(
          await prisma.contractDocument.count({
            where: { contractId: contract.id },
          }),
          0,
        );
        await agents.admin
          .post(root)
          .set('X-CSRF-Token', agents.admin.token)
          .send({ expectedOrderVersion: edited.body.version })
          .expect(204);
        await agents.admin
          .post(root + '/mandatory')
          .set('X-CSRF-Token', agents.admin.token)
          .send({ expectedOrderVersion: edited.body.version })
          .expect(204);
        assert.equal(
          (
            await prisma.order.findUniqueOrThrow({
              where: { id: created.body.id },
            })
          ).version,
          edited.body.version,
        );
        await agents.admin
          .post(root)
          .set('X-CSRF-Token', agents.admin.token)
          .expect(204);
        assert.equal(
          await prisma.contractDocument.count({
            where: { contractId: contract.id },
          }),
          3,
        );
      },
    );
    await t.test(
      'reviewed generation cleans up a PDF when only the order changes during conversion',
      async () => {
        const created = await create('admin', {
          ...input,
          contractNumber: `Reviewed-race-${suffix}`,
        }).expect(201);
        ids.push(created.body.id);
        const furniture = created.body.contracts.find(
          (item) => item.kind === 'furniture',
        );
        const before = await prisma.contract.findUniqueOrThrow({
          where: { id: furniture.id },
        });
        const startedFile = join(documentStorage, `${randomUUID()}.started`);
        const releaseFile = join(documentStorage, `${randomUUID()}.release`);
        process.env.PROMEBEL_TEST_RENDER_STARTED_FILE = startedFile;
        process.env.PROMEBEL_TEST_RENDER_RELEASE_FILE = releaseFile;
        let generation;
        try {
          generation = Promise.resolve(
            agents.admin
              .post(`/api/v1/contracts/${furniture.id}/documents`)
              .set('X-CSRF-Token', agents.admin.token)
              .send({ expectedOrderVersion: created.body.version })
              .expect(409),
          );
          await waitForFile(startedFile);
          await update('admin', created.body.id, {
            ...input,
            contractNumber: created.body.number,
            comment: 'Изменён только комментарий',
            version: created.body.version,
          }).expect(200);
          writeFileSync(releaseFile, 'release');
          await generation;
        } finally {
          writeFileSync(releaseFile, 'release');
          delete process.env.PROMEBEL_TEST_RENDER_STARTED_FILE;
          delete process.env.PROMEBEL_TEST_RENDER_RELEASE_FILE;
          await generation?.catch(() => undefined);
        }
        const after = await prisma.contract.findUniqueOrThrow({
          where: { id: furniture.id },
          include: { documents: true },
        });
        assert.equal(after.version, before.version);
        assert.equal(after.issuedAt, null);
        assert.equal(after.documents.length, 0);
        assert.deepEqual(readdirSync(join(documentStorage, furniture.id)), []);
      },
    );
    await t.test(
      'document generation rejects a contract changed during rendering',
      async () => {
        const created = await create('admin', {
          ...input,
          contractNumber: `Document-race-${suffix}`,
        }).expect(201);
        ids.push(created.body.id);
        const furniture = created.body.contracts.find(
          (contract) => contract.kind === 'furniture',
        );
        const startedFile = join(documentStorage, `${randomUUID()}.started`);
        const releaseFile = join(documentStorage, `${randomUUID()}.release`);
        process.env.PROMEBEL_TEST_RENDER_STARTED_FILE = startedFile;
        process.env.PROMEBEL_TEST_RENDER_RELEASE_FILE = releaseFile;
        let generation;
        try {
          generation = Promise.resolve(
            agents.admin
              .post(`/api/v1/contracts/${furniture.id}/documents`)
              .set('X-CSRF-Token', agents.admin.token)
              .expect(409),
          );
          await waitForFile(startedFile);
          await update('admin', created.body.id, {
            ...input,
            contractNumber: created.body.number,
            productCost: '125001.00',
            version: created.body.version,
          }).expect(200);
          writeFileSync(releaseFile, 'release');
          await generation;
        } finally {
          writeFileSync(releaseFile, 'release');
          delete process.env.PROMEBEL_TEST_RENDER_STARTED_FILE;
          delete process.env.PROMEBEL_TEST_RENDER_RELEASE_FILE;
          await generation?.catch(() => undefined);
        }
        const storedContract = await prisma.contract.findUniqueOrThrow({
          where: { id: furniture.id },
          include: { documents: true },
        });
        assert.equal(storedContract.issuedAt, null);
        assert.equal(storedContract.documents.length, 0);
      },
    );
    await t.test(
      'order deletion removes generated document files',
      async () => {
        const created = await create('admin', {
          ...input,
          contractNumber: `Document-cleanup-${suffix}`,
        }).expect(201);
        ids.push(created.body.id);
        const furniture = created.body.contracts.find(
          (contract) => contract.kind === 'furniture',
        );
        const generated = await generateDocument(
          agents.admin,
          furniture.id,
          'main',
        );
        const generatedMandatory = await generateDocument(
          agents.admin,
          furniture.id,
          'mandatory',
        );
        const documents = await prisma.contractDocument.findMany({
          where: {
            id: { in: [generated.body.id, generatedMandatory.body.id] },
          },
        });
        const storedPaths = documents.map((document) =>
          join(documentStorage, document.storageReference),
        );
        assert.equal(storedPaths.length, 2);
        for (const storedPath of storedPaths) {
          assert.equal(existsSync(storedPath), true);
        }

        await remove('admin', created.body.id).expect(204);

        for (const storedPath of storedPaths) {
          assert.equal(existsSync(storedPath), false);
        }
        assert.equal(
          await prisma.contractDocument.count({
            where: {
              id: { in: [generated.body.id, generatedMandatory.body.id] },
            },
          }),
          0,
        );
      },
    );
    await t.test(
      'invalid orders are rejected without partial writes or rounding',
      async () => {
        const before = await prisma.order.count();
        const invalid = [
          { productType: undefined },
          { productType: null },
          { productType: '' },
          { productType: 'Кровать' },
          { productType: 'unknown' },
          { contractNumber: ' ' },
          { contractNumber: 'x'.repeat(256) },
          { status: 'waiting_for_assignment' },
          { status: 'cancelled' },
          { productCost: '-1' },
          { productCost: '1.001' },
          { productCost: '10000000000' },
          { prepayment: '-1' },
          { prepayment: '1.001' },
          { prepayment: '125000.51' },
          { prepayment: undefined },
          { deliveryCost: 'NaN' },
          { assemblyCost: 100 },
          { productCost: null },
          { installationAt: '2026-11-15T14:30:00+03:00' },
          { designerId: users.designer.id.toString() },
          { techId: users.designer.id.toString() },
          { designerId: '9223372036854775808' },
          { techId: '0' },
          { customerId: 'forged' },
          { servicesCost: '100' },
          { deliveryCost: '-1' },
          { assemblyCost: '1.001' },
          { hasInstallment: 'true' },
          { hasInstallment: null },
          { hasInstallment: true, installmentPeriod: 1 },
          { hasInstallment: true, installmentPeriod: 9 },
          { hasInstallment: false, installmentPeriod: 4 },
          {
            hasInstallment: true,
            installmentPeriod: 4,
            contractNumber: 'x'.repeat(254),
          },
          { contractNumber: '/Р' },
          { installationAt: '2026-11-15' },
          { installationAt: '2026-11-15T14:30:00' },
        ];
        for (const changes of invalid)
          await create('admin', { ...input, ...changes }).expect(400);
        await create('admin', {
          productCost: '0',
          productType: 'cabinetFurniture',
          deliveryDateFrom: '2026-11-08',
          deliveryDateTo: '2026-11-15',
          deliveryCost: '0',
          assemblyCost: '0',
        }).expect(400);
        await agents.admin.get('/api/v1/orders?page=0').expect(400);
        await agents.admin.get('/api/v1/orders?pageSize=101').expect(400);
        assert.equal(await prisma.order.count(), before);
      },
    );
    await t.test(
      'new and changed payment terms enforce the configured prepayment minimum and installment maximum',
      async () => {
        await prisma.factorySettings.update({
          where: { id: 1 },
          data: {
            prepaymentPercent: '70',
            installmentPrepaymentPercent: '50',
            installmentMaxValue: '60000',
          },
        });
        try {
          await create('admin', {
            ...input,
            contractNumber: `Малая предоплата-${suffix}`,
            prepayment: '87499.99',
          }).expect(400);
          const regular = await create('admin', {
            ...input,
            contractNumber: `Предоплата-${suffix}`,
            prepayment: '87500.35',
          }).expect(201);
          ids.push(regular.body.id);
          await update('admin', regular.body.id, {
            ...input,
            contractNumber: regular.body.contractNumber,
            prepayment: '87500.34',
            version: regular.body.version,
          }).expect(400);
          await create('designer', {
            ...input,
            contractNumber: `Большая сумма-Р-${suffix}`,
            hasInstallment: true,
            installmentPeriod: 3,
            prepayment: '62500.25',
          }).expect(400);
          await prisma.factorySettings.update({
            where: { id: 1 },
            data: { installmentMaxValue: '70000' },
          });
          const installment = await create('designer', {
            ...input,
            contractNumber: `Предоплата-Р-${suffix}`,
            hasInstallment: true,
            installmentPeriod: 3,
            prepayment: '62500.25',
          }).expect(201);
          ids.push(installment.body.id);
          assert.equal(installment.body.installmentPeriod, 3);
          assert.equal(installment.body.installmentSum, '62500.25');
          assert.equal(installment.body.installmentMonthlyPayment, '20833.42');
          const installmentOrders = await agents.designer
            .get('/api/v1/orders?pageSize=100')
            .query({ hasInstallment: true })
            .expect(200);
          assert.ok(
            installmentOrders.body.data.some(
              (order) => order.id === installment.body.id,
            ),
          );
          assert.ok(
            !installmentOrders.body.data.some(
              (order) => order.id === regular.body.id,
            ),
          );
          const regularOrders = await agents.designer
            .get('/api/v1/orders?pageSize=100')
            .query({ hasInstallment: false })
            .expect(200);
          assert.ok(
            regularOrders.body.data.some(
              (order) => order.id === regular.body.id,
            ),
          );
          assert.ok(
            !regularOrders.body.data.some(
              (order) => order.id === installment.body.id,
            ),
          );
          await agents.designer
            .get('/api/v1/orders')
            .query({ hasInstallment: 'invalid' })
            .expect(400);
          await prisma.factorySettings.update({
            where: { id: 1 },
            data: { installmentMaxValue: '60000' },
          });
          await update('designer', installment.body.id, {
            ...input,
            contractNumber: installment.body.contractNumber,
            productCost: '130000.50',
            prepayment: '65000.25',
            hasInstallment: true,
            installmentPeriod: 3,
            version: installment.body.version,
          }).expect(400);
          await prisma.factorySettings.update({
            where: { id: 1 },
            data: { installmentMaxValue: '70000' },
          });
          const installmentContract = installment.body.contracts.find(
            (contract) => contract.kind === 'furniture',
          );
          const installmentDocument = await generateDocument(
            agents.designer,
            installmentContract.id,
            'main',
          );
          assert.match(
            installmentDocument.body.templateVersion,
            /^installment-furniture-docx-v1-[0-9a-f]{12}$/,
          );
          const historical = await prisma.order.create({
            data: {
              deliveryDateFrom: new Date('2026-11-08T00:00:00Z'),
              deliveryDateTo: new Date('2026-11-15T00:00:00Z'),
              id: randomUUID(),
              createdById: users.admin.id,
              showroomId: assignments.showroomId,
              customerId: assignments.customerId,
              contracts: {
                create: {
                  id: randomUUID(),
                  kind: 'furniture',
                  number: `Исторический-${suffix}`,
                  contractDate: new Date(),
                  totalAmount: '100',
                  requiredPrepayment: '0',
                },
              },
            },
            include: { contracts: true },
          });
          ids.push(historical.id);
          const preserved = await update('designer', historical.id, {
            contractNumber: historical.contracts[0].number,
            productCost: '100',
            prepayment: '0',
            productType: 'cabinetFurniture',
            deliveryDateFrom: '2026-11-08',
            deliveryDateTo: '2026-11-15',
            deliveryCost: '1',
            assemblyCost: '0',
            hasInstallment: false,
            version: 0,
          }).expect(200);
          await update('designer', historical.id, {
            contractNumber: historical.contracts[0].number,
            productCost: '100',
            prepayment: '1',
            productType: 'cabinetFurniture',
            deliveryDateFrom: '2026-11-08',
            deliveryDateTo: '2026-11-15',
            deliveryCost: '1',
            assemblyCost: '0',
            hasInstallment: false,
            version: preserved.body.version,
          }).expect(400);
        } finally {
          await prisma.factorySettings.update({
            where: { id: 1 },
            data: {
              prepaymentPercent: null,
              installmentPrepaymentPercent: null,
              installmentMaxValue: '0',
            },
          });
        }
      },
    );
    await t.test(
      'installments append a single suffix and validate the final number length',
      async () => {
        const response = await create('designer', {
          ...input,
          contractNumber: `Р-${suffix}/Р/Р`,
          hasInstallment: true,
          installmentPeriod: 4,
        }).expect(201);
        ids.push(response.body.id);
        assert.equal(response.body.contractNumber, `Р-${suffix}/Р`);
        assert.equal(response.body.hasInstallment, true);
        await create('admin', {
          ...input,
          contractNumber: `Р-${suffix}`,
          hasInstallment: true,
          installmentPeriod: 4,
        }).expect(409);
        const plain = await create('admin', {
          ...input,
          contractNumber: `Обычный-${suffix}/Р`,
          hasInstallment: false,
        }).expect(201);
        ids.push(plain.body.id);
        assert.equal(plain.body.contractNumber, `Обычный-${suffix}`);
        const boundary = 'x'.repeat(253 - suffix.length) + suffix;
        const long = await create('designer', {
          ...input,
          contractNumber: boundary,
          hasInstallment: true,
          installmentPeriod: 8,
        }).expect(201);
        ids.push(long.body.id);
        assert.equal(long.body.contractNumber.length, 255);
      },
    );
    await t.test(
      'installment schedules use calendar months, allocate overpayments to the final month and lock terms',
      async () => {
        const response = await create('designer', {
          ...input,
          contractNumber: `График-${suffix}`,
          orderDate: '2028-01-31',
          hasInstallment: true,
          installmentPeriod: 2,
        }).expect(201);
        ids.push(response.body.id);
        assert.equal(
          response.body.contracts.find(
            (contract) => contract.kind === 'furniture',
          ).installmentPlan.firstPaymentDate,
          '2028-02-29',
        );
        const furniture = response.body.contracts.find(
          (contract) => contract.kind === 'furniture',
        );
        assert.deepEqual(
          furniture.installmentPlan.schedule.map((item) => [
            item.dueDate,
            item.amount,
            item.status,
          ]),
          [
            ['2028-02-29', '31250.13', 'upcoming'],
            ['2028-03-31', '31250.12', 'upcoming'],
          ],
        );
        await agents.designer
          .post(`/api/v1/contracts/${furniture.id}/payments`)
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            amount: '1000.00',
            receivedAt: '2028-01-31T09:00:00.000Z',
            method: 'QR-код',
            purpose: 'Доплата',
          })
          .expect(400);
        for (const receivedAt of [
          '2028-01-31T10:00:00.000Z',
          '2028-01-31T11:00:00.000Z',
        ]) {
          await agents.designer
            .post(`/api/v1/contracts/${furniture.id}/payments`)
            .set('X-CSRF-Token', agents.designer.token)
            .send({
              amount: '500.00',
              receivedAt,
              method: 'QR-код',
              purpose: 'Предоплата',
            })
            .expect(201);
        }
        await agents.designer
          .post(`/api/v1/contracts/${furniture.id}/payments`)
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            amount: '62000.00',
            receivedAt: '2028-01-31T12:00:00.000Z',
            method: 'QR-код',
            purpose: 'Предоплата',
          })
          .expect(400);
        await agents.designer
          .post(`/api/v1/contracts/${furniture.id}/payments`)
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            amount: '1000.00',
            receivedAt: '2028-01-31T12:05:00.000Z',
            method: 'QR-код',
            purpose: 'Доплата',
          })
          .expect(400);
        await agents.designer
          .post(`/api/v1/contracts/${furniture.id}/payments`)
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            amount: '50000.00',
            receivedAt: '2028-02-01T10:00:00.000Z',
            method: 'QR-код',
            purpose: 'Рассрочка',
            installmentScheduleItemId: furniture.installmentPlan.schedule[1].id,
          })
          .expect(400);
        await agents.designer
          .post(`/api/v1/contracts/${furniture.id}/payments`)
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            amount: '61500.25',
            receivedAt: '2028-01-31T12:10:00.000Z',
            method: 'QR-код',
            purpose: 'Предоплата',
          })
          .expect(201);
        await agents.designer
          .post(`/api/v1/contracts/${furniture.id}/payments`)
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            amount: '1.00',
            receivedAt: '2028-01-31T12:15:00.000Z',
            method: 'QR-код',
            purpose: 'Предоплата',
          })
          .expect(409);
        await agents.designer
          .post(`/api/v1/contracts/${furniture.id}/payments`)
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            amount: '1000.00',
            receivedAt: '2028-01-31T12:20:00.000Z',
            method: 'QR-код',
            purpose: 'Доплата',
          })
          .expect(400);
        await agents.designer
          .post(`/api/v1/contracts/${furniture.id}/payments`)
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            amount: '100.00',
            receivedAt: '2028-02-01T10:00:00.000Z',
            method: 'QR-код',
            purpose: 'Рассрочка',
            installmentScheduleItemId: furniture.installmentPlan.schedule[0].id,
          })
          .expect(400);
        const payment = await agents.designer
          .post(`/api/v1/contracts/${furniture.id}/payments`)
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            amount: '50000.00',
            receivedAt: '2028-02-01T10:00:00.000Z',
            method: 'QR-код',
            purpose: 'Рассрочка',
            installmentScheduleItemId: furniture.installmentPlan.schedule[0].id,
          })
          .expect(201);
        assert.equal(payment.body.installmentDueDate, '2028-02-29');
        const updatedOrder = await readOrder(agents.admin, response.body.id);
        const updatedSchedule = updatedOrder.body.contracts.find(
          (contract) => contract.kind === 'furniture',
        ).installmentPlan.schedule;
        assert.equal(updatedSchedule[0].paidAmount, '31250.13');
        assert.equal(updatedSchedule[0].balance, '0.00');
        assert.equal(updatedSchedule[0].status, 'paid');
        assert.equal(updatedSchedule[1].paidAmount, '18749.87');
        assert.equal(updatedSchedule[1].balance, '12500.25');
        assert.equal(updatedSchedule[1].status, 'partial');
        const fullyPaidPaymentDate = await agents.designer
          .get('/api/v1/orders?pageSize=100')
          .query({
            installmentPaymentDateFrom: '2028-02-29',
            installmentPaymentDateTo: '2028-02-29',
          })
          .expect(200);
        assert.ok(
          !fullyPaidPaymentDate.body.data.some(
            (order) => order.id === response.body.id,
          ),
        );
        for (const [date, matches] of [
          ['2026-11-15', true],
          ['2026-11-16', false],
        ]) {
          const deliveryAndPayment = await agents.designer
            .get('/api/v1/orders')
            .query({
              number: response.body.contractNumber,
              installmentPaymentDateFrom: '2028-03-31',
              installmentPaymentDateTo: '2028-03-31',
              deliveryDateFrom: date,
              deliveryDateTo: date,
            })
            .expect(200);
          assert.equal(deliveryAndPayment.body.total, matches ? 1 : 0);
          assert.deepEqual(
            deliveryAndPayment.body.data.map((order) => order.id),
            matches ? [response.body.id] : [],
          );
        }
        const partiallyPaidPaymentDate = await agents.designer
          .get('/api/v1/orders?pageSize=100')
          .query({
            installmentPaymentDateFrom: '2028-03-31',
            installmentPaymentDateTo: '2028-03-31',
          })
          .expect(200);
        assert.ok(
          partiallyPaidPaymentDate.body.data.some(
            (order) => order.id === response.body.id,
          ),
        );
        const combinedPaymentDateFilters = await agents.designer
          .get('/api/v1/orders?pageSize=1')
          .query({
            number: response.body.contractNumber,
            createdById: users.designer.id.toString(),
            hasInstallment: true,
            orderDateFrom: '2028-01-31',
            orderDateTo: '2028-01-31',
            installmentPaymentDateFrom: '2028-03-31',
            installmentPaymentDateTo: '2028-03-31',
          })
          .expect(200);
        assert.equal(combinedPaymentDateFilters.body.total, 1);
        assert.equal(combinedPaymentDateFilters.body.data.length, 1);
        assert.equal(
          combinedPaymentDateFilters.body.data[0].id,
          response.body.id,
        );
        const incompatibleInstallmentFilter = await agents.designer
          .get('/api/v1/orders?pageSize=100')
          .query({
            hasInstallment: false,
            installmentPaymentDateFrom: '2028-03-31',
            installmentPaymentDateTo: '2028-03-31',
          })
          .expect(200);
        assert.equal(incompatibleInstallmentFilter.body.total, 0);
        const missingPaymentDate = await agents.designer
          .get('/api/v1/orders?pageSize=100')
          .query({
            installmentPaymentDateFrom: '2028-03-01',
            installmentPaymentDateTo: '2028-03-30',
          })
          .expect(200);
        assert.ok(
          !missingPaymentDate.body.data.some(
            (order) => order.id === response.body.id,
          ),
        );
        await agents.designer
          .get('/api/v1/orders')
          .query({
            installmentPaymentDateFrom: '2028-03-01',
            installmentPaymentDateTo: '2028-02-29',
          })
          .expect(400);
        const unrelatedEdit = await update('admin', response.body.id, {
          ...input,
          contractNumber: response.body.contractNumber,
          orderDate: '2028-01-31',
          productionDays: 30,
          hasInstallment: true,
          installmentPeriod: 2,
          version: updatedOrder.body.version,
        }).expect(200);
        assert.equal(unrelatedEdit.body.productionDays, 30);
        await update('admin', response.body.id, {
          ...input,
          contractNumber: response.body.contractNumber,
          orderDate: '2028-02-01',
          hasInstallment: true,
          installmentPeriod: 2,
          version: unrelatedEdit.body.version,
        }).expect(409);
      },
    );
    await t.test(
      'only administrators and designers generate a legacy installment schedule once',
      async () => {
        const legacy = await prisma.order.create({
          data: {
            deliveryDateFrom: new Date('2026-11-08T00:00:00Z'),
            deliveryDateTo: new Date('2026-11-15T00:00:00Z'),
            id: randomUUID(),
            orderDate: new Date('2026-01-31T00:00:00.000Z'),
            createdById: users.admin.id,
            showroomId: assignments.showroomId,
            customerId: assignments.customerId,
            contracts: {
              create: {
                id: randomUUID(),
                kind: 'furniture',
                number: `Старый-график-${suffix}/Р`,
                contractDate: new Date('2026-01-31T00:00:00.000Z'),
                totalAmount: '100000.00',
                requiredPrepayment: '50000.00',
                paymentScheme: 'installment',
                installmentPlan: {
                  create: {
                    period: 2,
                    financedAmount: '50000.00',
                    monthlyPayment: '25000.00',
                  },
                },
              },
            },
          },
          include: { contracts: true },
        });
        ids.push(legacy.id);
        const activeAdditionalId = randomUUID();
        await prisma.contractPayment.createMany({
          data: [
            {
              id: randomUUID(),
              contractId: legacy.contracts[0].id,
              amount: '50000.00',
              receivedAt: new Date('2026-01-31T10:00:00.000Z'),
              purpose: 'Предоплата',
              recordedById: users.admin.id,
            },
            {
              id: activeAdditionalId,
              contractId: legacy.contracts[0].id,
              amount: '10000.00',
              receivedAt: new Date('2026-02-01T10:00:00.000Z'),
              purpose: 'Доплата',
              recordedById: users.admin.id,
            },
          ],
        });
        const generated = await agents.designer
          .post(`/api/v1/orders/${legacy.id}/installment-schedule`)
          .set('X-CSRF-Token', agents.designer.token)
          .expect(201);
        assert.equal(
          generated.body.contracts.find(
            (contract) => contract.kind === 'furniture',
          ).installmentPlan.firstPaymentDate,
          '2026-02-28',
        );
        assert.equal(
          generated.body.contracts[0].installmentPlan.schedule.length,
          2,
        );
        assert.equal(
          generated.body.contracts[0].installmentPlan.schedule[0].paidAmount,
          '10000.00',
        );
        assert.equal(
          generated.body.contracts[0].installmentPlan.schedule[1].paidAmount,
          '0.00',
        );
        assert.equal(
          await prisma.installmentPaymentAllocation.count({
            where: { paymentId: activeAdditionalId },
          }),
          1,
        );
        await agents.admin
          .post(`/api/v1/orders/${legacy.id}/installment-schedule`)
          .set('X-CSRF-Token', agents.admin.token)
          .expect(409);
      },
    );
    await t.test(
      'legacy schedule generation rejects ambiguous receipts without changing data',
      async () => {
        const legacy = await prisma.order.create({
          data: {
            deliveryDateFrom: new Date('2026-11-08T00:00:00Z'),
            deliveryDateTo: new Date('2026-11-15T00:00:00Z'),
            id: randomUUID(),
            orderDate: new Date('2026-01-31T00:00:00.000Z'),
            createdById: users.admin.id,
            showroomId: assignments.showroomId,
            customerId: assignments.customerId,
            contracts: {
              create: {
                id: randomUUID(),
                kind: 'furniture',
                number: `Неоднозначный-график-${suffix}/Р`,
                contractDate: new Date('2026-01-31T00:00:00.000Z'),
                totalAmount: '100000.00',
                requiredPrepayment: '50000.00',
                paymentScheme: 'installment',
                installmentPlan: {
                  create: {
                    period: 2,
                    financedAmount: '50000.00',
                    monthlyPayment: '25000.00',
                  },
                },
              },
            },
          },
          include: { contracts: true },
        });
        ids.push(legacy.id);
        await prisma.contractPayment.create({
          data: {
            id: randomUUID(),
            contractId: legacy.contracts[0].id,
            amount: '10000.00',
            receivedAt: new Date('2026-02-01T10:00:00.000Z'),
            purpose: null,
            recordedById: users.admin.id,
          },
        });

        await agents.admin
          .post(`/api/v1/orders/${legacy.id}/installment-schedule`)
          .set('X-CSRF-Token', agents.admin.token)
          .expect(409);
        const unchanged = await prisma.installmentPlan.findUniqueOrThrow({
          where: { contractId: legacy.contracts[0].id },
          include: { scheduleItems: true },
        });
        assert.equal(unchanged.firstPaymentDate, null);
        assert.equal(unchanged.scheduleItems.length, 0);
      },
    );
    await t.test(
      'contract uniqueness is enforced even for concurrent requests',
      async () => {
        const responses = await Promise.all([
          create('admin', { ...input, contractNumber: `Уникальный-${suffix}` }),
          create('designer', {
            ...input,
            contractNumber: `Уникальный-${suffix}`,
          }),
        ]);
        for (const response of responses)
          if (response.status === 201) ids.push(response.body.id);
        assert.deepEqual(
          responses.map((response) => response.status).sort(),
          [201, 409],
        );
        assert.equal(
          await prisma.contract.count({
            where: {
              number: `Уникальный-${suffix}`,
              kind: 'furniture',
            },
          }),
          1,
        );
        await create('designer', {
          ...input,
          contractNumber: `  Уникальный-${suffix}  `,
        }).expect(409);
      },
    );
    await t.test(
      'every role edits remaining fields and preserves identity',
      async () => {
        let current = (await readOrder(agents.admin, ids[0])).body;
        for (const [index, role] of ['admin', 'designer'].entries()) {
          const data = {
            ...input,
            contractNumber: `Правка-${suffix}-${index}`,
            hasInstallment: index === 0,
            installmentPeriod: index === 0 ? 2 : null,
            productType: 'cabinetFurniture',
            deliveryDateFrom: '2026-11-08',
            deliveryDateTo: '2026-11-15',
            deliveryCost: '0.10',
            assemblyCost: '0.20',
            version: current.version,
          };
          const response = await update(role, current.id, data).expect(200);
          assert.equal(response.body.id, current.id);
          assert.equal('createdAt' in response.body, false);
          assert.deepEqual(response.body.createdBy, current.createdBy);
          assert.equal(response.body.version, current.version + 1);
          assert.equal(
            response.body.contractNumber,
            `${data.contractNumber}${data.hasInstallment ? '/Р' : ''}`,
          );
          assert.equal(await serviceCost(response.body.id), '0.30');
          current = response.body;
          assert.deepEqual(
            (await readOrder(agents[role], current.id)).body,
            current,
          );
        }
      },
    );
    await t.test(
      'invalid edits, unique numbers and missing records leave data intact',
      async () => {
        const current = (await readOrder(agents.admin, ids[0])).body;
        const valid = {
          ...input,
          contractNumber: current.contractNumber,
          version: current.version,
        };
        for (const invalid of [
          { productType: undefined },
          { productType: null },
          { productType: 'unknown' },
          { version: undefined },
          { version: -1 },
          { version: '3' },
          { version: 0.5 },
          { contractNumber: ' ' },
          { contractNumber: '/Р' },
          { status: 'cancelled' },
          { designerId: users.designer.id.toString() },
          { deliveryCost: '-1' },
          { assemblyCost: '1.001' },
          { servicesCost: '100' },
          { installationAt: '2026-12-01' },
        ])
          await update('designer', current.id, { ...valid, ...invalid }).expect(
            400,
          );
        const occupied = await prisma.order.findUnique({
          where: { id: ids[1] },
          include: {
            contracts: { where: { kind: 'furniture' } },
          },
        });
        await update('designer', current.id, {
          ...valid,
          contractNumber: occupied.contracts[0].number,
        }).expect(409);
        assert.deepEqual(
          (await readOrder(agents.admin, current.id)).body,
          current,
        );
        await agents.admin.get('/api/v1/orders/missing').expect(404);
        await update('admin', 'missing', valid).expect(404);
        await request(server).get('/api/v1/orders').expect(401);
        await agents.admin
          .patch(`/api/v1/orders/${current.id}`)
          .send(valid)
          .expect(403);
      },
    );
    await t.test(
      'concurrent editors cannot silently overwrite each other',
      async () => {
        const current = (await readOrder(agents.admin, ids[0])).body;
        const data = {
          ...input,
          contractNumber: current.contractNumber,
          version: current.version,
        };
        const responses = await Promise.all([
          update('designer', current.id, { ...data, deliveryCost: '11' }),
          update('designer', current.id, { ...data, deliveryCost: '22' }),
        ]);
        assert.deepEqual(
          responses.map((response) => response.status).sort(),
          [200, 409],
        );
        const winner = responses.find(
          (response) => response.status === 200,
        ).body;
        assert.deepEqual(
          (await readOrder(agents.admin, current.id)).body,
          winner,
        );
        await update('admin', current.id, data).expect(409);
      },
    );
    await t.test(
      'UUID-backed orders retain required prices and customer links',
      async () => {
        const customer = await prisma.customer.create({
          data: {
            id: randomUUID(),
            firstName: 'Имя',
            lastName: 'Фамилия',
            phoneNumber: '+70000000000',
          },
        });
        try {
          const legacy = await prisma.order.create({
            data: {
              deliveryDateFrom: new Date('2026-11-08T00:00:00Z'),
              deliveryDateTo: new Date('2026-11-15T00:00:00Z'),
              id: randomUUID(),
              createdById: users.admin.id,
              showroomId: assignments.showroomId,
              customerId: customer.id,
              contracts: {
                create: {
                  id: randomUUID(),
                  kind: 'furniture',
                  number: `Старый-${suffix}`,
                  contractDate: new Date(),
                  totalAmount: '100',
                  requiredPrepayment: '0',
                },
              },
            },
            include: { contracts: true },
          });
          ids.push(legacy.id);
          const response = await update('designer', legacy.id, {
            ...input,
            contractNumber: legacy.contracts[0].number,
            customerId: undefined,
            showroomId: undefined,
            productCost: '100',
            prepayment: '0',
            version: 0,
          }).expect(200);
          assert.equal(response.body.productCost, '100.00');
          assert.equal(
            (await prisma.order.findUnique({ where: { id: legacy.id } }))
              .customerId,
            customer.id,
          );
          await prisma.order.delete({ where: { id: legacy.id } });
        } finally {
          await prisma.order.deleteMany({
            where: { customerId: customer.id },
          });
          await prisma.customer.delete({ where: { id: customer.id } });
        }
      },
    );
    await t.test(
      'only an authenticated administrator with CSRF may delete an order',
      async () => {
        const id = ids[1];
        const before = (await readOrder(agents.admin, id)).body;
        for (const role of roles.filter((role) => role !== 'admin'))
          await remove(role, id).expect(403);
        const anon = request.agent(server);
        const token = (await anon.get('/api/v1/auth/csrf')).body.csrfToken;
        await anon
          .delete(`/api/v1/orders/${id}`)
          .set('X-CSRF-Token', token)
          .expect(401);
        await agents.admin.delete(`/api/v1/orders/${id}`).expect(403);
        await agents.admin
          .delete(`/api/v1/orders/${id}`)
          .set('X-CSRF-Token', agents.admin.token)
          .set('Origin', 'https://other.test')
          .expect(403);
        assert.deepEqual((await readOrder(agents.admin, id)).body, before);
        const deleted = await remove('admin', id).expect(204);
        assert.equal(deleted.text, '');
        assert.equal(await prisma.order.findUnique({ where: { id } }), null);
        await agents.designer.get(`/api/v1/orders/${id}`).expect(404);
        await remove('admin', id).expect(404);
      },
    );
    await t.test(
      'customer access, validation and searchable creation for every employee role',
      async () => {
        await request(server).get('/api/v1/customers').expect(401);
        const anon = request.agent(server);
        const token = (await anon.get('/api/v1/auth/csrf')).body.csrfToken;
        const customerInput = {
          firstName: `Анна-${suffix}`,
          lastName: 'Иванова',
          middleName: 'Сергеевна',
          phoneNumber: '+7 (999) 123-45-67',
        };
        await anon
          .post('/api/v1/customers')
          .set('X-CSRF-Token', token)
          .send(customerInput)
          .expect(401);
        await agents.designer
          .post('/api/v1/customers')
          .send(customerInput)
          .expect(403);
        await agents.designer
          .post('/api/v1/customers')
          .set('X-CSRF-Token', agents.designer.token)
          .set('Origin', 'https://other.test')
          .send(customerInput)
          .expect(403);
        for (const role of roles) {
          const response = await agents[role]
            .post('/api/v1/customers')
            .set('X-CSRF-Token', agents[role].token)
            .send({
              ...customerInput,
              firstName: `  ${role}-${suffix}  `,
              middleName: role === 'admin' ? '  Сергеевна  ' : undefined,
            })
            .expect(201);
          customerIds.push(response.body.id);
          assert.deepEqual(response.body, {
            ...customerInput,
            phoneNumber: '+79991234567',
            id: response.body.id,
            type: 'individual',
            firstName: `${role}-${suffix}`,
            middleName: role === 'admin' ? 'Сергеевна' : null,
            email: null,
            passportNumber: null,
            passportIssuedBy: null,
            legalName: null,
            inn: null,
            kpp: null,
            ogrn: null,
            bik: null,
            settlementAccount: null,
            bankName: null,
            directorName: null,
            canChangeType: true,
            version: 0,
            updatedAt: response.body.updatedAt,
          });
          const lookup = await agents[role]
            .get('/api/v1/customers')
            .query({ search: `иванова ${role}-${suffix}` })
            .expect(200);
          assert.deepEqual(lookup.body.data, [response.body]);
        }
        const phoneLookup = await agents.designer
          .get('/api/v1/customers')
          .query({ search: '123-45-67' })
          .expect(200);
        assert.ok(
          customerIds.every((id) =>
            phoneLookup.body.data.some((customer) => customer.id === id),
          ),
        );
        const legalInput = {
          type: 'legalEntity',
          legalName: `ООО «Тест-${suffix}»`,
          inn: '7801234567',
          kpp: '780101001',
          ogrn: '1234567890123',
          bik: '044030653',
          settlementAccount: '40702810100000000001',
          bankName: 'Тестовый банк',
          directorName: 'Иванов Иван Иванович',
        };
        const legal = await agents.admin
          .post('/api/v1/customers')
          .set('X-CSRF-Token', agents.admin.token)
          .send(legalInput)
          .expect(201);
        customerIds.push(legal.body.id);
        assert.equal(legal.body.type, 'legalEntity');
        assert.equal(legal.body.firstName, null);
        assert.equal(legal.body.canChangeType, true);
        const legalOrder = await create('designer', {
          ...input,
          contractNumber: `ЮР-${suffix}`,
          customerId: legal.body.id,
          productCost: '100000.00',
          prepayment: '50000.00',
          mattresses: [],
        }).expect(201);
        ids.push(legalOrder.body.id);
        assert.equal(legalOrder.body.contractNumber, `ЮР-${suffix}/ЮР`);
        assert.deepEqual(
          legalOrder.body.contracts.map((contract) => contract.number).sort(),
          [`ЮР-${suffix}/ЮР`, `ЮР-${suffix}/ЮР/У`].sort(),
        );
        const filterOptions = await agents.designer
          .get('/api/v1/orders/filter-options')
          .expect(200);
        assert.deepEqual(
          filterOptions.body.customers.find(
            (customer) => customer.id === legal.body.id,
          ),
          { id: legal.body.id, name: legalInput.legalName },
        );
        await agents.admin
          .patch(`/api/v1/customers/${legal.body.id}`)
          .set('X-CSRF-Token', agents.admin.token)
          .send({
            type: 'individual',
            firstName: 'Иван',
            lastName: 'Иванов',
            phoneNumber: '+79991234567',
            version: legal.body.version,
          })
          .expect(409);
        await create('designer', {
          ...input,
          contractNumber: `ЮР-Р-${suffix}`,
          customerId: legal.body.id,
          hasInstallment: true,
          installmentPeriod: 2,
          productCost: '100000.00',
          prepayment: '50000.00',
        }).expect(400);
        await create('designer', {
          ...input,
          contractNumber: `ЮР-М-${suffix}`,
          customerId: legal.body.id,
          productCost: '100000.00',
          prepayment: '50000.00',
          mattresses: [
            {
              series: 'Тест',
              widthMm: 1800,
              lengthMm: 2000,
              cover: 'Трикотаж',
              quantity: 1,
              unitPrice: '10000.00',
              requiredPrepayment: '5000.00',
            },
          ],
        }).expect(400);
        for (const invalid of [
          { firstName: '   ' },
          { lastName: '' },
          { phoneNumber: '123' },
          { phoneNumber: 'not-a-phone' },
          { firstName: 'x'.repeat(256) },
        ])
          await agents.admin
            .post('/api/v1/customers')
            .set('X-CSRF-Token', agents.admin.token)
            .send({ ...customerInput, ...invalid })
            .expect(400);
        await agents.admin
          .get('/api/v1/customers')
          .query({ search: 'x'.repeat(256) })
          .expect(400);
        assert.equal(
          await prisma.customer.count({ where: { id: { in: customerIds } } }),
          roles.length + 1,
        );
      },
    );
    await t.test(
      'order comments persist, validate, preserve and clear for both roles',
      async () => {
        for (const role of roles) {
          const base = {
            ...input,
            contractNumber: `Комментарий-${suffix}-${role}`,
          };
          let response = await create(role, {
            ...base,
            comment: '  Позвонить заранее.\nКод: 123  ',
          }).expect(201);
          const id = response.body.id;
          ids.push(id);
          assert.equal(response.body.comment, 'Позвонить заранее.\nКод: 123');
          assert.equal(
            (await prisma.order.findUniqueOrThrow({ where: { id } })).comment,
            response.body.comment,
          );
          assert.equal(
            (await readOrder(agents[role], id)).body.comment,
            response.body.comment,
          );
          response = await update(role, id, {
            ...base,
            version: response.body.version,
          }).expect(200);
          assert.equal(response.body.comment, 'Позвонить заранее.\nКод: 123');
          for (const value of [
            'я'.repeat(5000),
            '  ',
            'Заменённый комментарий',
            null,
          ]) {
            response = await update(role, id, {
              ...base,
              version: response.body.version,
              comment: value,
            }).expect(200);
            assert.equal(response.body.comment, value?.trim() || null);
          }
          for (const comment of ['я'.repeat(5001), 123, {}, []]) {
            await create(role, { ...base, comment }).expect(400);
            await update(role, id, {
              ...base,
              version: response.body.version,
              comment,
            }).expect(400);
          }
        }
        for (const [index, comment] of [undefined, null, '   '].entries()) {
          const response = await create('admin', {
            ...input,
            contractNumber: `Без-комментария-${suffix}-${index}`,
            comment,
          }).expect(201);
          ids.push(response.body.id);
          assert.equal(response.body.comment, null);
        }
      },
    );
    await t.test(
      'order delivery details persist independently, validate and support PATCH preservation and clearing',
      async () => {
        const basic = {
          firstName: 'Имя',
          lastName: `Доставка-${suffix}`,
          phoneNumber: '+79991234567',
        };
        const customer = await agents.designer
          .post('/api/v1/customers')
          .set('X-CSRF-Token', agents.designer.token)
          .send(basic)
          .expect(201);
        customerIds.push(customer.body.id);
        for (const key of ['address', 'floor', 'elevator'])
          assert.ok(!(key in customer.body));
        const lookup = await agents.designer
          .get('/api/v1/customers')
          .query({ search: basic.lastName })
          .expect(200);
        assert.deepEqual(lookup.body.data, [customer.body]);
        for (const [index, elevator] of [
          'none',
          'freight',
          'passenger',
        ].entries()) {
          const details = {
            address: 'Москва, дом 10',
            floor: [-1, 0, 5][index],
            elevator,
          };
          const linked = await create('designer', {
            ...input,
            ...details,
            address: '  Москва, дом 10  ',
            contractNumber: `Доставка-${suffix}-${elevator}`,
            customerId: customer.body.id,
          }).expect(201);
          ids.push(linked.body.id);
          assert.deepEqual(linked.body.customer, {
            ...customer.body,
            canChangeType: false,
          });
          if (index === 0) {
            const filtered = await agents.designer
              .get('/api/v1/orders?pageSize=100')
              .query({ customerId: customer.body.id })
              .expect(200);
            assert.ok(
              filtered.body.data.some((order) => order.id === linked.body.id),
            );
            const missing = await agents.designer
              .get('/api/v1/orders?pageSize=100')
              .query({
                customerId: '00000000-0000-4000-8000-000000000000',
              })
              .expect(200);
            assert.ok(
              !missing.body.data.some((order) => order.id === linked.body.id),
            );
            await agents.designer
              .get('/api/v1/orders')
              .query({ customerId: 'not-a-uuid' })
              .expect(400);
          }
          const stored = await prisma.order.findUnique({
            where: { id: linked.body.id },
          });
          const read = await readOrder(agents.designer, linked.body.id);
          const listed = await agents.designer
            .get('/api/v1/orders?pageSize=100')
            .expect(200);
          for (const order of [
            linked.body,
            stored,
            read.body,
            listed.body.data.find((row) => row.id === linked.body.id),
          ]) {
            for (const [key, value] of Object.entries(details))
              assert.equal(order[key], value);
          }
          const preserved = await update('designer', linked.body.id, {
            ...input,
            contractNumber: linked.body.contractNumber,
            version: 0,
            customerId: customer.body.id,
          }).expect(200);
          assert.equal(preserved.body.customer.id, customer.body.id);
          for (const [key, value] of Object.entries(details))
            assert.equal(preserved.body[key], value);
          const cleared = await update('designer', linked.body.id, {
            ...input,
            contractNumber: linked.body.contractNumber,
            version: 1,
            address: '   ',
            floor: null,
            elevator: null,
          }).expect(200);
          for (const key of ['address', 'floor', 'elevator'])
            assert.equal(cleared.body[key], null);
          const afterClear = await prisma.order.findUnique({
            where: { id: linked.body.id },
          });
          for (const key of ['address', 'floor', 'elevator'])
            assert.equal(afterClear[key], null);
        }
        // Two orders for the same customer may have different destinations.
        const independent = [];
        for (const address of ['Москва', 'Тула']) {
          const response = await create('admin', {
            ...input,
            contractNumber: `Адрес-${suffix}-${address}`,
            customerId: customer.body.id,
            address,
          }).expect(201);
          ids.push(response.body.id);
          independent.push(response.body);
        }
        await agents.designer
          .patch(`/api/v1/customers/${customer.body.id}`)
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            ...basic,
            firstName: 'Новое имя',
            version: customer.body.version,
          })
          .expect(200);
        for (const order of independent) {
          const read = await readOrder(agents.designer, order.id);
          assert.equal(read.body.address, order.address);
          assert.equal(read.body.customer.firstName, 'Новое имя');
        }
        for (const [index, values] of [
          {},
          { address: '   ' },
          { address: null, floor: null, elevator: null },
        ].entries()) {
          const response = await create('admin', {
            ...input,
            contractNumber: `Пустая-доставка-${suffix}-${index}`,
            ...values,
          }).expect(201);
          ids.push(response.body.id);
          for (const key of ['address', 'floor', 'elevator'])
            assert.equal(response.body[key], null);
        }
        const before = await prisma.order.count();
        for (const invalid of [
          { address: 'x'.repeat(1001) },
          { address: 5 },
          { floor: 1.5 },
          { floor: '5' },
          { floor: 2147483648 },
          { floor: -2147483649 },
          { elevator: 'unknown' },
          { elevator: '' },
          { elevator: false },
        ]) {
          await create('admin', {
            ...input,
            contractNumber: `Неверная-доставка-${suffix}`,
            ...invalid,
          }).expect(400);
          await update('designer', independent[0].id, {
            ...input,
            contractNumber: independent[0].contractNumber,
            version: 0,
            ...invalid,
          }).expect(400);
        }
        assert.equal(await prisma.order.count(), before);
        // Former customer fields are rejected even when valid delivery values are supplied.
        for (const details of [
          { address: 'Москва' },
          { floor: 0 },
          { elevator: 'freight' },
        ]) {
          await agents.admin
            .post('/api/v1/customers')
            .set('X-CSRF-Token', agents.admin.token)
            .send({ ...basic, ...details })
            .expect(400);
          await agents.designer
            .patch(`/api/v1/customers/${customer.body.id}`)
            .set('X-CSRF-Token', agents.designer.token)
            .send({ ...basic, version: 1, ...details })
            .expect(400);
        }
      },
    );
    await t.test(
      'delivery range is required, date-only, ordered and preserved on PATCH',
      async () => {
        for (const invalid of [
          { deliveryDateFrom: undefined },
          { deliveryDateTo: undefined },
          { deliveryDateFrom: null },
          { deliveryDateTo: '2026-02-30' },
          { deliveryDateFrom: '2026-11-08T00:00:00Z' },
          { deliveryDateFrom: '2026-11-16' },
        ]) {
          await create('designer', { ...input, ...invalid }).expect(400);
        }
        const created = await create('designer', {
          ...input,
          contractNumber: `Диапазон-${suffix}`,
          deliveryDateFrom: '2028-02-29',
          deliveryDateTo: '2028-02-29',
        }).expect(201);
        ids.push(created.body.id);
        assert.equal(created.body.deliveryDateFrom, '2028-02-29');
        assert.equal(created.body.deliveryDateTo, '2028-02-29');
        const stored = await prisma.order.findUniqueOrThrow({
          where: { id: created.body.id },
        });
        assert.equal(
          stored.deliveryDateFrom.toISOString(),
          '2028-02-29T00:00:00.000Z',
        );
        const withoutRange = { ...input };
        delete withoutRange.deliveryDateFrom;
        delete withoutRange.deliveryDateTo;
        const preserved = await update('designer', created.body.id, {
          ...withoutRange,
          contractNumber: created.body.contractNumber,
          version: 0,
        }).expect(200);
        assert.equal(preserved.body.deliveryDateFrom, '2028-02-29');
        assert.equal(preserved.body.deliveryDateTo, '2028-02-29');
        await update('designer', created.body.id, {
          ...withoutRange,
          contractNumber: created.body.contractNumber,
          version: 1,
          deliveryDateTo: '2028-02-28',
        }).expect(400);
        const edited = await update('admin', created.body.id, {
          ...withoutRange,
          contractNumber: created.body.contractNumber,
          version: 1,
          deliveryDateTo: '2028-03-03',
        }).expect(200);
        assert.equal(edited.body.deliveryDateFrom, '2028-02-29');
        assert.equal(edited.body.deliveryDateTo, '2028-03-03');
        for (const [range, matches] of [
          [
            { deliveryDateFrom: '2028-03-03', deliveryDateTo: '2028-03-03' },
            true,
          ],
          [
            { deliveryDateFrom: '2028-02-29', deliveryDateTo: '2028-02-29' },
            true,
          ],
          [
            { deliveryDateFrom: '2028-03-01', deliveryDateTo: '2028-03-02' },
            true,
          ],
          [
            { deliveryDateFrom: '2028-02-01', deliveryDateTo: '2028-03-20' },
            true,
          ],
          [{ deliveryDateFrom: '2028-03-04' }, false],
          [{ deliveryDateTo: '2028-02-28' }, false],
          [{ deliveryDateTo: '2028-02-29' }, true],
          [{ deliveryDateFrom: '2028-03-03' }, true],
        ]) {
          const filtered = await agents.designer
            .get('/api/v1/orders')
            .query({
              number: created.body.contractNumber,
              ...range,
              pageSize: 1,
            })
            .expect(200);
          assert.equal(filtered.body.total, matches ? 1 : 0);
          assert.deepEqual(
            filtered.body.data.map((order) => order.id),
            matches ? [created.body.id] : [],
          );
        }
        for (const invalid of [
          { deliveryDateFrom: '2028-03-04', deliveryDateTo: '2028-03-03' },
          { deliveryDateFrom: '2028-02-30' },
          { deliveryDateTo: '2028-03-03T00:00:00Z' },
        ]) {
          await agents.designer
            .get('/api/v1/orders')
            .query(invalid)
            .expect(400);
        }
      },
    );
    await t.test(
      'order dates, production days and lifting prices persist independently and old PATCH preserves them',
      async () => {
        const created = await create('designer', {
          ...input,
          contractNumber: `Дата-${suffix}`,
          orderDate: '2024-02-29',
          productionDays: 35,
          liftingCost: '5000.10',
        }).expect(201);
        ids.push(created.body.id);
        assert.equal(created.body.orderDate, '2024-02-29');
        assert.equal(created.body.productionDays, 35);
        assert.equal(created.body.liftingCost, '5000.10');
        assert.equal(await serviceCost(created.body.id), '6251.24');
        const stored = await prisma.order.findUnique({
          where: { id: created.body.id },
        });
        assert.equal(
          stored.orderDate.toISOString(),
          '2024-02-29T00:00:00.000Z',
        );
        const preserved = await update('designer', created.body.id, {
          ...input,
          contractNumber: created.body.contractNumber,
          version: 0,
        }).expect(200);
        assert.equal(preserved.body.orderDate, '2024-02-29');
        assert.equal(preserved.body.productionDays, 35);
        assert.equal(preserved.body.liftingCost, '5000.10');
        const edited = await update('admin', created.body.id, {
          ...input,
          contractNumber: created.body.contractNumber,
          version: 1,
          orderDate: '2026-10-01',
          productionDays: 40,
          liftingCost: '0.20',
        }).expect(200);
        assert.equal(edited.body.orderDate, '2026-10-01');
        assert.equal(edited.body.productionDays, 40);
        assert.equal(edited.body.liftingCost, '0.20');
        assert.equal(await serviceCost(edited.body.id), '6251.24');
        assert.equal('createdAt' in edited.body, false);
        assert.deepEqual(
          (await readOrder(agents.designer, created.body.id)).body,
          edited.body,
        );
        const listed = await agents.admin
          .get('/api/v1/orders?pageSize=100')
          .expect(200);
        assert.deepEqual(
          listed.body.data.find((row) => row.id === created.body.id),
          edited.body,
        );
        const contractsBefore = await prisma.contract.findMany({
          where: { orderId: created.body.id },
          orderBy: { id: 'asc' },
        });
        const liftingOnly = await update('admin', created.body.id, {
          ...input,
          contractNumber: created.body.contractNumber,
          version: edited.body.version,
          liftingCost: '9999.99',
        }).expect(200);
        assert.equal(liftingOnly.body.totalCost, edited.body.totalCost);
        assert.equal(liftingOnly.body.balance, edited.body.balance);
        assert.equal(liftingOnly.body.liftingCost, '9999.99');
        assert.deepEqual(
          await prisma.contract.findMany({
            where: { orderId: created.body.id },
            orderBy: { id: 'asc' },
          }),
          contractsBefore,
        );
        const legacy = await prisma.order.findUnique({
          where: { id: ids[0] },
          include: {
            contracts: {
              where: { kind: 'services' },
              include: {
                serviceLines: { where: { kind: 'lifting' } },
              },
            },
          },
        });
        const [{ today }] = await prisma.$queryRawUnsafe(
          "SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Moscow')::date::text AS today",
        );
        assert.equal(legacy.orderDate.toISOString().slice(0, 10), today);
        assert.equal(legacy.liftingCost.toFixed(2), '0.00');
        assert.deepEqual(legacy.contracts[0].serviceLines, []);
        for (const invalid of [
          { orderDate: '2025-02-29' },
          { orderDate: '2026-04-31' },
          { orderDate: '2026-13-01' },
          { orderDate: '2026-10-01T00:00:00Z' },
          { orderDate: '01.10.2026' },
          { orderDate: '0000-01-01' },
          { orderDate: null },
          { productionDays: null },
          { productionDays: 0 },
          { productionDays: 1.5 },
          { productionDays: 366 },
          { liftingCost: null },
          { liftingCost: -1 },
          { liftingCost: '-1' },
          { liftingCost: '1.001' },
          { liftingCost: '10000000000' },
        ]) {
          await create('designer', {
            ...input,
            contractNumber: `Неверный-${suffix}`,
            ...invalid,
          }).expect(400);
          await update('admin', created.body.id, {
            ...input,
            contractNumber: created.body.contractNumber,
            version: liftingOnly.body.version,
            ...invalid,
          }).expect(400);
        }
        assert.deepEqual(
          (await readOrder(agents.admin, created.body.id)).body,
          liftingOnly.body,
        );
      },
    );
    await t.test(
      'customer email and passports are trimmed, nullable, preserved for legacy updates and included in reads',
      async () => {
        const basic = {
          firstName: 'Тест',
          lastName: `Паспорт-${suffix}`,
          phoneNumber: '+79991234567',
        };
        const created = await agents.designer
          .post('/api/v1/customers')
          .set('X-CSRF-Token', agents.designer.token)
          .send({
            ...basic,
            email: '  client@example.test  ',
            passportNumber: '  4510 123456  ',
            passportIssuedBy: '  Тестовый отдел  ',
          })
          .expect(201);
        customerIds.push(created.body.id);
        assert.equal(created.body.email, 'client@example.test');
        assert.equal(created.body.passportNumber, '4510 123456');
        assert.equal(created.body.passportIssuedBy, 'Тестовый отдел');
        const lookup = await agents.designer
          .get('/api/v1/customers')
          .query({ search: basic.lastName })
          .expect(200);
        assert.deepEqual(lookup.body.data, [created.body]);
        const emailLookup = await agents.designer
          .get('/api/v1/customers')
          .query({ search: 'client@example.test' })
          .expect(200);
        assert.deepEqual(emailLookup.body.data, [created.body]);
        const listed = await agents.designer
          .get('/api/v1/customers/page?pageSize=100')
          .expect(200);
        assert.deepEqual(
          listed.body.data.find((row) => row.id === created.body.id),
          created.body,
        );
        const linked = await create('designer', {
          ...input,
          contractNumber: `Паспорт-${suffix}`,
          customerId: created.body.id,
        }).expect(201);
        ids.push(linked.body.id);
        assert.deepEqual(linked.body.customer, {
          ...created.body,
          canChangeType: false,
        });
        let customerVersion = created.body.version;
        const patch = (data) =>
          agents.designer
            .patch(`/api/v1/customers/${created.body.id}`)
            .set('X-CSRF-Token', agents.designer.token)
            .send({ ...data, version: customerVersion });
        const preserved = await patch(basic).expect(200);
        assert.equal(preserved.body.version, created.body.version + 1);
        assert.equal(preserved.body.firstName, created.body.firstName);
        assert.equal(preserved.body.email, created.body.email);
        customerVersion = preserved.body.version;
        for (const invalid of [
          { email: 'invalid-email' },
          { email: `${'x'.repeat(243)}@example.test` },
          { email: false },
          { passportNumber: 'x'.repeat(33) },
          { passportIssuedBy: 'x'.repeat(256) },
          { passportNumber: 12 },
          { passportIssuedBy: false },
        ]) {
          await patch({ ...basic, ...invalid }).expect(400);
          await agents.designer
            .post('/api/v1/customers')
            .set('X-CSRF-Token', agents.designer.token)
            .send({ ...basic, ...invalid })
            .expect(400);
        }
        const edited = await patch({
          ...basic,
          email: 'new-client@example.test',
          passportNumber: '0000 654321',
          passportIssuedBy: 'Новый тестовый отдел',
        }).expect(200);
        customerVersion = edited.body.version;
        assert.equal(edited.body.email, 'new-client@example.test');
        assert.equal(edited.body.passportNumber, '0000 654321');
        const reread = await readOrder(agents.admin, linked.body.id);
        assert.deepEqual(reread.body.customer, edited.body);
        const cleared = await patch({
          ...basic,
          email: '   ',
          passportNumber: '   ',
          passportIssuedBy: null,
        }).expect(200);
        customerVersion = cleared.body.version;
        assert.equal(cleared.body.email, null);
        assert.equal(cleared.body.passportNumber, null);
        assert.equal(cleared.body.passportIssuedBy, null);
        const stored = await prisma.customer.findUnique({
          where: { id: created.body.id },
        });
        assert.equal(stored.email, null);
        assert.equal(stored.passportNumber, null);
        assert.equal(stored.passportIssuedBy, null);
      },
    );
    await t.test(
      'orders require customer links; omitted links are preserved and explicit null is rejected',
      async () => {
        const created = await create('designer', {
          ...input,
          contractNumber: `Заказчик-${suffix}`,
          customerId: customerIds[0],
        }).expect(201);
        ids.push(created.body.id);
        assert.equal(created.body.customer.id, customerIds[0]);
        assert.equal(
          (await prisma.order.findUnique({ where: { id: created.body.id } }))
            .customerId,
          customerIds[0],
        );
        const data = {
          ...input,
          contractNumber: created.body.contractNumber,
          version: 0,
        };
        delete data.customerId;
        delete data.showroomId;
        const preserved = await update(
          'designer',
          created.body.id,
          data,
        ).expect(200);
        assert.equal(preserved.body.customer.id, customerIds[0]);
        const reassigned = await update('designer', created.body.id, {
          ...data,
          version: 1,
          customerId: customerIds[1],
        }).expect(200);
        assert.equal(reassigned.body.customer.id, customerIds[1]);
        await update('admin', created.body.id, {
          ...data,
          version: 2,
          customerId: null,
        }).expect(400);
        await create('designer', {
          ...input,
          contractNumber: `Нет-заказчика-${suffix}`,
          customerId: 'missing-customer',
        }).expect(400);
        await update('admin', created.body.id, {
          ...data,
          version: 3,
          customerId: 'missing-customer',
        }).expect(400);
        await create('admin', { ...input, customerId: '' }).expect(400);
        assert.deepEqual(
          (await readOrder(agents.admin, created.body.id)).body,
          reassigned.body,
        );
      },
    );
    await t.test(
      'customer and showroom assignments are required and cannot be cleared',
      async () => {
        const created = await create('admin', {
          ...input,
          contractNumber: `Обязательные-${suffix}`,
        }).expect(201);
        ids.push(created.body.id);
        for (const field of ['customerId', 'showroomId']) {
          for (const value of [
            undefined,
            null,
            '',
            'not-a-uuid',
            randomUUID(),
          ]) {
            const invalid = { ...input, [field]: value };
            await create('designer', invalid).expect(400);
            if (value !== undefined) {
              await update('designer', created.body.id, {
                ...invalid,
                contractNumber: created.body.number,
                version: 0,
              }).expect(400);
            }
          }
        }
        const omitted = {
          ...input,
          contractNumber: created.body.number,
          version: 0,
        };
        delete omitted.customerId;
        delete omitted.showroomId;
        const preserved = await update(
          'designer',
          created.body.id,
          omitted,
        ).expect(200);
        assert.equal(preserved.body.customer.id, assignments.customerId);
        assert.equal(preserved.body.showroom.id, assignments.showroomId);
        assert.equal(preserved.body.version, 1);
      },
    );
    await t.test(
      'server pagination returns different orders on consecutive pages',
      async () => {
        const first = await agents.designer
          .get('/api/v1/orders?page=1&pageSize=1')
          .expect(200);
        const second = await agents.designer
          .get('/api/v1/orders?page=2&pageSize=1')
          .expect(200);
        assert.equal(first.body.data.length, 1);
        assert.equal(second.body.data.length, 1);
        assert.equal(first.body.total, second.body.total);
        assert.equal(first.body.total, await prisma.order.count());
        assert.notEqual(first.body.data[0].id, second.body.data[0].id);
      },
    );
  } finally {
    await prisma.factorySettings.update({
      where: { id: 1 },
      data: originalSellerSettings,
    });
    await prisma.order.deleteMany({ where: { id: { in: ids } } });
    await prisma.mattressVariant.deleteMany({
      where: { modelId: catalogueModelId },
    });
    await prisma.mattressModel.deleteMany({ where: { id: catalogueModelId } });
    await prisma.mattressCover.deleteMany({ where: { id: catalogueCoverId } });
    await prisma.mattressSeries.deleteMany({
      where: { id: catalogueSeriesId },
    });
    await prisma.customer.deleteMany({ where: { id: { in: customerIds } } });
    await prisma.user.deleteMany({
      where: { email: { endsWith: `${suffix}@orders.test` } },
    });
    await deleteOrderAssignments(prisma, assignments);
    await app.close();
    rmSync(documentStorage, { recursive: true, force: true });
  }
});
