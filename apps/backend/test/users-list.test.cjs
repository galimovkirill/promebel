const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const request = require('supertest');
const { configureApi } = require('../dist/create-app');
const { UsersController } = require('../dist/modules/users/users.controller');
const { UsersService } = require('../dist/modules/users/users.service');
const {
  SessionGuard,
  RolesGuard,
} = require('../dist/modules/auth/session.guard');
const { PrismaService } = require('../dist/prisma/prisma.service');
const { plainToInstance } = require('class-transformer');
const { validate } = require('class-validator');
const { ListOrdersDto } = require('../dist/modules/orders/orders.dto');

test('employee filters do not become order filters through shared pagination', async () => {
  const query = plainToInstance(ListOrdersDto, {
    fullName: 'Иван',
    email: 'ivan',
    role: 'admin',
  });
  assert.equal(query.page, 1);
  assert.equal(query.pageSize, 25);
  const errors = await validate(query, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  assert.deepEqual(errors.map((error) => error.property).sort(), [
    'email',
    'fullName',
    'role',
  ]);
});

// Real controller, DTO validation and guards; no database connections or writes.
test('employee list filters combine before pagination with matching totals', async () => {
  const users = Array.from({ length: 31 }, (_, index) => ({
    id: BigInt(index + 1),
    firstName: index >= 25 ? 'Иван' : 'Анна',
    lastName: index >= 25 ? 'Петров' : 'Волкова',
    middleName: index === 30 ? null : 'Александрович',
    email:
      index === 30 ? 'literal%_@example.test' : `employee${index}@example.test`,
    role: index % 2 === 0 ? 'admin' : 'designer',
    createdAt: new Date('2026-11-01T00:00:00Z'),
  }));
  const queries = [];
  const matches = (user, where) =>
    Object.entries(where).every(([field, condition]) => {
      if (field === 'AND')
        return condition.every((part) => matches(user, part));
      if (field === 'OR') return condition.some((part) => matches(user, part));
      if (typeof condition === 'string') return user[field] === condition;
      assert.equal(condition.mode, 'insensitive');
      const literal = condition.contains.replace(/\\([\\%_])/g, '$1');
      return (user[field] ?? '')
        .toLocaleLowerCase('ru-RU')
        .includes(literal.toLocaleLowerCase('ru-RU'));
    });
  const prisma = {
    user: {
      findUnique: async ({ where }) =>
        users.find((user) => user.id === where.id),
      findMany: async ({ where, skip, take, orderBy }) => {
        queries.push(where);
        assert.deepEqual(orderBy, [{ createdAt: 'desc' }, { id: 'desc' }]);
        return users
          .filter((user) => matches(user, where))
          .slice(skip, skip + take);
      },
      count: async ({ where }) => {
        queries.push(where);
        return users.filter((user) => matches(user, where)).length;
      },
    },
    $transaction: async (queries) => Promise.all(queries),
  };
  class TestModule {}
  Module({
    controllers: [UsersController],
    providers: [
      UsersService,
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
    await request(server).get('/api/v1/users?fullName=Иван').expect(401);
    await request(server)
      .get('/api/v1/users?role=admin')
      .set('x-test-user', '2')
      .expect(403);
    for (const [query, total, ids] of [
      [{ page: 2 }, 31, ['26', '27', '28', '29', '30', '31']],
      [
        { fullName: '  ИВАН   петр  ', role: 'designer', pageSize: 2 },
        3,
        ['26', '28'],
      ],
      [
        { fullName: 'Петр Иван', role: 'designer', pageSize: 2, page: 2 },
        3,
        ['30'],
      ],
      [{ email: 'EMPLOYEE27@' }, 1, ['28']],
      [{ fullName: 'Иван', email: 'EMPLOYEE27', role: 'designer' }, 1, ['28']],
      [{ fullName: 'Иван', email: 'EMPLOYEE27', role: 'admin' }, 0, []],
      [{ fullName: 'Иван', email: '%_' }, 1, ['31']],
      [{ fullName: 'Иван Александрович', role: 'admin' }, 2, ['27', '29']],
      [
        { fullName: '   ', email: '  ', pageSize: 100 },
        31,
        users.map((user) => String(user.id)),
      ],
    ]) {
      queries.length = 0;
      const response = await request(server)
        .get('/api/v1/users')
        .query(query)
        .set('x-test-user', '1')
        .expect(200);
      assert.equal(response.body.total, total);
      assert.deepEqual(
        response.body.data.map((user) => user.id),
        ids,
      );
      assert.equal(queries.length, 2);
      assert.deepEqual(queries[0], queries[1]);
      assert.ok(response.body.data.every((user) => !('passwordHash' in user)));
    }
    for (const query of [
      { role: 'manager' },
      { role: '' },
      { fullName: 'x'.repeat(768) },
      { email: 'x'.repeat(255) },
      { fullName: ['Иван', 'Петр'] },
      { page: 0 },
      { pageSize: 101 },
      { unknown: 'test' },
    ]) {
      await request(server)
        .get('/api/v1/users')
        .query(query)
        .set('x-test-user', '1')
        .expect(400);
    }
  } finally {
    await app.close();
  }
});
