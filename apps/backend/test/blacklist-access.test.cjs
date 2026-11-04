const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const request = require('supertest');
const { configureApi } = require('../dist/create-app');
const {
  BlacklistController,
} = require('../dist/modules/blacklist/blacklist.controller');
const {
  BlacklistService,
} = require('../dist/modules/blacklist/blacklist.service');
const {
  SessionGuard,
  RolesGuard,
} = require('../dist/modules/auth/session.guard');
const { PrismaService } = require('../dist/prisma/prisma.service');

// Real HTTP controller and authorization guards; no database is used.
test('all employees read blacklist; only admins mutate it', async () => {
  const roles = ['admin', 'designer'];
  const writes = [];
  const requestWrites = [];
  class TestModule {}
  Module({
    controllers: [BlacklistController],
    providers: [
      SessionGuard,
      RolesGuard,
      {
        provide: PrismaService,
        useValue: {
          user: {
            findUnique: async ({ where }) => {
              const role = roles[Number(where.id) - 1];
              return role
                ? {
                    id: where.id,
                    firstName: 'Тестовый',
                    lastName: 'Сотрудник',
                    middleName: null,
                    email: 'employee@example.test',
                    role,
                    createdAt: new Date('2026-10-10'),
                  }
                : null;
            },
          },
        },
      },
      {
        provide: BlacklistService,
        useValue: {
          list: async () => ({ data: [], total: 0, page: 1, pageSize: 25 }),
          orderOptions: async () => ({ data: ['НШ2801'] }),
          requestSummary: async (actor) => ({ pending: 0, actor }),
          listRequests: async (query, actor) => ({
            data: [],
            total: 0,
            query,
            actor,
          }),
          submitRequest: async (_input, userId) => {
            requestWrites.push(['submit', userId]);
            return { status: 'pending' };
          },
          reviewRequest: async (id, userId, reason) => {
            requestWrites.push(['review', id, userId, reason]);
            return {};
          },
          create: async () => {
            writes.push('create');
            return {};
          },
          update: async () => {
            writes.push('update');
            return {};
          },
          delete: async () => {
            writes.push('delete');
          },
        },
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
    const path = '/api/v1/blacklist';
    const id = '30000000-0000-4000-8000-000000000001';
    const input = {
      lastName: 'Иванов',
      firstName: 'Иван',
      phoneNumber: '+79990000000',
      reason: 'Проверка прав',
    };
    for (const user of [undefined, '999', '2', '1']) {
      const authenticated = user === '1' || user === '2';
      const readStatus = authenticated ? 200 : 401;
      const writeStatus = user === '1' ? 200 : authenticated ? 403 : 401;
      const headers = user ? { 'x-test-user': user } : {};
      await request(server).get(path).set(headers).expect(readStatus);
      const options = await request(server)
        .get(`${path}/order-options`)
        .set(headers)
        .expect(readStatus);
      if (authenticated) assert.deepEqual(options.body, { data: ['НШ2801'] });
      await request(server)
        .post(path)
        .set(headers)
        .send(input)
        .expect(user === '1' ? 201 : writeStatus);
      await request(server)
        .patch(`${path}/${id}`)
        .set(headers)
        .send(input)
        .expect(writeStatus);
      await request(server)
        .delete(`${path}/${id}`)
        .set(headers)
        .expect(user === '1' ? 204 : writeStatus);
      const queue = await request(server)
        .get(`${path}/requests?status=pending`)
        .set(headers)
        .expect(readStatus);
      if (authenticated) assert.equal(queue.body.actor.id, user);
      await request(server)
        .get(`${path}/requests/summary`)
        .set(headers)
        .expect(readStatus);
      await request(server)
        .post(`${path}/requests`)
        .set(headers)
        .send(input)
        .expect(user === '2' ? 201 : authenticated ? 403 : 401);
      await request(server)
        .post(`${path}/requests/${id}/approve`)
        .set(headers)
        .expect(writeStatus);
      await request(server)
        .post(`${path}/requests/${id}/reject`)
        .set(headers)
        .send({ reason: 'Недостаточно оснований' })
        .expect(writeStatus);
      if (user !== '1') assert.deepEqual(writes, []);
    }
    assert.deepEqual(writes, ['create', 'update', 'delete']);
    assert.deepEqual(requestWrites, [
      ['submit', '2'],
      ['review', id, '1', undefined],
      ['review', id, '1', 'Недостаточно оснований'],
    ]);
    await request(server)
      .post(`${path}/requests/${id}/reject`)
      .set('x-test-user', '1')
      .send({ reason: '  ' })
      .expect(400);
    await request(server)
      .post(`${path}/requests`)
      .set('x-test-user', '2')
      .send({ ...input, status: 'approved', createdById: '1' })
      .expect(400);
    await request(server)
      .get(`${path}/requests?createdById=1`)
      .set('x-test-user', '2')
      .expect(400);
  } finally {
    await app.close();
  }
});

test('blacklist request inputs validate status, pagination and rejection reasons', async () => {
  const { ValidationPipe } = require('@nestjs/common');
  const {
    ListBlacklistRequestsDto,
    RejectBlacklistRequestDto,
  } = require('../dist/modules/blacklist/blacklist-request.dto');
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });
  const parse = (value, metatype, type = 'body') =>
    pipe.transform(value, { type, metatype });
  const rejection = await parse(
    { reason: '  Недостаточно оснований  ' },
    RejectBlacklistRequestDto,
  );
  assert.equal(rejection.reason, 'Недостаточно оснований');
  for (const reason of [undefined, null, '', '   ', 42, 'я'.repeat(4001)]) {
    await assert.rejects(parse({ reason }, RejectBlacklistRequestDto), {
      status: 400,
    });
  }
  await assert.rejects(
    parse({ reason: 'Причина', reviewedById: '1' }, RejectBlacklistRequestDto),
    { status: 400 },
  );
  for (const status of ['pending', 'approved', 'rejected']) {
    const query = await parse(
      { status, page: '2', pageSize: '10' },
      ListBlacklistRequestsDto,
      'query',
    );
    assert.equal(query.status, status);
    assert.equal(query.page, 2);
    assert.equal(query.pageSize, 10);
  }
  for (const query of [
    { status: 'active' },
    { page: '0' },
    { pageSize: '101' },
    { createdById: '1' },
  ]) {
    await assert.rejects(parse(query, ListBlacklistRequestsDto, 'query'), {
      status: 400,
    });
  }
});
