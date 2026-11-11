const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const request = require('supertest');
const { configureApi } = require('../dist/create-app');
const {
  MattressesController,
} = require('../dist/modules/mattresses/mattresses.controller');
const {
  MattressesService,
} = require('../dist/modules/mattresses/mattresses.service');
const {
  SessionGuard,
  RolesGuard,
} = require('../dist/modules/auth/session.guard');
const { PrismaService } = require('../dist/prisma/prisma.service');
const {
  initialCatalogueRecords,
} = require('../dist/modules/mattresses/initial-catalogue');

test('mattress initial catalogue has complete, unique combinations and the confirmed price correction', () => {
  const data = initialCatalogueRecords();
  assert.equal(data.series.length, 3);
  assert.equal(data.models.length, 14);
  assert.equal(data.covers.length, 2);
  assert.equal(data.variants.length, 504);
  assert.equal(
    new Set(
      data.variants.map(
        (v) => `${v.modelId}|${v.coverId}|${v.widthMm}|${v.lengthMm}`,
      ),
    ).size,
    504,
  );
  const model = data.models.find((m) => m.name === '60-special direct');
  const prices = data.variants.filter(
    (v) =>
      v.modelId === model.id &&
      v.widthMm === 1400 &&
      v.coverId === data.covers[0].id,
  );
  assert.deepEqual(
    prices.map((v) => v.unitPrice),
    ['46000.00', '46000.00', '46000.00'],
  );
  for (const variant of data.variants) {
    assert.ok(data.models.some((m) => m.id === variant.modelId));
    assert.ok(data.covers.some((c) => c.id === variant.coverId));
    assert.match(variant.unitPrice, /^\d+\.\d{2}$/);
    assert.equal(
      new Set(
        data.variants
          .filter(
            (v) =>
              v.modelId === variant.modelId &&
              v.widthMm === variant.widthMm &&
              v.coverId === variant.coverId,
          )
          .map((v) => v.unitPrice),
      ).size,
      1,
    );
  }
});

