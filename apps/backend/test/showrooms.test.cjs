const {
  createOrderAssignments,
  deleteOrderAssignments,
} = require('./helpers/order-assignments.cjs');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { test } = require('node:test');
const request = require('supertest');
const { hash } = require('bcryptjs');

require('../../../scripts/lib/database-approval.mjs').requireDatabaseApproval(
  'Showroom API tests create, update and link fixtures in a dedicated test database.',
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

test('showroom reads are authenticated and management is admin-only', async () => {
  const app = await createApp({ silent: true });
  await app.init();
  const prisma = app.get(PrismaService);
  const server = app.getHttpServer();
  const suffix = randomBytes(6).toString('hex');
  let assignments;
  const password = 'Showrooms-test-password-42';
  const users = [];
  let showroomId;
  let orderId;
  try {
    assignments = await createOrderAssignments(prisma, suffix);
    const agents = {};
    for (const role of ['admin', 'designer']) {
      const user = await prisma.user.create({
        data: {
          firstName: role,
          lastName: `Сотрудник-${suffix}`,
          email: `${role}-${suffix}@showrooms.test`,
          role,
          passwordHash: await hash(password, 4),
        },
      });
      users.push(user.id);
      agents[role] = request.agent(server);
      const csrf = (await agents[role].get('/api/v1/auth/csrf')).body.csrfToken;
      const login = await agents[role]
        .post('/api/v1/auth/login')
        .set('X-CSRF-Token', csrf)
        .send({ email: user.email, password })
        .expect(200);
      agents[role].token = login.body.csrfToken;
      agents[role].user = user;
    }

    await request(server).get('/api/v1/showrooms').expect(401);
    await agents.designer.get('/api/v1/showrooms').expect(200);
    await agents.designer
      .post('/api/v1/showrooms')
      .set('X-CSRF-Token', agents.designer.token)
      .send({ code: `DENIED-${suffix}`, name: 'Недоступный салон' })
      .expect(403);

    const created = await agents.admin
      .post('/api/v1/showrooms')
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        code: ` msk-${suffix} `,
        name: ' Салон на Ленинском ',
        address: ' Москва ',
        phoneNumber: ' +7 495 000-00-00 ',
      })
      .expect(201);
    showroomId = created.body.id;
    assert.equal(created.body.code, `MSK-${suffix.toUpperCase()}`);
    assert.equal(created.body.name, 'Салон на Ленинском');
    assert.equal(created.body.address, 'Москва');
    assert.equal(created.body.phoneNumber, '+74950000000');
    assert.ok(!('email' in created.body));

    const order = await agents.admin
      .post('/api/v1/orders')
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        customerId: assignments.customerId,
        showroomId,
        contractNumber: `Салон-${suffix}`,
        productCost: '100000.00',
        prepayment: '100000.00',
        productType: 'cabinetFurniture',
        deliveryDateFrom: '2026-11-08',
        deliveryDateTo: '2026-11-15',
        deliveryCost: '1000.00',
        assemblyCost: '5000.00',
      })
      .expect(201);
    orderId = order.body.id;
    assert.deepEqual(order.body.showroom, {
      id: showroomId,
      code: created.body.code,
      name: 'Салон на Ленинском',
      isActive: true,
    });

    await agents.designer
      .patch(`/api/v1/showrooms/${showroomId}`)
      .set('X-CSRF-Token', agents.designer.token)
      .send({ version: 0, name: 'Недоступное изменение' })
      .expect(403);
    const archived = await agents.admin
      .patch(`/api/v1/showrooms/${showroomId}`)
      .set('X-CSRF-Token', agents.admin.token)
      .send({ version: 0, isActive: false })
      .expect(200);
    assert.equal(archived.body.isActive, false);

    await agents.admin
      .post('/api/v1/orders')
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        customerId: assignments.customerId,
        showroomId,
        contractNumber: `Архив-${suffix}`,
        productCost: '100000.00',
        prepayment: '100000.00',
        productType: 'cabinetFurniture',
        deliveryDateFrom: '2026-11-08',
        deliveryDateTo: '2026-11-15',
        deliveryCost: '1000.00',
        assemblyCost: '5000.00',
      })
      .expect(400);
    const edit = {
      contractNumber: order.body.number,
      productCost: '100000.00',
      prepayment: '100000.00',
      productType: 'cabinetFurniture',
      deliveryDateFrom: '2026-11-08',
      deliveryDateTo: '2026-11-15',
      deliveryCost: '1000.00',
      assemblyCost: '5000.00',
      version: 0,
    };
    const retained = await agents.designer
      .patch(`/api/v1/orders/${orderId}`)
      .set('X-CSRF-Token', agents.designer.token)
      .send(edit)
      .expect(200);
    assert.equal(retained.body.showroom.id, showroomId);
    assert.equal(retained.body.showroom.isActive, false);
    const unchanged = await agents.designer
      .patch(`/api/v1/orders/${orderId}`)
      .set('X-CSRF-Token', agents.designer.token)
      .send({ ...edit, showroomId, version: 1 })
      .expect(200);
    assert.equal(unchanged.body.showroom.id, showroomId);
    const reassigned = await agents.designer
      .patch(`/api/v1/orders/${orderId}`)
      .set('X-CSRF-Token', agents.designer.token)
      .send({ ...edit, showroomId: assignments.showroomId, version: 2 })
      .expect(200);
    assert.equal(reassigned.body.showroom.id, assignments.showroomId);
    await agents.designer
      .patch(`/api/v1/orders/${orderId}`)
      .set('X-CSRF-Token', agents.designer.token)
      .send({ ...edit, showroomId, version: 3 })
      .expect(400);
  } finally {
    if (orderId) await prisma.order.delete({ where: { id: orderId } });
    if (showroomId) await prisma.showroom.delete({ where: { id: showroomId } });
    if (users.length)
      await prisma.user.deleteMany({ where: { id: { in: users } } });
    await deleteOrderAssignments(prisma, assignments);
    await app.close();
  }
});
