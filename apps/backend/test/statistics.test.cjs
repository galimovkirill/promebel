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
const { PrismaService } = require('../dist/prisma/prisma.service');
const { Prisma } = require('../dist/generated/prisma/client');

test('only designers read their own sales statistics with validated periods', async () => {
  const roles = [
    'admin',
    'designer',
    'technologist',
    'senior_technologist',
    'claims_manager',
  ];
  const queries = [];
  const prisma = {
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
              createdAt: new Date('2026-10-01T00:00:00.000Z'),
            }
          : null,
    },
    $queryRaw: async (query) => {
      queries.push(query);
      return [
        {
          date: '2026-10-01',
          orderCount: 1,
          salesAmount: new Prisma.Decimal('120000.00'),
          productAmount: new Prisma.Decimal('110000.00'),
          serviceAmount: new Prisma.Decimal('10000.00'),
        },
        {
          date: '2026-10-03',
          orderCount: 2,
          salesAmount: new Prisma.Decimal('240001.75'),
          productAmount: new Prisma.Decimal('225001.50'),
          serviceAmount: new Prisma.Decimal('15000.25'),
        },
      ];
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
    const path = '/api/v1/statistics/me?dateFrom=2026-10-01&dateTo=2026-10-03';
    await request(server).get(path).expect(401);
    for (const id of ['1', '3', '4', '5'])
      await request(server).get(path).set('x-test-user', id).expect(403);
    assert.equal(queries.length, 0);

    const result = await request(server)
      .get(path)
      .set('x-test-user', '2')
      .expect(200);
    assert.deepEqual(result.body, {
      period: { dateFrom: '2026-10-01', dateTo: '2026-10-03' },
      summary: {
        orderCount: 3,
        salesAmount: '360001.75',
        averageOrderAmount: '120000.58',
        productAmount: '335001.50',
        serviceAmount: '25000.25',
      },
      daily: [
        { date: '2026-10-01', orderCount: 1, salesAmount: '120000.00' },
        { date: '2026-10-02', orderCount: 0, salesAmount: '0.00' },
        { date: '2026-10-03', orderCount: 2, salesAmount: '240001.75' },
      ],
    });
    assert.equal(queries.length, 1);
    assert.deepEqual(queries[0].values, [2n, '2026-10-01', '2026-10-03']);

    for (const invalid of [
      'dateFrom=2026-10-03&dateTo=2026-10-01',
      'dateFrom=2026-10-01',
      'dateFrom=2025-01-01&dateTo=2026-10-01',
    ])
      await request(server)
        .get(`/api/v1/statistics/me?${invalid}`)
        .set('x-test-user', '2')
        .expect(400);
    assert.equal(queries.length, 1);
  } finally {
    await app.close();
  }
});