test('mattress API enforces sessions, admin management, archive access and DTO bounds without a database', async () => {
  let writes = 0;
  const prisma = {
    user: {
      findUnique: async ({ where }) =>
        ['1', '2'].includes(String(where.id))
          ? {
              id: where.id,
              role: String(where.id) === '1' ? 'admin' : 'designer',
              firstName: 'Тест',
              lastName: 'Сотрудник',
              email: 'test@example.test',
              createdAt: new Date(),
            }
          : null,
    },
    mattressSeries: {
      findMany: async () => [],
      create: async () => {
        writes++;
      },
    },
    mattressCover: { findMany: async () => [] },
    mattressModel: { findMany: async () => [] },
    $transaction: async (callback) => callback(prisma),
  };
  class TestModule {}
  Module({
    controllers: [MattressesController],
    providers: [
      MattressesService,
      SessionGuard,
      RolesGuard,
      { provide: PrismaService, useValue: prisma },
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
    const root = '/api/v1/mattresses';
    await request(server).get(root).expect(401);
    await request(server).get(root).set('x-test-user', '999').expect(401);
    for (const role of ['1', '2'])
      await request(server).get(root).set('x-test-user', role).expect(200);
    await request(server)
      .get(root + '?includeArchived=true')
      .set('x-test-user', '2')
      .expect(403);
    await request(server)
      .get(root + '?includeArchived=true')
      .set('x-test-user', '1')
      .expect(200);
    await request(server)
      .get(root + '?includeArchived=invalid')
      .set('x-test-user', '1')
      .expect(400);
    const entry = { name: ' Новая серия ', sortOrder: 0, isActive: true };
    for (const path of ['series', 'covers', 'models']) {
      await request(server).post(`${root}/${path}`).send(entry).expect(401);
      await request(server)
        .post(`${root}/${path}`)
        .set('x-test-user', '2')
        .send(entry)
        .expect(403);
      await request(server)
        .patch(`${root}/${path}/60000000-0000-4000-8001-000000000001`)
        .set('x-test-user', '2')
        .send({ ...entry, version: 0 })
        .expect(403);
    }
    for (const fields of [
      { name: ' ' },
      { sortOrder: -1 },
      { sortOrder: 1.5 },
      { isActive: 'true' },
      { unknown: true },
    ])
      await request(server)
        .post(root + '/series')
        .set('x-test-user', '1')
        .send({ ...entry, ...fields })
        .expect(400);
    assert.equal(writes, 0);
    await request(server)
      .post(root + '/series')
      .set('x-test-user', '1')
      .send(entry)
      .expect(201);
    assert.equal(writes, 1);
    const variant = {
      coverId: '60000000-0000-4000-8002-000000000001',
      widthMm: 800,
      lengthMm: 2000,
      unitPrice: '100.00',
      isActive: true,
    };
    const model = {
      ...entry,
      seriesId: '60000000-0000-4000-8001-000000000001',
      description: 'Описание',
      variants: [variant],
    };
    for (const fields of [
      { unitPrice: '0' },
      { unitPrice: '-1' },
      { unitPrice: '1.001' },
      { unitPrice: '10000000000' },
      { widthMm: 0 },
      { lengthMm: 10001 },
      { coverId: 'invalid' },
    ])
      await request(server)
        .post(root + '/models')
        .set('x-test-user', '1')
        .send({ ...model, variants: [{ ...variant, ...fields }] })
        .expect(400);
    await request(server)
      .post(root + '/models')
      .set('x-test-user', '1')
      .send({ ...model, variants: [variant, variant] })
      .expect(400);
    const caseCover = 'abcdef00-abcd-4abc-8abc-abcdefabcdef';
    await request(server)
      .post(root + '/models')
      .set('x-test-user', '1')
      .send({
        ...model,
        variants: [
          { ...variant, coverId: caseCover },
          { ...variant, coverId: caseCover.toUpperCase(), unitPrice: '200.00' },
        ],
      })
      .expect(400);
    await request(server)
      .patch(root + '/models/not-a-uuid')
      .set('x-test-user', '1')
      .send({ ...model, version: 0 })
      .expect(400);
    assert.equal(writes, 1);
  } finally {
    await app.close();
  }
});

test('mattress HTTP parser accepts maximum matrices and rejects oversized JSON before writes', async () => {
  let writes = 0;
  const catalogue = { series: [], covers: [], models: [] };
  const service = {
    saveModel: async (input) => {
      writes++;
      assert.equal(input.variants.length, 2000);
      assert.equal([...input.name].length, 255);
      assert.equal([...input.description].length, 5000);
      return catalogue;
    },
  };
  const prisma = {
    user: {
      findUnique: async () => ({
        id: 1n,
        role: 'admin',
        firstName: 'Тест',
        lastName: 'Администратор',
        email: 'parser@example.test',
        createdAt: new Date(),
      }),
    },
  };
  class TestModule {}
  Module({
    controllers: [MattressesController],
    providers: [
      SessionGuard,
      RolesGuard,
      { provide: MattressesService, useValue: service },
      { provide: PrismaService, useValue: prisma },
    ],
  })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false });
  app.use((req, _res, next) => {
    req.session = { userId: '1' };
    next();
  });
  configureApi(app);
  try {
    await app.init();
    const server = app.getHttpServer();
    const input = {
      name: '😀'.repeat(255),
      description: '😀'.repeat(5000),
      sortOrder: 2147483647,
      isActive: true,
      seriesId: '60000000-0000-4000-8001-000000000001',
      variants: Array.from({ length: 2000 }, (_, index) => ({
        coverId: '60000000-0000-4000-8002-000000000001',
        widthMm: index + 1,
        lengthMm: 10000,
        unitPrice: '9999999999.99',
        isActive: false,
      })),
    };
    assert.ok(Buffer.byteLength(JSON.stringify(input)) > 102400);
    await request(server)
      .post('/api/v1/mattresses/models')
      .send(input)
      .expect(201);
    await request(server)
      .patch('/api/v1/mattresses/models/60000000-0000-4000-8003-000000000001')
      .send({ ...input, version: 0 })
      .expect(200);
    const { API_JSON_BODY_LIMIT_BYTES } = require('../dist/create-app');
    const rejected = await request(server)
      .post('/api/v1/mattresses/models')
      .type('json')
      .send(' '.repeat(API_JSON_BODY_LIMIT_BYTES) + '{}')
      .expect(413);
    assert.equal(
      rejected.body.message,
      'Размер JSON-запроса превышает 512 КиБ.',
    );
    assert.equal(writes, 2);
  } finally {
    await app.close();
  }
});
