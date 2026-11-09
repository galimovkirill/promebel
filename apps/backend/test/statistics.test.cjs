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
  const roles = ['admin', 'designer'];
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
    for (const id of ['1'])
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

const {
  companyStatisticsScope,
} = require('../dist/modules/statistics/company-statistics.scope');

test('company analytics resolves Moscow periods, equal-length comparisons and leap days', () => {
  assert.deepEqual(
    companyStatisticsScope({}, new Date('2026-10-31T22:30:00Z')).period,
    { dateFrom: '2026-11-01', dateTo: '2026-11-01' },
  );
  assert.deepEqual(
    companyStatisticsScope({ dateFrom: '2026-10-01', dateTo: '2026-10-31' })
      .comparisonPeriod,
    { dateFrom: '2026-08-31', dateTo: '2026-09-30' },
  );
  assert.deepEqual(
    companyStatisticsScope({
      dateFrom: '2024-02-29',
      dateTo: '2024-03-02',
      comparison: 'year',
    }).comparisonPeriod,
    { dateFrom: '2023-02-28', dateTo: '2023-03-02' },
  );
  assert.equal(
    companyStatisticsScope({ comparison: 'none' }).comparisonPeriod,
    null,
  );
  assert.throws(() => companyStatisticsScope({ dateFrom: '2026-01-01' }));
  assert.throws(() =>
    companyStatisticsScope({ dateFrom: '2026-01-03', dateTo: '2026-01-01' }),
  );
  assert.throws(() =>
    companyStatisticsScope({ dateFrom: '2025-01-01', dateTo: '2026-01-02' }),
  );
});

