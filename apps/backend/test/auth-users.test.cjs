const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { test } = require('node:test');
const request = require('supertest');
const { compare, hash } = require('bcryptjs');

require('../../../scripts/lib/database-approval.mjs').requireDatabaseApproval(
  'Authentication API tests write users and sessions in a dedicated test database.',
);
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl || !new URL(testUrl).pathname.endsWith('_test')) {
  throw new Error(
    'Set TEST_DATABASE_URL to a dedicated database with a name ending in _test.',
  );
}
process.env.DATABASE_URL = testUrl;
process.env.SESSION_SECRET = randomBytes(32).toString('hex');
process.env.APP_ORIGIN = 'http://localhost:5173';
process.env.NODE_ENV = 'test';
const { createApp } = require('../dist/create-app');
const { PrismaService } = require('../dist/prisma/prisma.service');

test('email/password authentication and admin-only user management', async (t) => {
  const app = await createApp({ silent: true });
  await app.init();
  const prisma = app.get(PrismaService);
  const server = app.getHttpServer();
  const suffix = randomBytes(6).toString('hex');
  const password = 'Correct-test-password-42';
  const adminEmail = `admin-${suffix}@example.test`;
  const designerEmail = `designer-${suffix}@example.test`;
  const newAdminEmail = `second-admin-${suffix}@example.test`;
  await prisma.user.create({
    data: {
      firstName: 'Администратор',
      lastName: 'Начальный',
      email: adminEmail,
      role: 'admin',
      passwordHash: await hash(password, 12),
    },
  });
  const admin = request.agent(server);
  const designer = request.agent(server);
  const anonymous = request.agent(server);
  let adminToken;
  let designerToken;
  let oldAdminCookie;
  try {
    await t.test(
      'anonymous requests cannot read users or identity; no registration endpoint',
      async () => {
        await anonymous.get('/api/v1/users').expect(401);
        await anonymous.get('/api/v1/auth/me').expect(401);
        const token = (await anonymous.get('/api/v1/auth/csrf').expect(200))
          .body.csrfToken;
        await anonymous
          .post('/api/v1/auth/register')
          .set('X-CSRF-Token', token)
          .send({ email: designerEmail, password })
          .expect(404);
        await anonymous
          .post('/api/v1/users')
          .set('X-CSRF-Token', token)
          .send({
            firstName: 'Нарушитель',
            lastName: 'Тестовый',
            email: designerEmail,
            password,
            role: 'admin',
          })
          .expect(401);
      },
    );
    await t.test(
      'wrong and unknown credentials have the same response',
      async () => {
        adminToken = (await admin.get('/api/v1/auth/csrf').expect(200)).body
          .csrfToken;
        const wrong = await admin
          .post('/api/v1/auth/login')
          .set('X-CSRF-Token', adminToken)
          .send({ email: adminEmail, password: 'wrong-password' })
          .expect(401);
        const missing = await admin
          .post('/api/v1/auth/login')
          .set('X-CSRF-Token', adminToken)
          .send({
            email: `missing-${suffix}@example.test`,
            password: 'wrong-password',
          })
          .expect(401);
        assert.deepEqual(wrong.body, missing.body);
      },
    );
    await t.test(
      'login rotates the session and returns safe public fields',
      async () => {
        const initialCookie = (await admin.get('/api/v1/auth/csrf')).headers[
          'set-cookie'
        ];
        const response = await admin
          .post('/api/v1/auth/login')
          .set('X-CSRF-Token', adminToken)
          .send({ email: `  ${adminEmail.toUpperCase()}  `, password })
          .expect(200);
        adminToken = response.body.csrfToken;
        oldAdminCookie = response.headers['set-cookie'];
        assert.notDeepEqual(initialCookie, oldAdminCookie);
        assert.ok(
          oldAdminCookie.some(
            (cookie) =>
              cookie.includes('HttpOnly') && cookie.includes('SameSite=Lax'),
          ),
        );
        assert.deepEqual(Object.keys(response.body.user).sort(), [
          'createdAt',
          'email',
          'firstName',
          'id',
          'lastName',
          'middleName',
          'name',
          'role',
        ]);
        assert.equal(typeof response.body.user.id, 'string');
        assert.equal(response.body.user.role, 'admin');
        await admin.get('/api/v1/auth/me').expect(200);
      },
    );
    await t.test(
      'mutations reject missing CSRF tokens and foreign origins',
      async () => {
        const input = {
          firstName: 'Дизайнер',
          lastName: 'Тестовый',
          email: designerEmail,
          password,
          role: 'designer',
        };
        await admin.post('/api/v1/users').send(input).expect(403);
        await admin
          .post('/api/v1/users')
          .set('X-CSRF-Token', adminToken)
          .set('Origin', 'https://other.example')
          .send(input)
          .expect(403);
      },
    );
    await t.test(
      'admin creates a designer; password is hashed and never returned',
      async () => {
        const response = await admin
          .post('/api/v1/users')
          .set('X-CSRF-Token', adminToken)
          .send({
            firstName: '  Новый  ',
            lastName: '  Дизайнер  ',
            middleName: '  Тестович  ',
            email: ` ${designerEmail.toUpperCase()} `,
            password,
            role: 'designer',
          })
          .expect(201);
        assert.equal(response.body.name, 'Дизайнер Новый Тестович');
        assert.equal(response.body.firstName, 'Новый');
        assert.equal(response.body.lastName, 'Дизайнер');
        assert.equal(response.body.middleName, 'Тестович');
        assert.equal(response.body.email, designerEmail);
        assert.equal(response.body.role, 'designer');
        assert.equal(response.body.passwordHash, undefined);
        assert.equal(response.body.password, undefined);
        const stored = await prisma.user.findUnique({
          where: { email: designerEmail },
        });
        assert.notEqual(stored.passwordHash, password);
        assert.ok(await compare(password, stored.passwordHash));
      },
    );
    await t.test(
      'new designer can log in immediately but cannot read or create users',
      async () => {
        designerToken = (await designer.get('/api/v1/auth/csrf').expect(200))
          .body.csrfToken;
        const response = await designer
          .post('/api/v1/auth/login')
          .set('X-CSRF-Token', designerToken)
          .send({ email: designerEmail, password })
          .expect(200);
        designerToken = response.body.csrfToken;
        assert.equal(response.body.user.role, 'designer');
        await designer.get('/api/v1/users').expect(403);
        await designer
          .post('/api/v1/users')
          .set('X-CSRF-Token', designerToken)
          .send({
            firstName: 'Повышенный',
            lastName: 'Доступ',
            email: newAdminEmail,
            password,
            role: 'admin',
          })
          .expect(403);
      },
    );
    await t.test(
      'administrator creates both new employee roles with hashed passwords',
      async () => {
        for (const role of ['senior_technologist', 'claims_manager']) {
          const email = `${role}-${suffix}@example.test`;
          const response = await admin
            .post('/api/v1/users')
            .set('X-CSRF-Token', adminToken)
            .send({
              firstName: 'Новый',
              lastName: 'Сотрудник',
              email,
              password,
              role,
            })
            .expect(201);
          assert.equal(response.body.role, role);
          assert.equal(response.body.passwordHash, undefined);
          const stored = await prisma.user.findUnique({ where: { email } });
          assert.equal(stored.role, role);
          assert.ok(await compare(password, stored.passwordHash));
          const list = await admin.get('/api/v1/users').expect(200);
          assert.ok(
            list.body.data.some(
              (user) => user.id === response.body.id && user.role === role,
            ),
          );
        }
      },
    );
    await t.test(
      'validation rejects unsupported roles, extra fields and invalid passwords',
      async () => {
        const input = {
          firstName: 'Новый',
          lastName: 'Пользователь',
          email: newAdminEmail,
          password,
          role: 'admin',
        };
        for (const changes of [
          { role: 'sales' },
          { password: 'short' },
          { password: '🔑'.repeat(30) },
          { firstName: '   ' },
          { lastName: '   ' },
          { name: 'Лишнее поле' },
          { email: 'not-an-email' },
          { passwordHash: 'forged' },
        ]) {
          await admin
            .post('/api/v1/users')
            .set('X-CSRF-Token', adminToken)
            .send({ ...input, ...changes })
            .expect(400);
        }
        await assert.rejects(
          prisma.user.updateMany({
            where: { email: designerEmail },
            data: { role: 'sales' },
          }),
        );
      },
    );
    await t.test(
      'duplicate normalized email is rejected; admin can also create admins',
      async () => {
        await admin
          .post('/api/v1/users')
          .set('X-CSRF-Token', adminToken)
          .send({
            firstName: 'Повторный',
            lastName: 'Пользователь',
            email: designerEmail.toUpperCase(),
            password,
            role: 'admin',
          })
          .expect(409);
        await admin
          .post('/api/v1/users')
          .set('X-CSRF-Token', adminToken)
          .send({
            firstName: 'Второй',
            lastName: 'Администратор',
            email: newAdminEmail,
            password,
            role: 'admin',
          })
          .expect(201);
        const second = request.agent(server);
        const token = (await second.get('/api/v1/auth/csrf').expect(200)).body
          .csrfToken;
        const result = await second
          .post('/api/v1/auth/login')
          .set('X-CSRF-Token', token)
          .send({ email: newAdminEmail, password })
          .expect(200);
        assert.equal(result.body.user.role, 'admin');
        await second.get('/api/v1/users').expect(200);
      },
    );
    await t.test(
      'users list is paginated and contains no password fields',
      async () => {
        const response = await admin
          .get('/api/v1/users?page=1&pageSize=1')
          .expect(200);
        assert.equal(response.body.data.length, 1);
        assert.ok(response.body.total >= 3);
        assert.equal(response.body.pageSize, 1);
        assert.deepEqual(Object.keys(response.body.data[0]).sort(), [
          'createdAt',
          'email',
          'firstName',
          'id',
          'lastName',
          'middleName',
          'name',
          'role',
        ]);
        await admin.get('/api/v1/users?pageSize=101').expect(400);
        await admin.get('/api/v1/users?page=0').expect(400);
      },
    );
    await t.test('login attempts are rate limited', async () => {
      await admin
        .post('/api/v1/auth/login')
        .set('X-CSRF-Token', adminToken)
        .send({ email: adminEmail, password })
        .expect(429);
    });
    await t.test(
      'logout invalidates persisted sessions and rejects replay',
      async () => {
        await admin
          .post('/api/v1/auth/logout')
          .set('X-CSRF-Token', adminToken)
          .expect(204);
        await admin.get('/api/v1/auth/me').expect(401);
        await request(server)
          .get('/api/v1/auth/me')
          .set(
            'Cookie',
            oldAdminCookie.map((cookie) => cookie.split(';')[0]),
          )
          .expect(401);
        await designer
          .post('/api/v1/auth/logout')
          .set('X-CSRF-Token', designerToken)
          .expect(204);
      },
    );
  } finally {
    await prisma.user.deleteMany({
      where: { email: { endsWith: `${suffix}@example.test` } },
    });
    await prisma.session.deleteMany({});
    await app.close();
  }
});
