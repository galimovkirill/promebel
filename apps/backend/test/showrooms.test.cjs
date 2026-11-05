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
  const password = 'Showrooms-test-password-42';
  const users = [];
  let showroomId;
  let orderId;
  try {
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
    for (const paymentUrl of [
      'javascript:alert(1)',
      'https://user:password@example.test/pay',
      'https://example.test/' + 'a'.repeat(2048),
    ]) {
      await agents.admin
        .post('/api/v1/showrooms')
        .set('X-CSRF-Token', agents.admin.token)
        .send({
          code: `BAD-${suffix}`,
          name: 'Недопустимая ссылка',
          paymentUrl,
        })
        .expect(400);
    }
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
    assert.equal(created.body.paymentUrl, null);
    await request(server).get(`/api/v1/showrooms/${showroomId}`).expect(401);
    const read = await agents.designer
      .get(`/api/v1/showrooms/${showroomId}`)
      .expect(200);
    assert.equal(read.body.paymentUrl, null);
    for (const missing of [undefined, null]) {
      await agents.admin
        .post('/api/v1/orders')
        .set('X-CSRF-Token', agents.admin.token)
        .send({
          showroomId: missing,
          contractNumber: `Нет-салона-${suffix}`,
          productCost: '100000.00',
          prepayment: '100000.00',
          deliveryCost: '1000.00',
          assemblyCost: '5000.00',
        })
        .expect(400);
    }
    assert.ok(!('email' in created.body));

    const order = await agents.admin
      .post('/api/v1/orders')
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        showroomId,
        contractNumber: `Салон-${suffix}`,
        productCost: '100000.00',
        prepayment: '100000.00',
        deliveryCost: '1000.00',
        assemblyCost: '5000.00',
      })
      .expect(201);
    orderId = order.body.id;
    assert.deepEqual(order.body.showroom, {
      id: showroomId,
      code: created.body.code,
      name: 'Салон на Ленинском',
      address: 'Москва',
      isActive: true,
    });

    await agents.designer
      .patch(`/api/v1/showrooms/${showroomId}`)
      .set('X-CSRF-Token', agents.designer.token)
      .send({ version: 0, paymentUrl: 'https://example.test/forbidden' })
      .expect(403);
    const archived = await agents.admin
      .patch(`/api/v1/showrooms/${showroomId}`)
      .set('X-CSRF-Token', agents.admin.token)
      .send({ version: 0, isActive: false })
      .expect(200);
    assert.equal(archived.body.isActive, false);

    const contractId = order.body.contracts.find(
      (contract) => contract.kind === 'services',
    ).id;
    const pay = (method) =>
      agents.designer
        .post(`/api/v1/contracts/${contractId}/payments`)
        .set('X-CSRF-Token', agents.designer.token)
        .send({
          amount: '100.00',
          receivedAt: new Date().toISOString(),
          method,
        });
    const count = await prisma.contractPayment.count({ where: { contractId } });
    const missingUrl = await pay('QR-код').expect(400);
    assert.match(missingUrl.body.message, /У салона не указана ссылка/);
    assert.equal(
      await prisma.contractPayment.count({ where: { contractId } }),
      count,
    );
    await pay('Наличные').expect(201);
    const linked = await agents.admin
      .patch(`/api/v1/showrooms/${showroomId}`)
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        version: 1,
        paymentUrl: ' https://example.test/pay?showroom=1&bank=2 ',
      })
      .expect(200);
    assert.equal(
      linked.body.paymentUrl,
      'https://example.test/pay?showroom=1&bank=2',
    );
    assert.equal(
      (await agents.designer.get(`/api/v1/showrooms/${showroomId}`).expect(200))
        .body.paymentUrl,
      linked.body.paymentUrl,
    );
    await pay('QR-код').expect(201);
    await agents.admin
      .patch(`/api/v1/showrooms/${showroomId}`)
      .set('X-CSRF-Token', agents.admin.token)
      .send({ version: 1, paymentUrl: 'https://example.test/stale' })
      .expect(409);
    const cleared = await agents.admin
      .patch(`/api/v1/showrooms/${showroomId}`)
      .set('X-CSRF-Token', agents.admin.token)
      .send({ version: 2, paymentUrl: '  ' })
      .expect(200);
    assert.equal(cleared.body.paymentUrl, null);
    await pay('QR-код').expect(400);
    await prisma.order.update({
      where: { id: orderId },
      data: { showroomId: null },
    });
    const missingShowroom = await pay('QR-код').expect(400);
    assert.match(missingShowroom.body.message, /У заказа не указан салон/);

    await agents.admin
      .post('/api/v1/orders')
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        showroomId,
        contractNumber: `Архив-${suffix}`,
        productCost: '100000.00',
        prepayment: '100000.00',
        deliveryCost: '1000.00',
        assemblyCost: '5000.00',
      })
      .expect(400);
  } finally {
    if (orderId) await prisma.order.delete({ where: { id: orderId } });
    if (showroomId) await prisma.showroom.delete({ where: { id: showroomId } });
    if (users.length)
      await prisma.user.deleteMany({ where: { id: { in: users } } });
    await app.close();
  }
});
