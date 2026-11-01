const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const request = require('supertest');
const { configureApi } = require('../dist/create-app');
const {
  StatisticsController,
} = require('../dist/modules/statistics/statistics.controller');
const {
  StatisticsService,
} = require('../dist/modules/statistics/statistics.service');
const {
  SessionGuard,
  RolesGuard,
} = require('../dist/modules/auth/session.guard');
const { Prisma } = require('../dist/generated/prisma/client');
const { PrismaService } = require('../dist/prisma/prisma.service');

test('statistics is restricted by role, scopes designers and reconciles totals', async () => {
  const roles = [
    'admin',
    'designer',
    'technologist',
    'senior_technologist',
    'claims_manager',
  ];
  const users = roles.map((role, index) => ({
    id: BigInt(index + 1),
    firstName: String(index + 1),
    lastName: 'Сотрудник',
    middleName: null,
    email: `employee${index + 1}@example.test`,
    role,
    createdAt: new Date('2026-10-01T00:00:00Z'),
  }));
  const order = {
    id: '10000000-0000-4000-8000-000000000001',
    orderDate: new Date('2026-10-09T00:00:00Z'),
    showroom: {
      id: '20000000-0000-4000-8000-000000000001',
      code: 'MSK-01',
      name: 'Салон',
    },
    createdBy: {
      id: 2n,
      firstName: '2',
      lastName: 'Сотрудник',
      middleName: null,
    },
    customer: {
      type: 'individual',
      firstName: 'Анна',
      lastName: 'Иванова',
      middleName: null,
      legalName: null,
    },
    contracts: [
      {
        kind: 'furniture',
        number: 'НШ2801',
        totalAmount: new Prisma.Decimal('100000.10'),
        paymentScheme: 'installment',
        payments: [
          { amount: new Prisma.Decimal('60000.05'), direction: 'receipt' },
          { amount: new Prisma.Decimal('10000.01'), direction: 'refund' },
        ],
      },
      {
        kind: 'services',
        number: 'НШ2801/У',
        totalAmount: new Prisma.Decimal('5000.20'),
        paymentScheme: 'regular',
        payments: [],
      },
    ],
  };
  const currentPaymentRows = [
    {
      id: 'payment-1',
      amount: new Prisma.Decimal('60000.05'),
      direction: 'receipt',
      receivedAt: new Date('2026-10-10T09:00:00Z'),
      method: 'QR-код',
      purpose: 'Предоплата',
      recordedBy: {
        id: 1n,
        firstName: '1',
        lastName: 'Сотрудник',
        middleName: null,
      },
    },
    {
      id: 'payment-2',
      amount: new Prisma.Decimal('10000.01'),
      direction: 'refund',
      receivedAt: new Date('2026-10-11T09:00:00Z'),
      method: null,
      purpose: 'Payment reversal',
      recordedBy: {
        id: 2n,
        firstName: '2',
        lastName: 'Сотрудник',
        middleName: null,
      },
      reverses: {
        method: 'QR-код',
        purpose: 'Предоплата',
        recordedBy: {
          id: 1n,
          firstName: '1',
          lastName: 'Сотрудник',
          middleName: null,
        },
      },
    },
  ];
  const orderWheres = [];
  const paymentWheres = [];
  const creatorWheres = [];
  const prisma = {
    user: {
      findUnique: async ({ where }) =>
        users.find((user) => user.id === where.id) ?? null,
      findMany: async ({ where } = {}) => {
        creatorWheres.push(where);
        return users
          .filter((user) => !where?.id || user.id === where.id)
          .map(({ id, firstName, lastName, middleName }) => ({
            id,
            firstName,
            lastName,
            middleName,
          }));
      },
    },
    showroom: {
      findMany: async () => [
        {
          id: order.showroom.id,
          code: order.showroom.code,
          name: order.showroom.name,
        },
      ],
    },
    order: {
      findMany: async ({ where }) => {
        orderWheres.push(where);
        if (where.createdById && where.createdById !== order.createdBy.id)
          return [];
        return !where.orderDate ||
          where.orderDate.gte >= new Date('2026-10-01T00:00:00Z')
          ? [order]
          : [];
      },
    },
    contractPayment: {
      findMany: async ({ where }) => {
        paymentWheres.push(where);
        if (
          where.contract.order.createdById &&
          where.contract.order.createdById !== order.createdBy.id
        )
          return [];
        return !where.receivedAt ||
          where.receivedAt.gte >= new Date('2026-09-30T00:00:00Z')
          ? currentPaymentRows
          : [];
      },
    },
  };
  class TestModule {}
  Module({
    controllers: [StatisticsController],
    providers: [
      StatisticsService,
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
    await request(server)
      .get('/api/v1/statistics?dateFrom=2026-10-01&dateTo=2026-10-21')
      .expect(401);
    for (let index = 0; index < 2; index++) {
      const result = await request(server)
        .get('/api/v1/statistics?dateFrom=2026-10-01&dateTo=2026-10-21')
        .set('x-test-user', String(index + 1))
        .expect(200);
      assert.equal(result.body.orders.totalAmount, '105000.30');
      assert.equal(result.body.orders.paidAmount, '50000.04');
      assert.equal(result.body.orders.balance, '55000.26');
      assert.equal(result.body.orders.installmentShare, '100.00');
      assert.equal(result.body.cashFlow.receipts, '60000.05');
      assert.equal(result.body.cashFlow.refunds, '10000.01');
      assert.equal(result.body.cashFlow.netReceipts, '50000.04');
      assert.equal(result.body.cashFlow.byMethod[0].amount, '50000.04');
      assert.equal(result.body.cashFlow.byPurpose[0].label, 'Предоплата');
      assert.equal(result.body.cashFlow.byRecipient[0].label, 'Сотрудник 1');
      assert.equal(result.body.largestBalances[0].number, 'НШ2801');
      assert.equal(result.body.largestBalances[0].customer, 'Иванова Анна');
      assert.equal(result.body.trend.length, 21);
    }
    assert.ok(orderWheres.slice(-2).every((where) => where.createdById === 2n));
    assert.ok(
      paymentWheres
        .slice(-2)
        .every((where) => where.contract.order.createdById === 2n),
    );
    assert.deepEqual(creatorWheres.at(-1), { id: 2n });
    for (let index = 2; index < roles.length; index++) {
      await request(server)
        .get('/api/v1/statistics')
        .set('x-test-user', String(index + 1))
        .expect(403);
    }
    const allTime = await request(server)
      .get('/api/v1/statistics')
      .set('x-test-user', '1')
      .expect(200);
    assert.equal(allTime.body.orders.totalAmount, '105000.30');
    assert.equal(allTime.body.period.dateFrom, null);
    assert.equal(allTime.body.period.dateTo, null);
    assert.equal(allTime.body.comparison.orderCountPercent, null);
    await request(server)
      .get('/api/v1/statistics?dateFrom=2026-10-01')
      .set('x-test-user', '1')
      .expect(400);
    await request(server)
      .get('/api/v1/statistics?dateFrom=2026-10-22&dateTo=2026-10-21')
      .set('x-test-user', '1')
      .expect(400);
    const longPeriod = await request(server)
      .get('/api/v1/statistics?dateFrom=2025-01-01&dateTo=2026-10-21')
      .set('x-test-user', '1')
      .expect(200);
    assert.equal(longPeriod.body.period.bucket, 'month');
    assert.equal(longPeriod.body.trend.length, 22);
    await request(server)
      .get('/api/v1/statistics?dateFrom=2026-10-01&dateTo=2026-10-21&unknown=1')
      .set('x-test-user', '1')
      .expect(400);
  } finally {
    await app.close();
  }
});
