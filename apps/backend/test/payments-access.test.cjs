const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const request = require('supertest');
const { configureApi } = require('../dist/create-app');
const {
  PaymentsController,
} = require('../dist/modules/payments/payments.controller');
const {
  PaymentsService,
} = require('../dist/modules/payments/payments.service');
const {
  SessionGuard,
  RolesGuard,
} = require('../dist/modules/auth/session.guard');
const { PrismaService } = require('../dist/prisma/prisma.service');

test('payment history and receipts remain available; reversal route is removed for every role', async () => {
  const roles = ['admin', 'designer'];
  const calls = [];
  const contractId = '00000000-0000-4000-8000-000000000001';
  class TestModule {}
  Module({
    controllers: [PaymentsController],
    providers: [
      SessionGuard,
      RolesGuard,
      {
        provide: PrismaService,
        useValue: {
          user: {
            findUnique: async ({ where }) =>
              roles[Number(where.id) - 1]
                ? {
                    id: where.id,
                    firstName: 'Тестовый',
                    lastName: 'Сотрудник',
                    middleName: null,
                    email: 'employee@example.test',
                    role: roles[Number(where.id) - 1],
                    createdAt: new Date('2026-11-08T00:00:00Z'),
                  }
                : null,
          },
        },
      },
      {
        provide: PaymentsService,
        useValue: {
          list: async (id) => {
            assert.equal(id, contractId);
            return { data: [], paidAmount: '0.00' };
          },
          create: async (id, input, user) => {
            calls.push({ id, input, user });
            return { amount: input.amount };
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
    const path = `/api/v1/contracts/${contractId}/payments`;
    const input = { amount: '100.25', receivedAt: '2026-11-08T12:00:00Z' };
    await request(server).get(path).expect(401);
    await request(server).post(path).send(input).expect(401);
    for (const id of ['1', '2']) {
      await request(server).get(path).set('x-test-user', id).expect(200);
      await request(server)
        .post(path)
        .set('x-test-user', id)
        .send(input)
        .expect(201);
    }
    assert.deepEqual(
      calls.map(({ user }) => user.role),
      roles,
    );
    for (const id of ['', '1', '2']) {
      await request(server)
        .post(`/api/v1/payments/${contractId}/reverse`)
        .set('x-test-user', id)
        .send({ receivedAt: input.receivedAt })
        .expect(404);
    }
    assert.equal(calls.length, 2);
  } finally {
    await app.close();
  }
});
