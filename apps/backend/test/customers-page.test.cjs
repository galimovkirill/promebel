const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const request = require('supertest');
const { configureApi } = require('../dist/create-app');
const {
  CustomersController,
} = require('../dist/modules/customers/customers.controller');
const {
  CustomersService,
} = require('../dist/modules/customers/customers.service');
const {
  SessionGuard,
  RolesGuard,
} = require('../dist/modules/auth/session.guard');
const { Prisma } = require('../dist/generated/prisma/client');
const { PrismaService } = require('../dist/prisma/prisma.service');

// Exercise the real HTTP controller, validation and authentication with an
// in-memory Prisma substitute. This suite never opens a database connection.
test('customer pages require a session, validate bounds and retain all records', async () => {
  const roles = ['admin', 'designer'];
  const customers = Array.from({ length: 61 }, (_, index) => ({
    id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    type: 'individual',
    firstName: 'Анна',
    lastName: `Клиент${String(index).padStart(2, '0')}`,
    middleName: null,
    phoneNumber: '+79991234567',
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
    _count: { orders: 0 },
    version: 0,
    updatedAt: new Date('2026-10-10T00:00:00.000Z'),
  }));
  const pageQueries = [];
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
              createdAt: new Date('2026-10-10'),
            }
          : null,
    },
    $transaction: async (queries) => Promise.all(queries),
    $queryRaw: async (query) => {
      if (!query.text.includes('OFFSET') && !query.text.includes('AS total')) {
        return customers.slice(0, 50);
      }
      pageQueries.push(query);
      if (query.text.includes('AS total')) return [{ total: 61n }];
      assert.match(
        query.text,
        /ORDER BY type, legal_name, customer_last_name, customer_first_name, id/,
      );
      const [take, skip] = query.values.slice(-2);
      return customers.slice(skip, skip + take).map((customer) => ({
        ...customer,
        linkedOrderCount: 0n,
      }));
    },
  };
  class TestModule {}
  Module({
    controllers: [CustomersController],
    providers: [
      CustomersService,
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
    await request(server).get('/api/v1/customers/page').expect(401);
    for (let index = 0; index < roles.length; index++) {
      const result = await request(server)
        .get('/api/v1/customers/page')
        .set('x-test-user', String(index + 1))
        .expect(200);
      assert.equal(result.body.total, 61);
      assert.equal(result.body.data.length, 25);
      assert.equal(result.body.page, 1);
      assert.equal(result.body.pageSize, 25);
    }
    const finalPage = await request(server)
      .get('/api/v1/customers/page?page=3&pageSize=25')
      .set('x-test-user', '1')
      .expect(200);
    assert.equal(finalPage.body.data.length, 11);
    assert.equal(
      finalPage.body.data.at(-1).id,
      '00000000-0000-4000-8000-000000000060',
    );
    const empty = await request(server)
      .get('/api/v1/customers/page?page=4&pageSize=25')
      .set('x-test-user', '1')
      .expect(200);
    assert.deepEqual(empty.body.data, []);
    assert.equal(empty.body.total, 61);
    for (const query of [
      'page=0',
      'page=-1',
      'page=1.5',
      'page=abc',
      'page=1000001',
      'pageSize=0',
      'pageSize=101',
      'pageSize=1.5',
      'unknown=1',
    ]) {
      await request(server)
        .get(`/api/v1/customers/page?${query}`)
        .set('x-test-user', '1')
        .expect(400);
    }
    for (const [query, values, columns] of [
      [
        { fullName: '  ИВАНОВА Анна  ' },
        ['%иванова%', '%анна%'],
        [
          'translate',
          'customer_last_name',
          'customer_first_name',
          'customer_middle_name',
        ],
      ],
      [{ phone: '8 (999) 123-45-67' }, ['%+79991234567%'], ['phone_number']],
      [{ passportNumber: '45%_' }, ['%45\\%\\_%'], ['passport_number']],
      [
        { type: 'legalEntity', inn: '770', kpp: '001' },
        ['legal_entity', '%770%', '%001%'],
        ['type', 'inn', 'kpp'],
      ],
      [
        {
          fullName: 'Анна',
          type: 'individual',
          phone: '999',
          passportNumber: '123',
          inn: '770',
          kpp: '001',
        },
        ['individual', '%анна%', '%999%', '%123%', '%770%', '%001%'],
        ['AND'],
      ],
      [{ phone: 'abc' }, [], ['FALSE']],
      [
        {
          fullName: '   ',
          phone: ' ',
          passportNumber: ' ',
          inn: ' ',
          kpp: ' ',
        },
        [],
        [],
      ],
    ]) {
      pageQueries.length = 0;
      await request(server)
        .get('/api/v1/customers/page')
        .query(query)
        .set('x-test-user', '1')
        .expect(200);
      assert.equal(pageQueries.length, 2);
      assert.deepEqual(pageQueries[0].values, [...values, 25, 0]);
      assert.deepEqual(pageQueries[1].values, values);
      for (const column of columns) {
        assert.ok(
          pageQueries.every((statement) => statement.text.includes(column)),
        );
      }
      // The count must use exactly the same predicate as the page query.
      assert.equal(
        pageQueries[0].text
          .split('FROM customers')[1]
          .split('ORDER BY')[0]
          .trim(),
        pageQueries[1].text.split('FROM customers')[1].trim(),
      );
    }
    for (const query of [
      { type: 'unknown' },
      { fullName: 'x'.repeat(768) },
      { phone: 'x'.repeat(65) },
      { passportNumber: 'x'.repeat(33) },
      { inn: '1'.repeat(11) },
      { kpp: '1'.repeat(10) },
    ]) {
      await request(server)
        .get('/api/v1/customers/page')
        .query(query)
        .set('x-test-user', '1')
        .expect(400);
    }
    const lookup = await request(server)
      .get('/api/v1/customers?search=Анна')
      .set('x-test-user', '1')
      .expect(200);
    assert.equal(lookup.body.data.length, 50);
    assert.equal(lookup.body.total, undefined);
  } finally {
    await app.close();
  }
});

