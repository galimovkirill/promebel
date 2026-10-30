const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { test } = require('node:test');
const request = require('supertest');
const { hash } = require('bcryptjs');

require('../../../scripts/lib/database-approval.mjs').requireDatabaseApproval(
  'Blacklist API tests create blacklist, customer and order fixtures in a dedicated test database.',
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

test('administrators manage blacklist entries and blocked customers cannot create orders', async () => {
  const app = await createApp({ silent: true });
  await app.init();
  const prisma = app.get(PrismaService);
  const server = app.getHttpServer();
  const suffix = randomBytes(6).toString('hex');
  const password = 'Blacklist-test-password-42';
  const userIds = [];
  const customerIds = [];
  const orderIds = [];
  const blacklistIds = [];
  try {
    const agents = {};
    for (const role of [
      'admin',
      'designer',
      'technologist',
      'senior_technologist',
      'claims_manager',
    ]) {
      const user = await prisma.user.create({
        data: {
          firstName: role,
          lastName: `Сотрудник-${suffix}`,
          email: `${role}-${suffix}@blacklist.test`,
          role,
          passwordHash: await hash(password, 4),
        },
      });
      userIds.push(user.id);
      agents[role] = request.agent(server);
      const csrf = (await agents[role].get('/api/v1/auth/csrf')).body.csrfToken;
      const login = await agents[role]
        .post('/api/v1/auth/login')
        .set('X-CSRF-Token', csrf)
        .send({ email: user.email, password })
        .expect(200);
      agents[role].token = login.body.csrfToken;
    }

    await request(server).get('/api/v1/blacklist').expect(401);
    for (const role of [
      'designer',
      'technologist',
      'senior_technologist',
      'claims_manager',
    ]) {
      await agents[role].get('/api/v1/blacklist').expect(403);
      await agents[role].get('/api/v1/blacklist/order-options').expect(403);
      await agents[role]
        .post('/api/v1/blacklist')
        .set('X-CSRF-Token', agents[role].token)
        .send({
          lastName: 'Запрещено',
          firstName: 'Сотруднику',
          phoneNumber: '+79990000000',
          reason: 'Проверка прав',
        })
        .expect(403);
      await agents[role]
        .patch(`/api/v1/blacklist/${randomUUID()}`)
        .set('X-CSRF-Token', agents[role].token)
        .send({
          lastName: 'Запрещено',
          firstName: 'Сотруднику',
          middleName: null,
          phoneNumber: '+79990000000',
          reason: 'Проверка прав',
        })
        .expect(403);
      await agents[role]
        .delete(`/api/v1/blacklist/${randomUUID()}`)
        .set('X-CSRF-Token', agents[role].token)
        .expect(403);
    }
    await agents.admin.get('/api/v1/blacklist').expect(200);

    const linkedCustomer = await prisma.customer.create({
      data: {
        id: randomUUID(),
        firstName: 'Анна',
        lastName: 'Иванова',
        middleName: 'Сергеевна',
        phoneNumber: '+79991234567',
      },
    });
    customerIds.push(linkedCustomer.id);
    const firstOrder = await agents.admin
      .post('/api/v1/orders')
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        customerId: linkedCustomer.id,
        address: 'Москва, ул. Тестовая, д. 1',
        contractNumber: `ЧС-${suffix}-1`,
        productCost: '100000.00',
        prepayment: '100000.00',
        deliveryCost: '1000.00',
        assemblyCost: '5000.00',
      })
      .expect(201);
    orderIds.push(firstOrder.body.id);

    const linkedEntry = await agents.admin
      .post('/api/v1/blacklist')
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        customerId: linkedCustomer.id,
        orderId: firstOrder.body.id,
        reason: ' Нарушение условий договора ',
      })
      .expect(201);
    blacklistIds.push(linkedEntry.body.id);
    assert.equal(linkedEntry.body.fullName, 'Иванова Анна Сергеевна');
    assert.equal(linkedEntry.body.lastName, 'Иванова');
    assert.equal(linkedEntry.body.firstName, 'Анна');
    assert.equal(linkedEntry.body.middleName, 'Сергеевна');
    assert.equal(linkedEntry.body.phoneNumber, '+79991234567');
    assert.equal(linkedEntry.body.address, 'Москва, ул. Тестовая, д. 1');
    assert.equal(linkedEntry.body.orderNumber, `ЧС-${suffix}-1`);
    assert.equal(linkedEntry.body.reason, 'Нарушение условий договора');

    const orderOptions = await agents.admin
      .get('/api/v1/blacklist/order-options')
      .expect(200);
    assert.ok(orderOptions.body.data.includes(`ЧС-${suffix}-1`));

    const blockedByLink = await agents.admin
      .post('/api/v1/orders')
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        customerId: linkedCustomer.id,
        contractNumber: `ЧС-${suffix}-blocked-link`,
        productCost: '100000.00',
        prepayment: '100000.00',
        deliveryCost: '1000.00',
        assemblyCost: '5000.00',
      })
      .expect(409);
    assert.deepEqual(blockedByLink.body, {
      statusCode: 409,
      message: 'Customer is blacklisted.',
    });

    const existingOrderEdit = await agents.admin
      .patch(`/api/v1/orders/${firstOrder.body.id}`)
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        customerId: linkedCustomer.id,
        address: 'Москва, ул. Тестовая, д. 2',
        contractNumber: firstOrder.body.number,
        hasFurniture: true,
        productCost: firstOrder.body.productCost,
        prepayment: firstOrder.body.prepayment,
        deliveryCost: firstOrder.body.deliveryCost,
        assemblyCost: firstOrder.body.assemblyCost,
        liftingCost: firstOrder.body.liftingCost,
        version: firstOrder.body.version,
      })
      .expect(200);
    assert.equal(existingOrderEdit.body.address, 'Москва, ул. Тестовая, д. 2');

    const unassignedOrder = await agents.admin
      .post('/api/v1/orders')
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        contractNumber: `ЧС-${suffix}-unassigned`,
        productCost: '100000.00',
        prepayment: '100000.00',
        deliveryCost: '1000.00',
        assemblyCost: '5000.00',
      })
      .expect(201);
    orderIds.push(unassignedOrder.body.id);
    await agents.admin
      .patch(`/api/v1/orders/${unassignedOrder.body.id}`)
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        customerId: linkedCustomer.id,
        contractNumber: unassignedOrder.body.number,
        hasFurniture: true,
        productCost: unassignedOrder.body.productCost,
        prepayment: unassignedOrder.body.prepayment,
        deliveryCost: unassignedOrder.body.deliveryCost,
        assemblyCost: unassignedOrder.body.assemblyCost,
        liftingCost: unassignedOrder.body.liftingCost,
        version: unassignedOrder.body.version,
      })
      .expect(409);

    await agents.admin
      .post('/api/v1/blacklist')
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        lastName: 'Безтелефонова',
        firstName: 'Мария',
        reason: 'Проверка обязательного телефона',
      })
      .expect(400);

    const manualEntry = await agents.admin
      .post('/api/v1/blacklist')
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        lastName: 'Петров',
        firstName: 'Пётр',
        middleName: 'Петрович',
        phoneNumber: '8 900 111-22-33',
        reason: 'Попытка мошенничества',
      })
      .expect(201);
    blacklistIds.push(manualEntry.body.id);
    assert.equal(manualEntry.body.fullName, 'Петров Пётр Петрович');
    assert.equal(manualEntry.body.phoneNumber, '+79001112233');
    assert.equal(manualEntry.body.address, null);
    assert.equal(manualEntry.body.orderNumber, null);
    const phoneCustomer = await prisma.customer.create({
      data: {
        id: randomUUID(),
        firstName: 'Пётр',
        lastName: 'Петров',
        phoneNumber: '+79001112233',
      },
    });
    customerIds.push(phoneCustomer.id);

    await agents.admin
      .post('/api/v1/orders')
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        customerId: phoneCustomer.id,
        contractNumber: `ЧС-${suffix}-blocked-phone`,
        productCost: '100000.00',
        prepayment: '100000.00',
        deliveryCost: '1000.00',
        assemblyCost: '5000.00',
      })
      .expect(409);

    const filtered = await agents.admin
      .get('/api/v1/blacklist')
      .query({ phone: '900' })
      .expect(200);
    assert.equal(filtered.body.total, 1);
    assert.equal(filtered.body.data[0].id, manualEntry.body.id);

    const updateInput = {
      lastName: 'Петрова',
      firstName: 'Полина',
      middleName: null,
      phoneNumber: '8 900 111-22-33',
      reason: ' Повторное нарушение условий ',
    };
    const updatedEntry = await agents.admin
      .patch(`/api/v1/blacklist/${manualEntry.body.id}`)
      .set('X-CSRF-Token', agents.admin.token)
      .send(updateInput)
      .expect(200);
    assert.equal(updatedEntry.body.fullName, 'Петрова Полина');
    assert.equal(updatedEntry.body.phoneNumber, '+79001112233');
    assert.equal(updatedEntry.body.reason, 'Повторное нарушение условий');
    assert.equal(updatedEntry.body.address, null);
    assert.equal(updatedEntry.body.orderNumber, null);
    assert.deepEqual(updatedEntry.body.createdBy, manualEntry.body.createdBy);
    assert.equal(updatedEntry.body.createdAt, manualEntry.body.createdAt);

    await agents.admin
      .patch('/api/v1/blacklist/not-a-uuid')
      .set('X-CSRF-Token', agents.admin.token)
      .send(updateInput)
      .expect(404);
    await agents.admin
      .delete(`/api/v1/blacklist/${randomUUID()}`)
      .set('X-CSRF-Token', agents.admin.token)
      .expect(404);
    await agents.admin
      .delete(`/api/v1/blacklist/${manualEntry.body.id}`)
      .set('X-CSRF-Token', agents.admin.token)
      .expect(204);

    const unblockedOrder = await agents.admin
      .post('/api/v1/orders')
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        customerId: phoneCustomer.id,
        contractNumber: `ЧС-${suffix}-unblocked`,
        productCost: '100000.00',
        prepayment: '100000.00',
        deliveryCost: '1000.00',
        assemblyCost: '5000.00',
      })
      .expect(201);
    orderIds.push(unblockedOrder.body.id);
  } finally {
    if (blacklistIds.length)
      await prisma.blacklistEntry.deleteMany({
        where: { id: { in: blacklistIds } },
      });
    if (orderIds.length)
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    if (customerIds.length)
      await prisma.customer.deleteMany({ where: { id: { in: customerIds } } });
    if (userIds.length)
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  }
});
