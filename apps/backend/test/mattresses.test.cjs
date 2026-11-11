const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { hash } = require('bcryptjs');
const request = require('supertest');
require('../../../scripts/lib/database-approval.mjs').requireDatabaseApproval(
  'Mattress catalogue verification writes fixtures in a dedicated test database.',
);
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl || !new URL(testUrl).pathname.endsWith('_test'))
  throw new Error('Use a dedicated TEST_DATABASE_URL ending in _test.');
process.env.DATABASE_URL = testUrl;
process.env.SESSION_SECRET = randomBytes(32).toString('hex');
process.env.APP_ORIGIN = 'http://localhost:5173';
process.env.NODE_ENV = 'test';
const { createApp } = require('../dist/create-app');
const { PrismaService } = require('../dist/prisma/prisma.service');
const {
  initialCatalogueRecords,
} = require('../dist/modules/mattresses/initial-catalogue');

test('mattress catalogue persists exact prices, protects management, rolls back and rejects concurrent matrix updates', async () => {
  const app = await createApp({ silent: true });
  await app.init();
  const prisma = app.get(PrismaService);
  const server = app.getHttpServer();
  const root = '/api/v1/mattresses';
  const suffix = randomBytes(6).toString('hex');
  const users = [];
  let seriesId;
  let modelId;
  let coverId;
  try {
    const initial = initialCatalogueRecords();
    for (const v of initial.variants) {
      const stored = await prisma.mattressVariant.findUnique({
        where: { id: v.id },
      });
      assert.ok(stored);
      assert.equal(stored.unitPrice.toFixed(2), v.unitPrice);
      assert.equal(stored.widthMm, v.widthMm);
      assert.equal(stored.lengthMm, v.lengthMm);
      assert.equal(stored.coverId, v.coverId);
      assert.equal(stored.modelId, v.modelId);
    }
    const agents = {};
    for (const role of ['admin', 'designer']) {
      const password = 'Mattress-test-password-42';
      const user = await prisma.user.create({
        data: {
          firstName: 'Тест',
          lastName: 'Каталог',
          email: `${role}-${suffix}@mattress.test`,
          role,
          passwordHash: await hash(password, 4),
        },
      });
      users.push(user.id);
      const agent = request.agent(server);
      const csrf = (await agent.get('/api/v1/auth/csrf')).body.csrfToken;
      const login = await agent
        .post('/api/v1/auth/login')
        .set('X-CSRF-Token', csrf)
        .send({ email: user.email, password })
        .expect(200);
      agent.token = login.body.csrfToken;
      agents[role] = agent;
    }
    const admin = agents.admin,
      designer = agents.designer;
    const send = (method, path, body) =>
      admin[method](root + path)
        .set('X-CSRF-Token', admin.token)
        .send(body);
    await request(server).get(root).expect(401);
    await designer.get(root + '?includeArchived=true').expect(403);
    await designer
      .post(root + '/series')
      .set('X-CSRF-Token', designer.token)
      .send({ name: 'Нет', sortOrder: 0, isActive: true })
      .expect(403);
    await admin
      .post(root + '/series')
      .send({ name: 'Нет', sortOrder: 0, isActive: true })
      .expect(403);
    const entry = { name: `Тест ${suffix}`, sortOrder: 0, isActive: true };
    const created = await send('post', '/series', entry).expect(201);
    seriesId = created.body.series.find((s) => s.name === entry.name).id;
    const cover = await send('post', '/covers', entry).expect(201);
    coverId = cover.body.covers.find((c) => c.name === entry.name).id;
    await send('post', '/series', {
      ...entry,
      name: ` тест ${suffix} `,
    }).expect(409);
    let model = {
      ...entry,
      seriesId,
      description: 'Описание модели',
      variants: [
        {
          coverId,
          widthMm: 800,
          lengthMm: 2000,
          unitPrice: '46000.00',
          isActive: true,
        },
      ],
    };
    const createdModel = await send('post', '/models', model).expect(201);
    modelId = createdModel.body.models.find((m) => m.seriesId === seriesId).id;
    const storedVariant = await prisma.mattressVariant.findFirst({
      where: { modelId },
    });
    // The first upsert is valid, the second has an invalid FK: the entire save must roll back.
    await send('patch', `/models/${modelId}`, {
      ...model,
      name: 'Не должно сохраниться',
      version: 0,
      variants: [
        { ...model.variants[0], unitPrice: '100.00' },
        { ...model.variants[0], widthMm: 900, coverId: randomUUID() },
      ],
    }).expect(400);
    assert.equal(
      (await prisma.mattressModel.findUnique({ where: { id: modelId } }))
        .version,
      0,
    );
    assert.equal(
      (
        await prisma.mattressVariant.findUnique({
          where: { id: storedVariant.id },
        })
      ).unitPrice.toFixed(2),
      '46000.00',
    );
    const simultaneous = await Promise.all([
      send('patch', `/models/${modelId}`, {
        ...model,
        version: 0,
        description: 'Изменение 1',
      }),
      send('patch', `/models/${modelId}`, {
        ...model,
        version: 0,
        description: 'Изменение 2',
      }),
    ]);
    assert.deepEqual(simultaneous.map((r) => r.status).sort(), [200, 409]);
    assert.equal(
      (await prisma.mattressModel.findUnique({ where: { id: modelId } }))
        .version,
      1,
    );
    await send('patch', `/models/${modelId}`, {
      ...model,
      version: 1,
      variants: [],
    }).expect(200);
    assert.equal(
      (
        await prisma.mattressVariant.findUnique({
          where: { id: storedVariant.id },
        })
      ).isActive,
      false,
    );
    await send('patch', `/models/${modelId}`, { ...model, version: 2 }).expect(
      200,
    );
    assert.equal(
      (await prisma.mattressVariant.findFirst({ where: { modelId } })).id,
      storedVariant.id,
    );
    await send('patch', `/series/${seriesId}`, {
      ...entry,
      isActive: false,
      version: 0,
    }).expect(200);
    assert.ok(
      !(await designer.get(root)).body.models.some((m) => m.id === modelId),
    );
    await send('patch', `/series/${seriesId}`, { ...entry, version: 1 }).expect(
      200,
    );
    assert.ok(
      (await designer.get(root)).body.models.some((m) => m.id === modelId),
    );
    await send('patch', `/covers/${coverId}`, {
      ...entry,
      isActive: false,
      version: 0,
    }).expect(200);
    assert.equal(
      (await designer.get(root)).body.models.find((m) => m.id === modelId)
        .variants.length,
      0,
    );
    assert.equal(
      (await admin.get(root + '?includeArchived=true')).body.models.find(
        (m) => m.id === modelId,
      ).variants.length,
      1,
    );
    // Direct SQL/Prisma bypasses API validation: PostgreSQL must still enforce integrity.
    for (const fields of [
      { unitPrice: '0' },
      { unitPrice: '-1' },
      { unitPrice: 'NaN' },
      { widthMm: 0 },
      { lengthMm: 10001 },
    ])
      await assert.rejects(
        prisma.mattressVariant.create({
          data: {
            id: randomUUID(),
            modelId,
            coverId,
            widthMm: 999,
            lengthMm: 2000,
            unitPrice: '1.00',
            ...fields,
          },
        }),
      );
    await assert.rejects(
      prisma.mattressVariant.create({
        data: {
          id: randomUUID(),
          modelId,
          coverId,
          widthMm: 800,
          lengthMm: 2000,
          unitPrice: '1.00',
        },
      }),
    );
    await assert.rejects(
      prisma.mattressModel.create({
        data: {
          id: randomUUID(),
          seriesId,
          name: ' ',
          description: 'Описание',
        },
      }),
    );
    await assert.rejects(
      prisma.mattressSeries.delete({ where: { id: seriesId } }),
    );
  } finally {
    if (modelId) {
      await prisma.mattressVariant.deleteMany({ where: { modelId } });
      await prisma.mattressModel.delete({ where: { id: modelId } });
    }
    if (coverId) await prisma.mattressCover.delete({ where: { id: coverId } });
    if (seriesId)
      await prisma.mattressSeries.delete({ where: { id: seriesId } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await app.close();
  }
});

test('mattress UUID casing rejects duplicate matrices atomically and accepts unique uppercase references', async () => {
  const {
    MattressesService,
  } = require('../dist/modules/mattresses/mattresses.service');
  const prisma = new PrismaService();
  const service = new MattressesService(prisma);
  const seriesId = randomUUID();
  const coverId = 'abcdefab' + randomUUID().slice(8);
  let modelId;
  const suffix = randomBytes(6).toString('hex');
  try {
    await prisma.mattressSeries.create({
      data: { id: seriesId, name: `Case series ${suffix}` },
    });
    await prisma.mattressCover.create({
      data: { id: coverId, name: `Case cover ${suffix}` },
    });
    const variant = {
      coverId: coverId.toUpperCase(),
      widthMm: 800,
      lengthMm: 2000,
      unitPrice: '46000.00',
      isActive: true,
    };
    const input = {
      name: `Case model ${suffix}`,
      description: 'Описание',
      seriesId,
      sortOrder: 0,
      isActive: true,
      variants: [variant],
    };
    const catalogue = await service.saveModel(input);
    modelId = catalogue.models.find((m) => m.seriesId === seriesId).id;
    const snapshot = () =>
      prisma.mattressModel.findUnique({
        where: { id: modelId },
        include: { variants: { orderBy: { id: 'asc' } } },
      });
    const before = await snapshot();
    assert.equal(before.variants[0].coverId, coverId);
    await assert.rejects(
      async () =>
        service.saveModel(
          {
            ...input,
            name: 'Не должно сохраниться',
            version: 0,
            variants: [variant, { ...variant, coverId, unitPrice: '100.00' }],
          },
          modelId,
        ),
      (error) => error.getStatus() === 400,
    );
    assert.deepEqual(await snapshot(), before);
    await service.saveModel(
      {
        ...input,
        version: 0,
        variants: [{ ...variant, unitPrice: '47000.00' }],
      },
      modelId,
    );
    const after = await snapshot();
    assert.equal(after.variants.length, 1);
    assert.equal(after.variants[0].id, before.variants[0].id);
    assert.equal(after.variants[0].unitPrice.toFixed(2), '47000.00');
    assert.equal(after.variants[0].version, 1);
  } finally {
    if (modelId) {
      await prisma.mattressVariant.deleteMany({ where: { modelId } });
      await prisma.mattressModel.delete({ where: { id: modelId } });
    }
    await prisma.mattressCover.deleteMany({ where: { id: coverId } });
    await prisma.mattressSeries.deleteMany({ where: { id: seriesId } });
    await prisma.$disconnect();
  }
});
