const {
  createOrderAssignments,
  deleteOrderAssignments,
} = require('./helpers/order-assignments.cjs');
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
  let assignments;
  const password = 'Blacklist-test-password-42';
  const userIds = [];
  const customerIds = [];
  const orderIds = [];
  const blacklistIds = [];
  try {
    assignments = await createOrderAssignments(prisma, suffix);
    const agents = {};
    for (const role of ['admin', 'designer']) {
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
    for (const role of ['designer']) {
      await agents[role].get('/api/v1/blacklist').expect(200);
      await agents[role].get('/api/v1/blacklist/order-options').expect(200);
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
        ...assignments,
        customerId: linkedCustomer.id,
        address: 'Москва, ул. Тестовая, д. 1',
        contractNumber: `ЧС-${suffix}-1`,
        productCost: '100000.00',
        prepayment: '100000.00',
        productType: 'cabinetFurniture',
        deliveryDateFrom: '2026-11-08',
        deliveryDateTo: '2026-11-15',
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
        ...assignments,
        customerId: linkedCustomer.id,
        contractNumber: `ЧС-${suffix}-blocked-link`,
        productCost: '100000.00',
        prepayment: '100000.00',
        productType: 'cabinetFurniture',
        deliveryDateFrom: '2026-11-08',
        deliveryDateTo: '2026-11-15',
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
        productType: 'cabinetFurniture',
        deliveryDateFrom: '2026-11-08',
        deliveryDateTo: '2026-11-15',
        deliveryCost: firstOrder.body.deliveryCost,
        assemblyCost: firstOrder.body.assemblyCost,
        liftingCost: firstOrder.body.liftingCost,
        version: firstOrder.body.version,
      })
      .expect(200);
    assert.equal(existingOrderEdit.body.address, 'Москва, ул. Тестовая, д. 2');

    const otherCustomerOrder = await agents.admin
      .post('/api/v1/orders')
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        ...assignments,
        contractNumber: `ЧС-${suffix}-other-customer`,
        productCost: '100000.00',
        prepayment: '100000.00',
        productType: 'cabinetFurniture',
        deliveryDateFrom: '2026-11-08',
        deliveryDateTo: '2026-11-15',
        deliveryCost: '1000.00',
        assemblyCost: '5000.00',
      })
      .expect(201);
    orderIds.push(otherCustomerOrder.body.id);
    await agents.admin
      .patch(`/api/v1/orders/${otherCustomerOrder.body.id}`)
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        customerId: linkedCustomer.id,
        contractNumber: otherCustomerOrder.body.number,
        hasFurniture: true,
        productCost: otherCustomerOrder.body.productCost,
        prepayment: otherCustomerOrder.body.prepayment,
        productType: 'cabinetFurniture',
        deliveryDateFrom: '2026-11-08',
        deliveryDateTo: '2026-11-15',
        deliveryCost: otherCustomerOrder.body.deliveryCost,
        assemblyCost: otherCustomerOrder.body.assemblyCost,
        liftingCost: otherCustomerOrder.body.liftingCost,
        version: otherCustomerOrder.body.version,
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
        ...assignments,
        customerId: phoneCustomer.id,
        contractNumber: `ЧС-${suffix}-blocked-phone`,
        productCost: '100000.00',
        prepayment: '100000.00',
        productType: 'cabinetFurniture',
        deliveryDateFrom: '2026-11-08',
        deliveryDateTo: '2026-11-15',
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
        ...assignments,
        customerId: phoneCustomer.id,
        contractNumber: `ЧС-${suffix}-unblocked`,
        productCost: '100000.00',
        prepayment: '100000.00',
        productType: 'cabinetFurniture',
        deliveryDateFrom: '2026-11-08',
        deliveryDateTo: '2026-11-15',
        deliveryCost: '1000.00',
        assemblyCost: '5000.00',
      })
      .expect(201);
    orderIds.push(unblockedOrder.body.id);
  } finally {
    await prisma.blacklistRequest.deleteMany({
      where: { createdById: { in: userIds } },
    });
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
    await deleteOrderAssignments(prisma, assignments);
    await app.close();
  }
});