test('company analytics validates scopes and restricts aggregate reads to administrators', async () => {
  const queries = [];
  const showroomId = '10000000-0000-4000-8000-000000000001';
  const coverage = {
    firstOrderDate: null,
    lastOrderDate: null,
    orderCount: 0,
    withoutShowroom: 0,
    withoutCustomer: 0,
    installmentPlanCount: 0,
    withoutSchedule: 0,
    serviceMismatchCount: 0,
    mattressMissingDetailsCount: 0,
    zeroValueContractCount: 0,
    paymentCount: 0,
    withoutPaymentMethod: 0,
  };
  const options = {
    showrooms: [
      {
        id: showroomId,
        name: 'Исторический салон',
        code: 'SPB-01',
        isActive: false,
      },
    ],
    creators: [
      { id: '1', name: 'Администратор', role: 'admin' },
      { id: '2', name: 'Дизайнер', role: 'designer' },
    ],
  };
  const prisma = {
    user: {
      findUnique: async ({ where }) =>
        ['1', '2'].includes(where.id.toString())
          ? {
              id: where.id,
              firstName: 'Тест',
              lastName: 'Сотрудник',
              middleName: null,
              email: 'private@example.test',
              passwordHash: 'private',
              role: where.id === 1n ? 'admin' : 'designer',
              createdAt: new Date(),
            }
          : null,
    },
    $queryRaw: async (query) => {
      queries.push(query);
      if (query.sql.includes('SELECT LEAST'))
        return [{ dateFrom: '2020-01-01' }];
      return [
        {
          coverage,
          options,
          summary: { orderCount: 0, salesAmount: '0', receiptsAmount: '0' },
          comparisonSummary: null,
          daily: [],
          comparisonDaily: [],
          mix: {
            furniture: '0',
            cabinetFurniture: '0',
            bed: '0',
            mattress: '0',
            services: '0',
          },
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
    const base = '/api/v1/statistics/company/overview';
    await request(server).get(base).expect(401);
    await request(server).get(base).set('x-test-user', '999').expect(401);
    await request(server).get(base).set('x-test-user', '2').expect(403);
    assert.equal(queries.length, 0);
    const scope = `dateFrom=2026-10-01&dateTo=2026-10-31&comparison=previous&showroomIds=${showroomId}&showroomIds=unassigned&creatorIds=1&creatorIds=2`;
    const result = await request(server)
      .get(`${base}?${scope}`)
      .set('x-test-user', '1')
      .expect(200);
    assert.equal('coverage' in result.body, false);
    assert.deepEqual(result.body.options, options);
    assert.deepEqual(result.body.scope, {
      period: { dateFrom: '2026-10-01', dateTo: '2026-10-31' },
      comparisonPeriod: { dateFrom: '2026-08-31', dateTo: '2026-09-30' },
      comparison: 'previous',
      showroomIds: [showroomId, 'unassigned'],
      creatorIds: ['1', '2'],
    });
    assert.equal('methodologyVersion' in result.body, false);
    assert.equal('generatedAt' in result.body, false);
    await request(server)
      .get('/api/v1/statistics/company/foundation')
      .set('x-test-user', '1')
      .expect(404);
    assert.ok(!JSON.stringify(result.body).includes('private'));
    assert.ok(queries[0].values.includes(showroomId));
    assert.ok(queries[0].values.includes(1n));
    const validQueryCount = queries.length;
    for (const invalid of [
      'dateFrom=2026-02-30&dateTo=2026-03-01',
      'dateFrom=2026-10-01',
      'dateFrom=2026-10-01&dateTo=2026-09-01',
      'dateFrom=2025-01-01&dateTo=2026-01-02',
      'allTime=invalid',
      'allTime=true&comparison=year',
      'allTime=true&dateFrom=2020-01-01&dateTo=2026-01-01',
      'comparison=other',
      'creatorIds=0',
      'creatorIds=-1',
      'creatorIds=9223372036854775808',
      'creatorIds=1&creatorIds=1',
      'showroomIds=invalid',
      'showroomIds[bad]=1',
      'dateFrom=0001-01-01&dateTo=0001-01-02&comparison=year',
      Array.from({ length: 51 }, (_, i) => `creatorIds=${i + 1}`).join('&'),
    ])
      await request(server)
        .get(`${base}?${invalid}`)
        .set('x-test-user', '1')
        .expect(400);
    assert.equal(queries.length, validQueryCount);
    await request(server)
      .get(`${base}?creatorIds=3`)
      .set('x-test-user', '1')
      .expect(400);
    const noComparison = await request(server)
      .get(`${base}?comparison=none`)
      .set('x-test-user', '1')
      .expect(200);
    assert.equal(noComparison.body.scope.comparisonPeriod, null);
    const allTime = await request(server)
      .get(`${base}?allTime=true`)
      .set('x-test-user', '1')
      .expect(200);
    assert.equal(allTime.body.scope.allTime, true);
    assert.equal(allTime.body.scope.period.dateFrom, '2020-01-01');
    assert.equal(allTime.body.scope.comparison, 'none');
    assert.equal(allTime.body.scope.comparisonPeriod, null);
    assert.ok(allTime.body.daily.length > 366);
    assert.ok(queries.at(-1).values.includes('2020-01-01'));
    assert.match(queries.at(-2).sql, /min\(order_date\)/);
    assert.match(queries.at(-2).sql, /Europe\/Moscow/);
  } finally {
    await app.close();
  }
});

test('company overview keeps exact aggregate money, independent cash dates and protected paginated details', async () => {
  const coverage = {
    firstOrderDate: '2020-01-01',
    lastOrderDate: '2026-10-03',
    orderCount: 3,
    withoutShowroom: 1,
    withoutCustomer: 0,
    installmentPlanCount: 2,
    withoutSchedule: 1,
    serviceMismatchCount: 0,
    mattressMissingDetailsCount: 0,
    zeroValueContractCount: 0,
    paymentCount: 2,
    withoutPaymentMethod: 0,
  };
  const options = {
    showrooms: [],
    creators: [{ id: '1', name: 'Тест', role: 'admin' }],
  };
  const raw = {
    coverage,
    options,
    summary: {
      orderCount: 3,
      salesAmount: '9007199254740993.25',
      receiptsAmount: '100.10',
    },
    comparisonSummary: {
      orderCount: 0,
      salesAmount: '0',
      receiptsAmount: '0',
    },
    daily: [
      { date: '2026-10-01', orderCount: 3, salesAmount: '9007199254740993.25' },
    ],
    comparisonDaily: [],
    showrooms: [
      {
        id: null,
        name: 'Без салона',
        isActive: false,
        orderCount: 3,
        salesAmount: '9007199254740993.25',
      },
    ],
    mix: {
      furniture: '9007199254740983.15',
      cabinetFurniture: '9007199254740982.14',
      bed: '1.01',
      mattress: '0',
      services: '10.10',
    },
  };
  const queries = [];
  let selectionValid = true;
  const prisma = {
    user: {
      findUnique: async ({ where }) =>
        ['1', '2'].includes(where.id.toString())
          ? {
              id: where.id,
              firstName: 'Тест',
              lastName: 'Сотрудник',
              middleName: null,
              email: 'private@example.test',
              role: where.id === 1n ? 'admin' : 'designer',
              createdAt: new Date(),
            }
          : null,
    },
    $queryRaw: async (query) => {
      queries.push(query);
      if (query.sql.includes('FROM foundation'))
        return [
          {
            ...raw,
            comparisonSummary: query.sql.includes(
              'NULL::jsonb AS "comparisonSummary"',
            )
              ? null
              : raw.comparisonSummary,
          },
        ];
      if (query.sql.includes('selectionValid'))
        return [
          {
            selectionValid,
            total: 51,
            totalAmount: '300.22',
            data: [
              {
                id: 'payment-2',
                orderId: 'old-order',
                number: 'СТАРЫЙ/У',
                date: '2026-10-02',
                amount: '200.12',
                showroomName: null,
                creatorName: 'Тест',
              },
            ],
          },
        ];
      throw new Error('Unexpected aggregate query');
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
    const base = '/api/v1/statistics/company';
    for (const path of ['overview', 'details']) {
      await request(server).get(`${base}/${path}`).expect(401);
      await request(server)
        .get(`${base}/${path}`)
        .set('x-test-user', '2')
        .expect(403);
    }
    assert.equal(queries.length, 0);
    const result = await request(server)
      .get(
        `${base}/overview?dateFrom=2026-10-01&dateTo=2026-10-03&showroomIds=unassigned`,
      )
      .set('x-test-user', '1')
      .expect(200);
    assert.equal(result.body.summary.salesAmount, '9007199254740993.25');
    assert.equal(result.body.summary.averageOrderAmount, '3002399751580331.08');
    assert.equal(result.body.comparisonSummary.averageOrderAmount, null);
    assert.deepEqual(result.body.daily.slice(1), [
      { date: '2026-10-02', orderCount: 0, salesAmount: '0.00' },
      { date: '2026-10-03', orderCount: 0, salesAmount: '0.00' },
    ]);
    assert.equal('exposure' in result.body, false);
    assert.equal('overdueOrderCount' in result.body, false);
    assert.ok(!queries[0].sql.includes('schedule_balances'));
    assert.ok(!queries[0].sql.includes('contract_balances'));
    assert.ok(!queries[0].sql.includes('upcomingAmount'));
    assert.equal(result.body.mix.cabinetFurniture, '9007199254740982.14');
    assert.equal(result.body.mix.bed, '1.01');
    assert.equal('showrooms' in result.body, false);
    assert.ok(!JSON.stringify(result.body).includes('private'));
    assert.ok(queries[0].values.includes('2026-10-01'));
    const details = await request(server)
      .get(
        `${base}/details?dateFrom=2026-10-01&dateTo=2026-10-03&view=payments&page=2&pageSize=25`,
      )
      .set('x-test-user', '1')
      .expect(200);
    assert.equal(details.body.basis, 'paymentDate');
    assert.equal(details.body.totalAmount, '300.22');
    assert.equal(details.body.data[0].amount, '200.12');
    assert.equal(details.body.page, 2);
    assert.equal(details.body.total, 51);
    assert.equal('selectionValid' in details.body, false);
    for (const view of ['withoutSchedule']) {
      const response = await request(server)
        .get(`${base}/details?view=${view}`)
        .set('x-test-user', '1')
        .expect(200);
      assert.equal(response.body.basis, 'current');
    }
    const beforeInvalid = queries.length;
    for (const params of [
      'view=overdue',
      'view=balance',
      'view=upcoming',
      'view=unknown',
      'view=payments&kind=furniture',
      'view=orders&kind=services&serviceKind=lifting',
      'kind=furniture&productType=unknown',
      'kind=mattress&productType=bed',
      'productType=bed',
      'view=balance&kind=furniture&productType=bed',
      'page=0',
      'pageSize=101',
      'pageSize=1.5',
      'dateFrom=2026-02-30&dateTo=2026-03-02',
      'creatorIds=1;DROP TABLE users',
    ]) {
      await request(server)
        .get(`${base}/details?${params}`)
        .set('x-test-user', '1')
        .expect(400);
    }
    assert.equal(queries.length, beforeInvalid);
    selectionValid = false;
    await request(server)
      .get(`${base}/details?creatorIds=999`)
      .set('x-test-user', '1')
      .expect(400);
    const noComparison = await request(server)
      .get(`${base}/overview?comparison=none`)
      .set('x-test-user', '1')
      .expect(200);
    assert.equal(noComparison.body.comparisonSummary, null);
    assert.deepEqual(noComparison.body.comparisonDaily, []);
  } finally {
    await app.close();
  }
});

test('company showroom and creator analytics preserve exact money, zero activity and admin-only scopes', async () => {
  const calls = [];
  const metric = { orderCount: 3, salesAmount: '9007199254740993.25' };
  const empty = { orderCount: 0, salesAmount: '0' };
  const foundation = {
    options: {
      showrooms: [
        {
          id: '10000000-0000-4000-8000-000000000001',
          name: 'Архивный салон',
          code: 'А',
          isActive: false,
        },
      ],
      creators: [
        { id: '1', name: 'Администратор Тест', role: 'admin' },
        { id: '2', name: 'Дизайнер Тест', role: 'designer' },
      ],
    },
    coverage: {},
  };
  const prisma = {
    user: {
      findUnique: async ({ where }) =>
        ['1', '2'].includes(String(where.id))
          ? {
              id: where.id,
              firstName: 'Тест',
              lastName: 'Сотрудник',
              middleName: null,
              email: 'private@example.test',
              role: where.id === 1n ? 'admin' : 'designer',
              createdAt: new Date(),
            }
          : null,
    },
    $queryRaw: async (query) => {
      calls.push(query);
      const comparison = query.sql.includes(
        'NULL::jsonb AS "comparisonSummary"',
      )
        ? null
        : empty;
      return [
        {
          ...foundation,
          summary: metric,
          comparisonSummary: comparison,
          showrooms: [
            {
              id: foundation.options.showrooms[0].id,
              name: 'Архивный салон',
              isActive: false,
              metrics: metric,
              comparison,
            },
            {
              id: null,
              name: 'Без салона',
              isActive: false,
              metrics: empty,
              comparison,
            },
          ],
          creators: [
            {
              id: '1',
              name: 'Администратор Тест',
              role: 'admin',
              showroomCount: 1,
              metrics: metric,
              comparison,
            },
            {
              id: '2',
              name: 'Дизайнер Тест',
              role: 'designer',
              showroomCount: 0,
              metrics: empty,
              comparison,
            },
          ],
          daily: [{ date: '2026-10-01', ...metric }],
          comparisonDaily: [],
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
    const base = '/api/v1/statistics/company/team';
    const path = `${base}?dateFrom=2026-10-01&dateTo=2026-10-03`;
    await request(server).get(path).expect(401);
    await request(server).get(path).set('x-test-user', '2').expect(403);
    assert.equal(calls.length, 0);
    const { body } = await request(server)
      .get(path)
      .set('x-test-user', '1')
      .expect(200);
    assert.equal(body.summary.salesAmount, metric.salesAmount);
    assert.equal(body.summary.averageOrderAmount, '3002399751580331.08');
    assert.equal(
      body.showrooms[0].metrics.salesAmount,
      body.summary.salesAmount,
    );
    assert.equal(body.creators[0].role, 'admin');
    assert.equal(body.creators[1].metrics.averageOrderAmount, null);
    assert.equal(body.showrooms[1].metrics.salesAmount, '0.00');
    assert.equal(body.comparisonSummary.orderCount, 0);
    assert.deepEqual(
      body.daily.map((r) => r.orderCount),
      [3, 0, 0],
    );
    assert.equal(body.comparisonDaily.length, 3);
    assert.equal(JSON.stringify(body).includes('private@example.test'), false);
    const noComparison = await request(server)
      .get(`${path}&comparison=none`)
      .set('x-test-user', '1')
      .expect(200);
    assert.equal(noComparison.body.comparisonSummary, null);
    assert.equal(noComparison.body.creators[0].comparison, null);
    assert.deepEqual(noComparison.body.comparisonDaily, []);
    const filtered = await request(server)
      .get(
        `${path}&showroomIds=10000000-0000-4000-8000-000000000001&showroomIds=unassigned&creatorIds=1`,
      )
      .set('x-test-user', '1')
      .expect(200);
    assert.deepEqual(filtered.body.scope.creatorIds, ['1']);
    const query = calls.at(-1);
    assert.ok(query.values.includes(1n));
    assert.ok(query.values.includes('10000000-0000-4000-8000-000000000001'));
    assert.ok(query.sql.includes('IS NOT DISTINCT FROM'));
    assert.ok(query.sql.includes('LEFT JOIN order_values'));
    for (const params of [
      'dateFrom=2026-10-03&dateTo=2026-10-01',
      'creatorIds=1;DELETE',
      'comparison=invalid',
      'pageSize=999',
    ]) {
      const count = calls.length;
      await request(server)
        .get(`${base}?${params}`)
        .set('x-test-user', '1')
        .expect(400);
      assert.equal(calls.length, count);
    }
    await request(server)
      .get(`${path}&creatorIds=999`)
      .set('x-test-user', '1')
      .expect(400);
  } finally {
    await app.close();
  }
});

test('company payment analytics validate independent cash and current-schedule scopes with exact incoming money', async () => {
  const calls = [];
  const options = {
    showrooms: [],
    creators: [{ id: '1', name: 'Администратор Тест', role: 'admin' }],
  };
  const cash = {
    paymentCount: 2,
    receiptsAmount: '9007199254740993.25',
  };
  let valid = true;
  const prisma = {
    user: {
      findUnique: async ({ where }) =>
        ['1', '2'].includes(String(where.id))
          ? {
              id: where.id,
              firstName: 'Тест',
              lastName: 'Сотрудник',
              middleName: null,
              email: 'hidden@example.test',
              role: where.id === 1n ? 'admin' : 'designer',
              createdAt: new Date(),
            }
          : null,
    },
    $queryRaw: async (query) => {
      calls.push(query);
      if (query.sql.includes('"selectionValid"'))
        return [
          {
            selectionValid: valid,
            total: 2,
            totalAmount: '300.22',
            data: [
              {
                id: 'payment-1',
                orderId: 'old-order',
                contractId: 'contract-1',
                number: 'СТАРЫЙ/Р',
                date: '2026-10-01',
                customerName: 'Покупатель Тест',
                showroomName: null,
                creatorName: 'Администратор Тест',
                amount: '200.12',
                scheduledAmount: null,
                paidAmount: null,
                daysOverdue: null,
                purpose: 'Рассрочка',
              },
            ],
          },
        ];
      return [
        {
          options,
          coverage: {},
          summary: cash,
          comparisonSummary: query.sql.includes(
            'NULL::jsonb AS "comparisonSummary"',
          )
            ? null
            : { paymentCount: 0, receiptsAmount: '0' },
          daily: [{ date: '2026-10-01', ...cash }],
          comparisonDaily: [],
          exposure: {
            asOfDate: '2026-11-05',
            balanceAmount: '100.10',
            balanceOrderCount: 2,
            overdueAmount: '50.1',
            overdueOrderCount: 1,
            currentMonthAmount: '20',
            currentMonthOrderCount: 1,
            withoutSchedule: 1,
            installmentPlanCount: 2,
            overpaidContractCount: 1,
          },
          aging: [
            { bucket: '1-7', amount: '50.1', orderCount: 1, itemCount: 2 },
            { bucket: '8-30', amount: '0', orderCount: 0, itemCount: 0 },
            { bucket: '31-60', amount: '0', orderCount: 0, itemCount: 0 },
            { bucket: '61+', amount: '0', orderCount: 0, itemCount: 0 },
          ],
          currentMonthDaily: [
            { date: '2026-11-05', amount: '10.05', orderCount: 1 },
            { date: '2026-11-06', amount: '9.95', orderCount: 1 },
          ],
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
    const base = '/api/v1/statistics/company';
    for (const endpoint of ['payments', 'payment-details']) {
      await request(server).get(`${base}/${endpoint}`).expect(401);
      await request(server)
        .get(`${base}/${endpoint}`)
        .set('x-test-user', '2')
        .expect(403);
    }
    assert.equal(calls.length, 0);
    const response = await request(server)
      .get(`${base}/payments?dateFrom=2026-10-01&dateTo=2026-10-03`)
      .set('x-test-user', '1')
      .expect(200);
    const data = response.body;
    assert.equal(data.summary.receiptsAmount, cash.receiptsAmount);
    assert.equal('refundsAmount' in data.summary, false);
    assert.equal('netReceiptsAmount' in data.summary, false);
    assert.equal(data.daily.length, 3);
    assert.equal(data.daily[1].receiptsAmount, '0.00');
    assert.equal(data.exposure.overdueAmount, '50.10');
    assert.equal(data.exposure.currentMonthAmount, '20.00');
    assert.equal('dueTodayAmount' in data.exposure, false);
    assert.equal('upcomingAmount' in data.exposure, false);
    assert.equal('upcomingDaily' in data, false);
    assert.equal(data.aging[0].amount, '50.10');
    assert.equal(data.currentMonthDaily.length, 30);
    assert.equal(data.currentMonthDaily[0].date, '2026-11-01');
    assert.equal(data.currentMonthDaily[29].date, '2026-11-30');
    assert.equal(data.currentMonthDaily[2].amount, '0.00');
    assert.equal(JSON.stringify(data).includes('hidden@example.test'), false);
    const noCompare = await request(server)
      .get(`${base}/payments?comparison=none`)
      .set('x-test-user', '1')
      .expect(200);
    assert.equal(noCompare.body.comparisonSummary, null);
    assert.deepEqual(noCompare.body.comparisonDaily, []);
    for (const view of ['ledger', 'balance', 'overdue', 'currentMonth']) {
      const detail = await request(server)
        .get(`${base}/payment-details?view=${view}&page=2&pageSize=1`)
        .set('x-test-user', '1')
        .expect(200);
      assert.equal(detail.body.view, view);
      assert.equal(detail.body.page, 2);
      assert.equal(detail.body.totalAmount, '300.22');
      assert.equal(detail.body.data[0].amount, '200.12');
      assert.equal(detail.body.data[0].scheduledAmount, null);
    }
    await request(server)
      .get(`${base}/payment-details?view=overdue&bucket=8-30&creatorIds=1`)
      .set('x-test-user', '1')
      .expect(200);
    assert.ok(calls.at(-1).values.includes(8));
    assert.ok(calls.at(-1).values.includes(30));
    assert.ok(calls.at(-1).values.includes(1n));
    assert.ok(calls.at(-1).sql.includes('sum(a.amount)'));
    await request(server)
      .get(`${base}/payment-details?view=ledger&direction=refund`)
      .set('x-test-user', '1')
      .expect(400);
    await request(server)
      .get(`${base}/payment-details?view=currentMonth&dueDate=2026-11-05`)
      .set('x-test-user', '1')
      .expect(200);
    for (const params of [
      'view=dueToday',
      'view=upcoming',
      'view=other',
      'view=ledger&bucket=1-7',
      'view=balance&direction=receipt',
      'view=ledger&dueDate=2026-11-05',
      'view=overdue&bucket=0-7',
      'view=currentMonth&dueDate=2026-02-30',
      'page=0',
      'pageSize=101',
      'creatorIds=1;DELETE',
    ]) {
      const count = calls.length;
      await request(server)
        .get(`${base}/payment-details?${params}`)
        .set('x-test-user', '1')
        .expect(400);
      assert.equal(calls.length, count);
    }
    valid = false;
    await request(server)
      .get(`${base}/payment-details?creatorIds=999`)
      .set('x-test-user', '1')
      .expect(400);
    await request(server)
      .get(`${base}/payments?creatorIds=999`)
      .set('x-test-user', '1')
      .expect(400);
  } finally {
    await app.close();
  }
});

test('company buyer and composition analytics protect scopes, quantities and decimal averages', async () => {
  const calls = [];
  const id = '30000000-0000-4000-8000-000000000001';
  const options = {
    showrooms: [],
    creators: [{ id: '1', name: 'Администратор Тест', role: 'admin' }],
  };
  const summary = {
    orderCount: 3,
    salesAmount: '9007199254740993.25',
    linkedOrderCount: 2,
    withoutCustomerOrderCount: 1,
    buyerCount: 2,
    firstBuyerCount: 1,
    repeatBuyerCount: 1,
    individualBuyerCount: 1,
    legalEntityBuyerCount: 1,
    mattressOrderCount: 2,
    mattressContractCount: 2,
    mattressKnownQuantity: 3,
    mattressMissingDetailsCount: 1,
    serviceOrderCount: 2,
  };
  const prisma = {
    user: {
      findUnique: async ({ where }) =>
        ['1', '2'].includes(String(where.id))
          ? {
              id: where.id,
              firstName: 'Тест',
              lastName: 'Сотрудник',
              middleName: null,
              email: 'hidden@example.test',
              role: where.id === 1n ? 'admin' : 'designer',
              createdAt: new Date(),
            }
          : null,
    },
    $queryRaw: async (query) => {
      calls.push(query);
      if (query.sql.includes('"selectionValid"'))
        return [
          {
            selectionValid: true,
            total: 1,
            totalAmount: '123.45',
            data: [
              {
                id: 'order-1',
                orderId: 'order-1',
                number: 'ТЕСТ/У',
                date: '2026-10-01',
                showroomName: null,
                creatorName: 'Тест',
                amount: '123.45',
              },
            ],
          },
        ];
      if (query.sql.includes('filtered_buyers'))
        return [
          {
            options,
            total: 2,
            totalAmount: summary.salesAmount,
            data: [
              {
                id,
                name: 'Тестовый Покупатель',
                type: 'individual',
                segment: 'repeat',
                firstOrderDate: '2025-01-01',
                lastOrderDate: '2026-10-02',
                orderCount: 3,
                salesAmount: summary.salesAmount,
              },
            ],
          },
        ];
      return [
        {
          options,
          coverage: {},
          summary,
          comparisonSummary: query.sql.includes(
            'NULL::jsonb AS "comparisonSummary"',
          )
            ? null
            : summary,
          mix: [
            {
              kind: 'furniture',
              amount: summary.salesAmount,
              orderCount: 3,
              contractCount: 3,
            },
          ],
          services: [{ kind: 'delivery', amount: '100.12', orderCount: 2 }],
          serviceCoverage: {
            contractAmount: '100.10',
            lineAmount: '100.12',
            differenceAmount: '-0.02',
            mismatchContractCount: 1,
          },
          mattressSeries: [
            {
              series: 'Комфорт',
              amount: '1000.01',
              orderCount: 1,
              contractCount: 1,
              knownQuantity: 3,
              quantity: 3,
              missingDetailsCount: 0,
            },
            {
              series: null,
              amount: '50',
              orderCount: 1,
              contractCount: 1,
              knownQuantity: 0,
              quantity: null,
              missingDetailsCount: 1,
            },
          ],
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
    const server = app.getHttpServer(),
      base = '/api/v1/statistics/company';
    for (const endpoint of ['composition', 'buyers']) {
      await request(server).get(`${base}/${endpoint}`).expect(401);
      await request(server)
        .get(`${base}/${endpoint}`)
        .set('x-test-user', '2')
        .expect(403);
    }
    assert.equal(calls.length, 0);
    const response = await request(server)
      .get(`${base}/composition?dateFrom=2026-10-01&dateTo=2026-10-31`)
      .set('x-test-user', '1')
      .expect(200);
    assert.equal(response.body.summary.salesAmount, summary.salesAmount);
    assert.equal(response.body.mattressSeries[0].averageUnitAmount, '333.34');
    assert.equal(response.body.mattressSeries[1].quantity, null);
    assert.equal(response.body.mattressSeries[1].averageUnitAmount, null);
    assert.equal(response.body.mattressSeries[1].amount, '50.00');
    assert.equal(response.body.serviceCoverage.differenceAmount, '-0.02');
    assert.equal(
      JSON.stringify(response.body).includes('hidden@example.test'),
      false,
    );
    const none = await request(server)
      .get(`${base}/composition?comparison=none`)
      .set('x-test-user', '1')
      .expect(200);
    assert.equal(none.body.comparisonSummary, null);
    const buyer = await request(server)
      .get(
        `${base}/buyers?segment=repeat&type=individual&search=%20Тест%20&page=2&pageSize=1`,
      )
      .set('x-test-user', '1')
      .expect(200);
    assert.equal(buyer.body.total, 2);
    assert.equal(buyer.body.page, 2);
    assert.equal(buyer.body.data[0].averageOrderAmount, '3002399751580331.08');
    assert.equal(buyer.body.data[0].segment, 'repeat');
    assert.equal(buyer.body.data[0].firstOrderDate, '2025-01-01');
    assert.equal(buyer.body.options, undefined);
    assert.ok(calls.at(-1).values.includes('Тест'));
    for (const params of [
      `customerId=${id}`,
      'kind=services&serviceKind=delivery',
      'kind=mattress&mattressSeries=Комфорт',
      'kind=mattress&mattressDetails=unknown',
    ]) {
      await request(server)
        .get(`${base}/details?${params}`)
        .set('x-test-user', '1')
        .expect(200);
    }
    for (const [endpoint, params] of [
      ['buyers', 'segment=other'],
      ['buyers', 'type=company'],
      ['buyers', 'page=0'],
      ['buyers', 'pageSize=101'],
      ['buyers', `search=${'a'.repeat(256)}`],
      ['composition', 'creatorIds=1;DROP'],
      ['details', 'customerId=invalid'],
      ['details', `view=payments&customerId=${id}`],
      ['details', 'kind=furniture&serviceKind=delivery'],
      ['details', 'serviceKind=other'],
      ['details', 'kind=services&mattressSeries=Комфорт'],
      [
        'details',
        'kind=mattress&mattressSeries=Комфорт&mattressDetails=unknown',
      ],
      ['details', 'kind=mattress&mattressSeries='],
    ]) {
      const n = calls.length;
      await request(server)
        .get(`${base}/${endpoint}?${params}`)
        .set('x-test-user', '1')
        .expect(400);
      assert.equal(calls.length, n);
    }
    for (const endpoint of ['composition', 'buyers'])
      await request(server)
        .get(`${base}/${endpoint}?creatorIds=999`)
        .set('x-test-user', '1')
        .expect(400);
  } finally {
    await app.close();
  }
});

function parseAnalyticsCsv(content) {
  const rows = [];
  let row = [],
    cell = '',
    quoted = false;
  const input = content.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"') {
      if (quoted && input[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === ';' && !quoted) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && input[i + 1] === '\n' && !quoted) {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else cell += ch;
  }
  assert.equal(quoted, false);
  return rows;
}

test('analytics CSV preserves exact decimals and quoted text while neutralizing spreadsheet formulas', () => {
  const {
    companyCsvReport,
    csvCell,
    assertCompleteExport,
  } = require('../dist/modules/statistics/company-export');
  const {
    companyStatisticsScope,
  } = require('../dist/modules/statistics/company-statistics.scope');
  const hostile = [
    '=1+2',
    '  +SUM(1;2)',
    '-2+3',
    '@SUM(1;2)',
    '\t=HYPERLINK("bad")',
    '\r\n=1',
    '  \uFEFF=1',
  ];
  for (const value of hostile) {
    const parsed = parseAnalyticsCsv(csvCell({ kind: 'text', value }) + '\r\n');
    assert.equal(parsed[0][0], `'${value}`);
  }
  const scope = companyStatisticsScope({
    dateFrom: '2026-10-01',
    dateTo: '2026-10-31',
  });
  const report = companyCsvReport({
    title: 'Тест',
    filename: 'company-test',
    scope,
    basis: 'paymentDate',
    generatedAt: '2026-11-05T12:54:00.000Z',
    filters: { search: '=SUM(1;2)' },
    total: 1,
    totalAmount: '9007199254740993.25',
    columns: ['Имя', 'Сумма', 'Корректировка', 'Текст'],
    rows: [
      [
        { kind: 'text', value: '=SUM(1;2)' },
        { kind: 'money', value: '9007199254740993.25' },
        { kind: 'money', value: '-100.02' },
        { kind: 'text', value: 'Текст; "кавычки"\r\nстрока' },
      ],
    ],
  });
  assert.ok(report.content.startsWith('\uFEFF'));
  assert.ok(report.content.endsWith('\r\n'));
  assert.match(report.filename, /company-test-2026-10-01-2026-10-31.csv/);
  const rows = parseAnalyticsCsv(report.content);
  assert.deepEqual(rows.at(-1), [
    "'=SUM(1;2)",
    '9007199254740993,25',
    '-100,02',
    'Текст; "кавычки"\r\nстрока',
  ]);
  assert.ok(rows.some((r) => r[0] === 'Поиск' && r[1] === "'=SUM(1;2)"));
  assert.ok(
    rows.some(
      (r) => r[0] === 'Сформировано (МСК)' && r[1].includes('15:54:00'),
    ),
  );
  assert.throws(() => csvCell({ kind: 'money', value: '=1+2' }));
  assert.throws(() => csvCell({ kind: 'integer', value: '-1' }));
  assert.doesNotThrow(() => assertCompleteExport(10000, 10000));
  assert.throws(
    () => assertCompleteExport(10001, 10001),
    (e) => e.getStatus() === 422,
  );
  assert.throws(
    () => assertCompleteExport(3, 2),
    (e) => e.getStatus() === 500,
  );
});

test('analytics table CSV retains local search, sorting, comparisons and unknown quantities', () => {
  const {
    teamCsv,
    compositionCsv,
  } = require('../dist/modules/statistics/company-export');
  const {
    companyStatisticsScope,
  } = require('../dist/modules/statistics/company-statistics.scope');
  const scope = companyStatisticsScope({
    dateFrom: '2026-10-01',
    dateTo: '2026-10-31',
  });
  const metric = (amount, count) => ({
    salesAmount: amount,
    orderCount: count,
    averageOrderAmount: count ? '10.00' : null,
  });
  const data = {
    scope,
    generatedAt: '2026-11-05T12:00:00Z',
    summary: metric('60.00', 3),
    showrooms: [],
    creators: [
      {
        id: '1',
        name: 'Сотрудник Б',
        role: 'admin',
        showroomCount: 2,
        metrics: metric('40.00', 1),
        comparison: metric('30.00', 1),
      },
      {
        id: '2',
        name: 'Сотрудник А',
        role: 'designer',
        showroomCount: 1,
        metrics: metric('20.00', 2),
        comparison: metric('0.00', 0),
      },
      {
        id: '3',
        name: 'Другой',
        role: 'designer',
        showroomCount: 0,
        metrics: metric('0.00', 0),
        comparison: metric('0.00', 0),
      },
    ],
  };
  const parsed = parseAnalyticsCsv(
    teamCsv(data, {
      table: 'creators',
      search: 'Сотрудник',
      sort: 'count',
      direction: 'asc',
    }).content,
  );
  const head = parsed.findIndex((r) => r[0] === 'ID');
  assert.deepEqual(
    parsed.slice(head + 1).map((r) => r[0]),
    ['1', '2'],
  );
  assert.equal(parsed[head + 1][2], 'Администратор');
  assert.equal(parsed[head + 1].at(-1), '10,00');
  const showroomRanking = {
    ...data,
    creators: data.creators.map((r, i) => ({
      ...r,
      showroomCount: [1, 3, 2][i],
    })),
  };
  for (const [direction, expected] of [
    ['asc', ['1', '3', '2']],
    ['desc', ['2', '3', '1']],
  ]) {
    const csv = parseAnalyticsCsv(
      teamCsv(showroomRanking, {
        table: 'creators',
        sort: 'showroomCount',
        direction,
      }).content,
    );
    const header = csv.findIndex((r) => r[0] === 'ID');
    assert.deepEqual(
      csv.slice(header + 1).map((r) => r[0]),
      expected,
    );
  }
  const series = parseAnalyticsCsv(
    compositionCsv(
      {
        scope,
        generatedAt: data.generatedAt,
        mattressSeries: [
          {
            series: '=BAD()',
            quantity: null,
            knownQuantity: 2,
            missingDetailsCount: 1,
            contractCount: 2,
            orderCount: 2,
            amount: '123.45',
            averageUnitAmount: null,
          },
        ],
      },
      { table: 'mattressSeries' },
    ).content,
  );
  assert.deepEqual(series.at(-1), [
    "'=BAD()",
    'Неизвестно',
    '2',
    '1',
    '2',
    '2',
    '123,45',
    '',
  ]);
  const services = parseAnalyticsCsv(
    compositionCsv(
      {
        scope,
        generatedAt: data.generatedAt,
        summary: { orderCount: 2 },
        services: [{ kind: 'delivery', amount: '110.00', orderCount: 2 }],
        serviceCoverage: {
          contractAmount: '100.00',
          lineAmount: '110.00',
          differenceAmount: '-10.00',
          mismatchContractCount: 1,
        },
      },
      { table: 'services' },
    ).content,
  );
  assert.ok(
    services.some(
      (r) => r[0] === 'Разница договоры минус строки' && r[1] === '-10,00',
    ),
  );
});

test('company CSV downloads enforce admin access, ignore pagination and reject partial or oversized exports', async () => {
  const queries = [];
  let oversized = false,
    partial = false;
  const options = {
    showrooms: [],
    creators: [{ id: '1', name: 'Администратор', role: 'admin' }],
  };
  const metric = { orderCount: 3, salesAmount: '600.00' };
  const rows = Array.from({ length: 3 }, (_, i) => ({
    id: `record-${i + 1}`,
    orderId: `order-${i + 1}`,
    number: i === 0 ? '=HYPERLINK("bad")' : `ЗАКАЗ-${i + 1}/У`,
    date: '2026-10-01',
    showroomName: null,
    creatorName: 'Тест',
    amount: `${(i + 1) * 100}.00`,
  }));
  const prisma = {
    user: {
      findUnique: async ({ where }) =>
        ['1', '2'].includes(String(where.id))
          ? {
              id: where.id,
              firstName: 'Тест',
              lastName: 'Сотрудник',
              middleName: null,
              email: 'hidden@example.test',
              role: where.id === 1n ? 'admin' : 'designer',
              createdAt: new Date(),
            }
          : null,
    },
    $queryRaw: async (query) => {
      queries.push(query);
      if (query.sql.includes('filtered_buyers'))
        return [
          {
            options,
            total: oversized ? 10001 : 3,
            totalAmount: '600.00',
            data: rows.map((r) => ({
              id: r.id,
              name: r.number,
              type: 'individual',
              segment: 'repeat',
              firstOrderDate: '2025-01-01',
              lastOrderDate: r.date,
              orderCount: 1,
              salesAmount: r.amount,
            })),
          },
        ];
      if (query.sql.includes('creator_metrics'))
        return [
          {
            options,
            coverage: {},
            summary: metric,
            comparisonSummary: metric,
            daily: [],
            comparisonDaily: [],
            showrooms: [
              {
                id: null,
                name: 'Без салона',
                isActive: false,
                metrics: metric,
                comparison: metric,
              },
            ],
            creators: [
              {
                id: '1',
                name: 'Администратор',
                role: 'admin',
                showroomCount: 0,
                metrics: metric,
                comparison: metric,
              },
            ],
          },
        ];
      if (query.sql.includes('service_contract_values'))
        return [
          {
            options,
            coverage: {},
            summary: metric,
            comparisonSummary: null,
            mix: [
              {
                kind: 'services',
                amount: '100.00',
                orderCount: 1,
                contractCount: 1,
              },
            ],
            services: [{ kind: 'delivery', amount: '100.00', orderCount: 1 }],
            serviceCoverage: {
              contractAmount: '100.00',
              lineAmount: '100.00',
              differenceAmount: '0.00',
              mismatchContractCount: 0,
            },
            mattressSeries: [
              {
                series: null,
                amount: '50.00',
                quantity: null,
                knownQuantity: 0,
                missingDetailsCount: 1,
                contractCount: 1,
                orderCount: 1,
              },
            ],
          },
        ];
      if (query.sql.includes('AS "contractId"'))
        return [
          {
            selectionValid: true,
            total: oversized ? 10001 : 1,
            totalAmount: '10.12',
            data: [
              {
                ...rows[0],
                contractId: 'contract-1',
                customerName: '=BAD()',
                amount: '10.12',
                scheduledAmount: null,
                paidAmount: null,
                daysOverdue: null,
                purpose: 'Доплата',
              },
            ],
          },
        ];
      return [
        {
          selectionValid: true,
          total: oversized ? 10001 : partial ? 4 : 3,
          totalAmount: '600.00',
          data: rows,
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
    const server = app.getHttpServer(),
      base = '/api/v1/statistics/company';
    const period = 'dateFrom=2026-10-01&dateTo=2026-10-31';
    for (const endpoint of [
      'details',
      'payment-details',
      'buyers',
      'team',
      'composition',
    ]) {
      await request(server)
        .get(`${base}/${endpoint}.csv?${period}`)
        .expect(401);
      await request(server)
        .get(`${base}/${endpoint}.csv?${period}`)
        .set('x-test-user', '2')
        .expect(403);
    }
    assert.equal(queries.length, 0);
    const response = await request(server)
      .get(`${base}/details.csv?${period}&page=2&pageSize=1`)
      .set('x-test-user', '1')
      .expect(200);
    assert.match(response.headers['content-type'], /text\/csv; charset=utf-8/);
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.match(
      response.headers['content-disposition'],
      /company-orders-2026-10-01-2026-10-31.csv/,
    );
    const parsed = parseAnalyticsCsv(response.text);
    const head = parsed.findIndex((r) => r[0] === 'ID записи');
    assert.equal(parsed.slice(head + 1).length, 3);
    assert.equal(parsed.at(-1)[0], 'record-3');
    assert.equal(parsed[head + 1][2], '\'=HYPERLINK("bad")');
    assert.ok(queries.at(-1).values.includes(10001));
    assert.equal(queries.length, 1);
    assert.equal(response.text.includes('hidden@example.test'), false);
    for (const [endpoint, extra] of [
      ['payment-details', 'view=ledger'],
      ['buyers', 'segment=repeat'],
      ['team', 'table=creators&sort=count&direction=asc'],
      ['composition', 'table=mattressSeries'],
      ['composition', 'table=services'],
      ['composition', 'table=contracts'],
    ]) {
      const before = queries.length;
      const file = await request(server)
        .get(`${base}/${endpoint}.csv?${period}&${extra}`)
        .set('x-test-user', '1')
        .expect(200);
      assert.match(file.headers['content-type'], /text\/csv/);
      assert.equal(queries.length, before + 1);
      if (endpoint === 'payment-details') {
        assert.ok(file.text.includes('"10,12"'));
        assert.ok(file.text.includes("'=BAD()"));
      }
      if (endpoint === 'buyers') assert.ok(file.text.includes('ЗАКАЗ-3/У'));
    }
    for (const [endpoint, extra] of [
      ['details', 'view=bad'],
      ['payment-details', 'view=overdue&direction=receipt'],
      ['buyers', 'type=bad'],
      ['team', 'table=other'],
      ['team', 'table=showrooms&sort=showroomCount'],
      ['composition', 'table=other'],
      ['details', 'role=admin'],
      ['details', 'pageSize=10001'],
    ]) {
      const n = queries.length;
      await request(server)
        .get(`${base}/${endpoint}.csv?${period}&${extra}`)
        .set('x-test-user', '1')
        .expect(400);
      assert.equal(queries.length, n);
    }
    oversized = true;
    for (const endpoint of ['details', 'payment-details', 'buyers']) {
      const error = await request(server)
        .get(`${base}/${endpoint}.csv?${period}`)
        .set('x-test-user', '1')
        .expect(422);
      assert.match(error.body.message, /10 000/);
      assert.ok(!error.headers['content-disposition']);
    }
    oversized = false;
    partial = true;
    await request(server)
      .get(`${base}/details.csv?${period}`)
      .set('x-test-user', '1')
      .expect(500);
  } finally {
    await app.close();
  }
});

test('current-month installments use Moscow calendar boundaries independently of analytics dates', () => {
  const {
    currentMonthPeriod,
  } = require('../dist/modules/statistics/company-payments.period');
  const {
    companyPaymentsQuery,
    companyPaymentDetailsQuery,
  } = require('../dist/modules/statistics/company-payments.query');
  const {
    paymentDetailsCsv,
  } = require('../dist/modules/statistics/company-export');
  for (const [asOf, from, to] of [
    ['2024-02-29', '2024-02-01', '2024-02-29'],
    ['2025-02-01', '2025-02-01', '2025-02-28'],
    ['2026-04-30', '2026-04-01', '2026-04-30'],
    ['2026-12-31', '2026-12-01', '2026-12-31'],
    ['2027-01-01', '2027-01-01', '2027-01-31'],
  ])
    assert.deepEqual(currentMonthPeriod(asOf), { dateFrom: from, dateTo: to });
  const moscowDay = companyStatisticsScope({}, new Date('2026-12-31T21:30:00Z'))
    .period.dateTo;
  assert.deepEqual(currentMonthPeriod(moscowDay), {
    dateFrom: '2027-01-01',
    dateTo: '2027-01-31',
  });
  const scope = companyStatisticsScope({
    dateFrom: '2025-03-01',
    dateTo: '2025-03-31',
    comparison: 'none',
  });
  for (const asOf of ['2026-11-01', '2026-11-30']) {
    const query = companyPaymentDetailsQuery(
      scope,
      { view: 'currentMonth' },
      asOf,
    );
    assert.ok(query.values.includes('2026-11-01'));
    assert.ok(query.values.includes('2026-11-30'));
    assert.ok(!query.values.includes(scope.period.dateFrom));
    assert.ok(!query.values.includes(scope.period.dateTo));
    assert.match(query.sql, /due_date >= .*::date AND due_date <= .*::date/);
    assert.match(query.sql, /s.balance>0/);
    assert.match(query.sql, /GREATEST\(s.amount - COALESCE\(p.paid, 0\), 0\)/);
    const summary = companyPaymentsQuery(scope, asOf);
    assert.ok(summary.values.includes('2026-11-01'));
    assert.ok(summary.values.includes('2026-11-30'));
    assert.ok(!summary.sql.includes('dueTodayAmount'));
    assert.ok(!summary.sql.includes('upcomingDaily'));
  }
  const period = currentMonthPeriod('2026-11-05');
  const report = paymentDetailsCsv(
    {
      scope,
      asOfDate: '2026-11-05',
      view: 'currentMonth',
      currentMonthPeriod: period,
      page: 1,
      pageSize: 25,
      total: 0,
      totalAmount: '0.00',
      data: [],
    },
    { view: 'currentMonth' },
  );
  const csv = parseAnalyticsCsv(report.content);
  assert.deepEqual(
    csv.find((r) => r[0] === 'Сроки платежей с'),
    ['Сроки платежей с', '01.11.2026'],
  );
  assert.deepEqual(
    csv.find((r) => r[0] === 'Сроки платежей по'),
    ['Сроки платежей по', '30.11.2026'],
  );
  assert.match(report.filename, /2026-11-01-2026-11-30.csv$/);
});
