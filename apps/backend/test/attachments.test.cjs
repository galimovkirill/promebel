const {
  createOrderAssignments,
  deleteOrderAssignments,
} = require('./helpers/order-assignments.cjs');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { existsSync, mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const request = require('supertest');
const { hash } = require('bcryptjs');

require('../../../scripts/lib/database-approval.mjs').requireDatabaseApproval(
  'Attachment API tests create and delete fixtures in a dedicated test database.',
);
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl || !new URL(testUrl).pathname.endsWith('_test'))
  throw new Error('Use a dedicated TEST_DATABASE_URL ending in _test.');
process.env.DATABASE_URL = testUrl;
process.env.SESSION_SECRET = randomBytes(32).toString('hex');
process.env.APP_ORIGIN = 'http://localhost:5173';
process.env.NODE_ENV = 'test';
const attachmentStorage = mkdtempSync(join(tmpdir(), 'promebel-attachments-'));
process.env.ATTACHMENT_STORAGE_DIR = attachmentStorage;

const { createApp } = require('../dist/create-app');
const { PrismaService } = require('../dist/prisma/prisma.service');

test('authenticated employees upload, list, rename and download order attachments', async () => {
  const app = await createApp({ silent: true });
  await app.init();
  const prisma = app.get(PrismaService);
  const server = app.getHttpServer();
  const suffix = randomBytes(6).toString('hex');
  let assignments;
  const password = 'Attachments-test-password-42';
  const agents = {};
  const users = {};
  let orderId;
  try {
    assignments = await createOrderAssignments(prisma, suffix);
    for (const role of ['admin', 'designer']) {
      users[role] = await prisma.user.create({
        data: {
          firstName: role,
          lastName: `Сотрудник-${suffix}`,
          email: `${role}-${suffix}@attachments.test`,
          role,
          passwordHash: await hash(password, 4),
        },
      });
      agents[role] = request.agent(server);
      const csrf = (await agents[role].get('/api/v1/auth/csrf')).body.csrfToken;
      const login = await agents[role]
        .post('/api/v1/auth/login')
        .set('X-CSRF-Token', csrf)
        .send({ email: users[role].email, password })
        .expect(200);
      agents[role].token = login.body.csrfToken;
    }

    const created = await agents.admin
      .post('/api/v1/orders')
      .set('X-CSRF-Token', agents.admin.token)
      .send({
        ...assignments,
        contractNumber: `Файлы-${suffix}`,
        productCost: '100000.00',
        prepayment: '50000.00',
        productType: 'cabinetFurniture',
        deliveryDateFrom: '2026-11-08',
        deliveryDateTo: '2026-11-15',
        deliveryCost: '1000.00',
        assemblyCost: '5000.00',
      })
      .expect(201);
    orderId = created.body.id;

    await request(server)
      .get(`/api/v1/orders/${orderId}/attachments`)
      .expect(401);
    await agents.designer
      .post(`/api/v1/orders/${orderId}/attachments`)
      .attach('file', Buffer.from('without csrf'), 'draft.txt')
      .expect(403);

    const uploaded = await agents.designer
      .post(`/api/v1/orders/${orderId}/attachments`)
      .set('X-CSRF-Token', agents.designer.token)
      .field('displayName', 'Утверждённый дизайн кухни')
      .attach('file', Buffer.from('attachment contents'), {
        filename: 'kitchen-final.psd',
        contentType: 'application/octet-stream',
      })
      .expect(201);
    assert.equal(uploaded.body.displayName, 'Утверждённый дизайн кухни');
    assert.equal(uploaded.body.originalName, 'kitchen-final.psd');
    assert.equal(uploaded.body.sizeBytes, '19');
    assert.deepEqual(uploaded.body.uploadedBy, {
      id: users.designer.id.toString(),
      name: `${users.designer.lastName} ${users.designer.firstName}`,
    });

    const stored = await prisma.orderAttachment.findUniqueOrThrow({
      where: { id: uploaded.body.id },
    });
    const storedPath = join(attachmentStorage, stored.storageReference);
    assert.equal(existsSync(storedPath), true);

    const listed = await agents.admin
      .get(`/api/v1/orders/${orderId}/attachments`)
      .expect(200);
    assert.equal(listed.body.length, 1);
    assert.equal(listed.body[0].id, uploaded.body.id);

    const renamed = await agents.designer
      .patch(`/api/v1/orders/${orderId}/attachments/${uploaded.body.id}`)
      .set('X-CSRF-Token', agents.designer.token)
      .send({ displayName: 'Финальный дизайн' })
      .expect(200);
    assert.equal(renamed.body.displayName, 'Финальный дизайн');

    const downloaded = await agents.admin
      .get(`/api/v1/orders/${orderId}/attachments/${uploaded.body.id}/content`)
      .buffer(true)
      .parse((response, callback) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      })
      .expect(200);
    assert.equal(downloaded.body.toString(), 'attachment contents');
    assert.match(downloaded.headers['content-disposition'], /attachment;/);

    await agents.admin
      .delete(`/api/v1/orders/${orderId}`)
      .set('X-CSRF-Token', agents.admin.token)
      .expect(204);
    orderId = undefined;
    assert.equal(existsSync(storedPath), false);
  } finally {
    if (orderId) await prisma.order.deleteMany({ where: { id: orderId } });
    await prisma.user.deleteMany({
      where: { email: { endsWith: `${suffix}@attachments.test` } },
    });
    await deleteOrderAssignments(prisma, assignments);
    await app.close();
    rmSync(attachmentStorage, { recursive: true, force: true });
  }
});
