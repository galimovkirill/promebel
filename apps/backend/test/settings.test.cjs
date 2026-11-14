const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { test } = require('node:test');
const request = require('supertest');
const { hash } = require('bcryptjs');

require('../../../scripts/lib/database-approval.mjs').requireDatabaseApproval(
  'Factory settings tests write fixtures in a dedicated test database.',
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

test('factory settings: singleton, admin permissions, precise percentages and concurrent updates', async (t) => {
  const app = await createApp({ silent: true });
  await app.init();
  const prisma = app.get(PrismaService);
  const server = app.getHttpServer();
  const path = '/api/v1/factory-settings';
  const suffix = randomBytes(6).toString('hex');
  const password = 'Settings-test-password-42';
  const users = [];
  const agents = {};
  const original = await prisma.factorySettings.findUniqueOrThrow({
    where: { id: 1 },
  });
  const input = {
    sellerLegalName: 'ООО «Новая мебель»',
    sellerDirectorName: 'Иванов Иван Иванович',
    prepaymentPercent: '70.25',
    installmentPrepaymentPercent: '50.10',
    assemblyPercent: '8.75',
    liftingPercent: '1.50',
    installmentMaxValue: '300000.00',
    version: original.version,
  };
  const update = (role, data) =>
    agents[role].patch(path).set('X-CSRF-Token', agents[role].token).send(data);
  try {
    for (const role of ['admin', 'designer']) {
      const user = await prisma.user.create({
        data: {
          firstName: role,
          lastName: 'Настройки',
          email: `${role}-${suffix}@settings.test`,
          role,
          passwordHash: await hash(password, 4),
        },
      });
      users.push(user.id);
      const agent = request.agent(server);
      const csrf = (await agent.get('/api/v1/auth/csrf')).body.csrfToken;
      const login = await agent
        .post('/api/v1/auth/login')
        .set('X-CSRF-Token', csrf)
        .send({ email: user.email, password })
        .expect(200);
      agent.token = login.body.csrfToken;
      agents[role] = agent;
    }

    await t.test(
      'migration seeds one unconfigured row; GET never creates data',
      async () => {
        assert.equal(await prisma.factorySettings.count(), 1);
        assert.equal(original.prepaymentPercent, null);
        assert.equal(original.sellerLegalName, 'ООО «НАИМЕНОВАНИЕ ПРОДАВЦА»');
        assert.equal(original.sellerDirectorName, 'ФИО РУКОВОДИТЕЛЯ');
        assert.equal(original.installmentPrepaymentPercent, null);
        assert.equal(original.assemblyPercent, null);
        assert.equal(original.liftingPercent.toFixed(2), '1.00');
        assert.equal(original.installmentMaxValue.toFixed(2), '0.00');
        assert.equal(original.version, 0);
        const read = (await agents.admin.get(path).expect(200)).body;
        assert.deepEqual(read, {
          sellerLegalName: 'ООО «НАИМЕНОВАНИЕ ПРОДАВЦА»',
          sellerDirectorName: 'ФИО РУКОВОДИТЕЛЯ',
          sellerInnKpp: null,
          sellerOgrn: null,
          sellerBik: null,
          sellerCorrespondentAccount: null,
          sellerSettlementAccount: null,
          sellerBankName: null,
          sellerLegalAddress: null,
          sellerPhoneNumbers: null,
          prepaymentPercent: null,
          installmentPrepaymentPercent: null,
          assemblyPercent: null,
          liftingPercent: '1.00',
          installmentMaxValue: '0.00',
          version: 0,
          updatedAt: original.updatedAt.toISOString(),
        });
        assert.deepEqual(
          await prisma.factorySettings.findUnique({ where: { id: 1 } }),
          original,
        );
      },
    );

    await t.test(
      'employees can read; anonymous, non-admin writes and invalid CSRF requests are rejected',
      async () => {
        await request(server).get(path).expect(401);
        const anonymous = request.agent(server);
        const csrf = (await anonymous.get('/api/v1/auth/csrf')).body.csrfToken;
        await anonymous
          .patch(path)
          .set('X-CSRF-Token', csrf)
          .send(input)
          .expect(401);
        await agents.admin.patch(path).send(input).expect(403);
        await agents.admin
          .patch(path)
          .set('X-CSRF-Token', agents.admin.token)
          .set('Origin', 'https://other.test')
          .send(input)
          .expect(403);
        for (const role of ['designer']) {
          assert.deepEqual(
            (await agents[role].get(path).expect(200)).body,
            (await agents.admin.get(path).expect(200)).body,
          );
          await update(role, input).expect(403);
        }
        assert.deepEqual(
          await prisma.factorySettings.findUnique({ where: { id: 1 } }),
          original,
        );
      },
    );

    await t.test(
      'invalid percentages and incomplete payloads leave every value unchanged',
      async () => {
        for (const field of ['sellerLegalName', 'sellerDirectorName']) {
          for (const invalid of [null, 10, '', ' ', 'x'.repeat(256)])
            await update('admin', { ...input, [field]: invalid }).expect(400);
        }
        for (const field of [
          'prepaymentPercent',
          'installmentPrepaymentPercent',
          'assemblyPercent',
          'liftingPercent',
        ]) {
          for (const invalid of [
            null,
            undefined,
            10,
            '',
            ' ',
            '-1',
            '100.01',
            '101',
            '999',
            '1.001',
            '1,5',
            '1e2',
            'NaN',
            'Infinity',
            '1000',
          ])
            await update('admin', { ...input, [field]: invalid }).expect(400);
        }
        for (const invalid of [undefined, null, -1, '0', 0.5, 2147483647])
          await update('admin', { ...input, version: invalid }).expect(400);
        for (const invalid of [
          null,
          undefined,
          300000,
          '',
          ' ',
          '-1',
          '1.001',
          '1,5',
          '1e2',
          'NaN',
          'Infinity',
          '10000000000',
        ])
          await update('admin', {
            ...input,
            installmentMaxValue: invalid,
          }).expect(400);
        await update('admin', { ...input, id: 2 }).expect(400);
        await update('admin', { ...input, unknown: true }).expect(400);
        assert.deepEqual(
          await prisma.factorySettings.findUnique({ where: { id: 1 } }),
          original,
        );
      },
    );

    await t.test(
      'decimal strings persist exactly, with 0 and 100 allowed',
      async () => {
        const updated = (await update('admin', input).expect(200)).body;
        assert.equal(updated.sellerLegalName, 'ООО «Новая мебель»');
        assert.equal(updated.sellerDirectorName, 'Иванов Иван Иванович');
        assert.equal(updated.prepaymentPercent, '70.25');
        assert.equal(updated.installmentPrepaymentPercent, '50.10');
        assert.equal(updated.assemblyPercent, '8.75');
        assert.equal(updated.liftingPercent, '1.50');
        assert.equal(updated.installmentMaxValue, '300000.00');
        assert.equal(updated.version, 1);
        assert.ok(
          new Date(updated.updatedAt) >= original.updatedAt,
          `Initial: ${original.updatedAt.toISOString()}, updated: ${updated.updatedAt}, server: ${new Date().toISOString()}`,
        );
        assert.deepEqual(
          (await agents.admin.get(path).expect(200)).body,
          updated,
        );
        const stored = await prisma.factorySettings.findUniqueOrThrow({
          where: { id: 1 },
        });
        assert.equal(stored.prepaymentPercent.toFixed(2), '70.25');
        assert.equal(stored.assemblyPercent.toFixed(2), '8.75');
        assert.equal(stored.liftingPercent.toFixed(2), '1.50');
        assert.equal(stored.installmentMaxValue.toFixed(2), '300000.00');
        const bounds = (
          await update('admin', {
            ...input,
            prepaymentPercent: ' 0 ',
            installmentPrepaymentPercent: '100.00',
            assemblyPercent: '0.01',
            liftingPercent: '100.00',
            installmentMaxValue: '9999999999.99',
            version: 1,
          }).expect(200)
        ).body;
        assert.equal(bounds.prepaymentPercent, '0.00');
        assert.equal(bounds.installmentPrepaymentPercent, '100.00');
        assert.equal(bounds.assemblyPercent, '0.01');
        assert.equal(bounds.liftingPercent, '100.00');
        assert.equal(bounds.installmentMaxValue, '9999999999.99');
      },
    );

    await t.test(
      'simultaneous saves accept only one complete version',
      async () => {
        const first = { ...input, version: 2 };
        const second = {
          ...input,
          prepaymentPercent: '80.15',
          assemblyPercent: '9.99',
          version: 2,
        };
        const responses = await Promise.all([
          update('admin', first),
          update('admin', second),
        ]);
        assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
        const accepted = responses.find((r) => r.status === 200).body;
        assert.equal(accepted.version, 3);
        assert.deepEqual(
          (await agents.admin.get(path).expect(200)).body,
          accepted,
        );
        await update('admin', first).expect(409);
        assert.deepEqual(
          (await agents.admin.get(path).expect(200)).body,
          accepted,
        );
        assert.equal(await prisma.factorySettings.count(), 1);
      },
    );

    await t.test(
      'SQL constraints prevent duplicate settings and out-of-range values',
      async () => {
        for (const sql of [
          'INSERT INTO factory_settings (id) VALUES (2)',
          'INSERT INTO factory_settings (id) VALUES (1)',
          'UPDATE factory_settings SET prepayment_percent = -0.01 WHERE id = 1',
          'UPDATE factory_settings SET installment_prepayment_percent = 100.01 WHERE id = 1',
          'UPDATE factory_settings SET assembly_percent = 101 WHERE id = 1',
          'UPDATE factory_settings SET lifting_percent = -0.01 WHERE id = 1',
          'UPDATE factory_settings SET installment_max_value = -0.01 WHERE id = 1',
          'UPDATE factory_settings SET version = -1 WHERE id = 1',
        ])
          await assert.rejects(prisma.$executeRawUnsafe(sql));
        assert.equal(await prisma.factorySettings.count(), 1);
        assert.equal(
          (await agents.admin.get(path).expect(200)).body.version,
          3,
        );
      },
    );
    await t.test(
      'seller details persist with optimistic versioning and preserve omitted values',
      async () => {
        const sellerPath = `${path}/seller`;
        const current = (await agents.admin.get(path).expect(200)).body;
        const payload = {
          sellerLegalName: current.sellerLegalName,
          sellerDirectorName: current.sellerDirectorName,
          sellerBik: ' 044525225 ',
          sellerOgrn: '1027700123456',
          version: current.version,
        };
        const saved = (
          await agents.admin
            .patch(sellerPath)
            .set('X-CSRF-Token', agents.admin.token)
            .send(payload)
            .expect(200)
        ).body;
        assert.equal(saved.sellerBik, '044525225');
        assert.equal(
          (await prisma.factorySettings.findUniqueOrThrow({ where: { id: 1 } }))
            .sellerOgrn,
          '1027700123456',
        );
        await agents.admin
          .patch(sellerPath)
          .set('X-CSRF-Token', agents.admin.token)
          .send(payload)
          .expect(409);
        const preserved = (
          await agents.admin
            .patch(sellerPath)
            .set('X-CSRF-Token', agents.admin.token)
            .send({
              sellerLegalName: saved.sellerLegalName,
              sellerDirectorName: saved.sellerDirectorName,
              version: saved.version,
              sellerOgrn: null,
            })
            .expect(200)
        ).body;
        assert.equal(preserved.sellerBik, '044525225');
        assert.equal(preserved.sellerOgrn, null);
      },
    );
  } finally {
    await prisma.factorySettings.update({
      where: { id: 1 },
      data: {
        sellerLegalName: original.sellerLegalName,
        sellerDirectorName: original.sellerDirectorName,
        sellerInnKpp: original.sellerInnKpp,
        sellerOgrn: original.sellerOgrn,
        sellerBik: original.sellerBik,
        sellerCorrespondentAccount: original.sellerCorrespondentAccount,
        sellerSettlementAccount: original.sellerSettlementAccount,
        sellerBankName: original.sellerBankName,
        sellerLegalAddress: original.sellerLegalAddress,
        sellerPhoneNumbers: original.sellerPhoneNumbers,
        prepaymentPercent: original.prepaymentPercent,
        installmentPrepaymentPercent: original.installmentPrepaymentPercent,
        assemblyPercent: original.assemblyPercent,
        liftingPercent: original.liftingPercent,
        installmentMaxValue: original.installmentMaxValue,
        version: original.version,
        updatedAt: original.updatedAt,
      },
    });
    for (const agent of Object.values(agents))
      await agent.post('/api/v1/auth/logout').set('X-CSRF-Token', agent.token);
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await app.close();
  }
});