test('employees edit customers; only admins delete and linked orders prevent deletion', async () => {
  const roles = ['admin', 'designer'];
  const initial = {
    id: '11111111-1111-4111-8111-111111111111',
    type: 'individual',
    firstName: 'Анна',
    lastName: 'Иванова',
    middleName: 'Сергеевна',
    phoneNumber: '+79991234567',
    email: 'anna@example.test',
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
    _count: { orders: 1 },
    version: 0,
    updatedAt: new Date('2026-10-10T00:00:00.000Z'),
  };
  let customer = { ...initial };
  let linked = true;
  let writes = 0;
  const notFound = () =>
    new Prisma.PrismaClientKnownRequestError('Missing customer', {
      code: 'P2025',
      clientVersion: '7.10.0',
    });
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
              createdAt: new Date('2026-10-10'),
            }
          : null,
    },
    customer: {
      updateMany: async ({ where, data }) => {
        if (
          !customer ||
          where.id !== customer.id ||
          where.version !== customer.version
        )
          return { count: 0 };
        writes++;
        customer = {
          ...customer,
          ...data,
          version: customer.version + data.version.increment,
          updatedAt: new Date('2026-10-11T00:00:00.000Z'),
        };
        return { count: 1 };
      },
      findUnique: async ({ where }) =>
        customer && where.id === customer.id ? customer : null,
      findUniqueOrThrow: async ({ where }) => {
        if (!customer || where.id !== customer.id) throw notFound();
        return customer;
      },
      delete: async ({ where }) => {
        if (!customer || where.id !== customer.id) throw notFound();
        if (linked)
          throw new Prisma.PrismaClientKnownRequestError('Foreign key', {
            code: 'P2003',
            clientVersion: '7.10.0',
          });
        writes++;
        customer = null;
      },
    },
  };
  class TestModule {}
  Module({
    controllers: [CustomersController],
    providers: [
      CustomersService,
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
    const path = `/api/v1/customers/${initial.id}`;
    const input = {
      type: 'individual',
      firstName: ' Иван ',
      lastName: ' Петров ',
      phoneNumber: '+79997654321',
      middleName: '',
      email: ' ivan@example.test ',
    };
    await request(server)
      .patch(path)
      .send({ ...input, version: 0 })
      .expect(401);
    await request(server).delete(path).expect(401);
    for (let index = 0; index < roles.length; index++) {
      const edited = await request(server)
        .patch(path)
        .set('x-test-user', String(index + 1))
        .send({ ...input, version: customer.version })
        .expect(200);
      assert.deepEqual(edited.body, {
        id: initial.id,
        type: 'individual',
        firstName: 'Иван',
        lastName: 'Петров',
        phoneNumber: '+79997654321',
        middleName: null,
        email: 'ivan@example.test',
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
        canChangeType: false,
        version: index + 1,
        updatedAt: '2026-10-11T00:00:00.000Z',
      });
      if (index > 0) {
        const before = writes;
        await request(server)
          .delete(path)
          .set('x-test-user', String(index + 1))
          .expect(403);
        assert.equal(writes, before);
      }
    }
    const clearedEmail = await request(server)
      .patch(path)
      .set('x-test-user', '1')
      .send({ ...input, email: '   ', version: customer.version })
      .expect(200);
    assert.equal(clearedEmail.body.email, null);
    const beforeInvalid = writes;
    for (const invalid of [
      { firstName: '' },
      { firstName: '   ' },
      { phoneNumber: '123' },
      { email: 'invalid-email' },
      { email: 'x'.repeat(255) + '@example.test' },
      { floor: 1.5 },
      { floor: 2147483648 },
      { elevator: 'invalid' },
      { address: 'x'.repeat(1001) },
      { id: 'different' },
    ]) {
      await request(server)
        .patch(path)
        .set('x-test-user', '1')
        .send({ ...input, version: customer.version, ...invalid })
        .expect(400);
    }
    assert.equal(writes, beforeInvalid);
    await request(server)
      .patch('/api/v1/customers/22222222-2222-4222-8222-222222222222')
      .set('x-test-user', '1')
      .send({ ...input, version: customer.version })
      .expect(404);
    const beforeConflict = writes;
    const stale = await request(server)
      .patch(path)
      .set('x-test-user', '1')
      .send({ ...input, version: customer.version - 1 })
      .expect(409);
    assert.equal(
      stale.body.message,
      'Customer has changed. Reload before editing.',
    );
    assert.equal(writes, beforeConflict);
    const conflict = await request(server)
      .delete(path)
      .set('x-test-user', '1')
      .expect(409);
    assert.equal(conflict.body.message, 'Customer has linked orders.');
    assert.ok(customer);
    linked = false;
    await request(server).delete(path).set('x-test-user', '1').expect(204);
    assert.equal(customer, null);
    await request(server).delete(path).set('x-test-user', '1').expect(404);
  } finally {
    await app.close();
  }
});