test('employees submit requests; admin approval alone activates blacklist entries atomically', async () => {
  const app = await createApp({ silent: true });
  await app.init();
  const prisma = app.get(PrismaService);
  const server = app.getHttpServer();
  const suffix = randomBytes(6).toString('hex');
  let assignments;
  const users = [];
  const customerId = randomUUID();
  const agents = [];
  const base = '/api/v1/blacklist/requests';
  try {
    assignments = await createOrderAssignments(prisma, suffix);
    for (const [index, role] of [
      'admin',
      'admin',
      'designer',
      'designer',
    ].entries()) {
      const user = await prisma.user.create({
        data: {
          firstName: 'Тест',
          lastName: `Заявки-${index}`,
          email: `request-${index}-${suffix}@blacklist.test`,
          role,
          passwordHash: await hash('Request-password-42', 4),
        },
      });
      users.push(user);
      const agent = request.agent(server);
      const csrf = (await agent.get('/api/v1/auth/csrf')).body.csrfToken;
      const login = await agent
        .post('/api/v1/auth/login')
        .set('X-CSRF-Token', csrf)
        .send({ email: user.email, password: 'Request-password-42' })
        .expect(200);
      agent.token = login.body.csrfToken;
      agents.push(agent);
    }
    const [admin, otherAdmin, designer, otherDesigner] = agents;
    const post = (agent, path, body) =>
      agent.post(path).set('X-CSRF-Token', agent.token).send(body);
    await prisma.customer.create({
      data: {
        id: customerId,
        firstName: 'Иван',
        lastName: 'Проверяемый',
        phoneNumber: '+79991112244',
      },
    });
    const input = { customerId, reason: 'Проверка заявки сотрудника' };
    const pending = (await post(designer, base, input).expect(201)).body;
    assert.equal(pending.status, 'pending');
    assert.equal(pending.createdBy.id, users[2].id.toString());
    assert.equal(pending.reviewedBy, null);
    assert.equal(pending.entryId, null);
    assert.equal(
      await prisma.blacklistEntry.count({ where: { customerId } }),
      0,
    );
    assert.equal(
      (await designer.get(`${base}/summary`).expect(200)).body.pending,
      1,
    );
    assert.equal((await otherDesigner.get(base).expect(200)).body.total, 0);
    assert.equal(
      (await otherDesigner.get(`${base}/summary`).expect(200)).body.pending,
      0,
    );
    await otherDesigner.get(`${base}?createdById=${users[2].id}`).expect(400);
    await post(designer, `${base}/${pending.id}/approve`, {}).expect(403);
    await post(designer, `${base}/${pending.id}/reject`, {
      reason: 'Запрещено',
    }).expect(403);
    await post(admin, `${base}/${pending.id}/reject`, { reason: '  ' }).expect(
      400,
    );
    const createOrder = (expected) =>
      post(designer, '/api/v1/orders', {
        ...assignments,
        customerId,
        contractNumber: `ЗАЯВКА-${suffix}-${randomBytes(3).toString('hex')}`,
        productCost: '100000.00',
        prepayment: '100000.00',
        productType: 'cabinetFurniture',
        deliveryDateFrom: '2026-11-08',
        deliveryDateTo: '2026-11-15',
        deliveryCost: '1000.00',
        assemblyCost: '5000.00',
      }).expect(expected);
    await createOrder(201);
    // A real PostgreSQL transaction must undo the decision when entry creation fails.
    const transact = prisma.$transaction.bind(prisma);
    prisma.$transaction = (operation, options) =>
      transact(
        async (tx) =>
          operation(
            new Proxy(tx, {
              get(target, key) {
                if (key !== 'blacklistEntry') return target[key];
                return new Proxy(target.blacklistEntry, {
                  get(model, property) {
                    if (property === 'create')
                      return async () => {
                        throw new Error('Injected entry failure');
                      };
                    return model[property];
                  },
                });
              },
            }),
          ),
        options,
      );
    try {
      const {
        BlacklistService,
      } = require('../dist/modules/blacklist/blacklist.service');
      await assert.rejects(
        app
          .get(BlacklistService)
          .reviewRequest(pending.id, users[0].id.toString()),
        /Injected entry failure/,
      );
    } finally {
      prisma.$transaction = transact;
    }
    assert.equal(
      (
        await prisma.blacklistRequest.findUniqueOrThrow({
          where: { id: pending.id },
        })
      ).status,
      'pending',
    );
    assert.equal(
      await prisma.blacklistEntry.count({ where: { customerId } }),
      0,
    );

    const decisions = await Promise.all([
      post(admin, `${base}/${pending.id}/approve`, {}),
      post(otherAdmin, `${base}/${pending.id}/approve`, {}),
    ]);
    assert.deepEqual(decisions.map(({ status }) => status).sort(), [200, 409]);
    const approved = decisions.find(({ status }) => status === 200).body;
    assert.equal(approved.status, 'approved');
    assert.ok(approved.entryId);
    assert.equal(
      await prisma.blacklistEntry.count({ where: { customerId } }),
      1,
    );
    await post(admin, `${base}/${pending.id}/reject`, {
      reason: 'Повторное решение',
    }).expect(409);
    await createOrder(409);
    const matchingPhone = await prisma.customer.create({
      data: {
        id: randomUUID(),
        firstName: 'Другой',
        lastName: 'Клиент',
        phoneNumber: '+79991112244',
      },
    });
    await post(designer, '/api/v1/orders', {
      ...assignments,
      customerId: matchingPhone.id,
      contractNumber: `ЗАЯВКА-${suffix}-phone`,
      productCost: '100000.00',
      prepayment: '100000.00',
      productType: 'cabinetFurniture',
      deliveryDateFrom: '2026-11-08',
      deliveryDateTo: '2026-11-15',
      deliveryCost: '1000.00',
      assemblyCost: '5000.00',
    }).expect(409);
    await prisma.customer.delete({ where: { id: matchingPhone.id } });
    await admin
      .delete(`/api/v1/blacklist/${approved.entryId}`)
      .set('X-CSRF-Token', admin.token)
      .expect(204);
    const history = await prisma.blacklistRequest.findUniqueOrThrow({
      where: { id: pending.id },
    });
    assert.equal(history.status, 'approved');
    assert.equal(history.entryId, null);
    assert.ok(history.reviewedAt);
    await createOrder(201);

    const rejected = (await post(designer, base, input).expect(201)).body;
    const rejection = (
      await post(admin, `${base}/${rejected.id}/reject`, {
        reason: '  Недостаточно оснований  ',
      }).expect(200)
    ).body;
    assert.equal(rejection.status, 'rejected');
    assert.equal(rejection.rejectionReason, 'Недостаточно оснований');
    await post(admin, `${base}/${rejected.id}/approve`, {}).expect(409);
    await createOrder(201);
    const own = (await designer.get(`${base}?status=rejected`).expect(200))
      .body;
    assert.deepEqual(
      own.data.map(({ id }) => id),
      [rejected.id],
    );
    await post(admin, `${base}/${randomUUID()}/approve`, {}).expect(404);
    await post(admin, `${base}/not-a-uuid/approve`, {}).expect(404);
    // Direct admin additions keep their response shape and create an approved audit record.
    const direct = (
      await post(admin, '/api/v1/blacklist', {
        lastName: 'Прямое',
        firstName: 'Добавление',
        phoneNumber: '+79991112245',
        reason: 'Решение администратора',
      }).expect(201)
    ).body;
    const audit = await prisma.blacklistRequest.findUniqueOrThrow({
      where: { entryId: direct.id },
    });
    assert.equal(audit.status, 'approved');
    assert.equal(audit.reviewedById, users[0].id);
    assert.equal(audit.createdById, users[0].id);
  } finally {
    const userIds = users.map(({ id }) => id);
    await prisma.blacklistRequest.deleteMany({
      where: { createdById: { in: userIds } },
    });
    await prisma.blacklistEntry.deleteMany({
      where: { createdById: { in: userIds } },
    });
    await prisma.order.deleteMany({ where: { customerId } });
    await prisma.customer.deleteMany({ where: { id: customerId } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await deleteOrderAssignments(prisma, assignments);
    await app.close();
  }
});
