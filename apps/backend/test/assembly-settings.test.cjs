const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const request = require('supertest');
const { configureApi } = require('../dist/create-app');
const {
  SettingsController,
} = require('../dist/modules/settings/settings.controller');
const {
  SettingsService,
} = require('../dist/modules/settings/settings.service');
const {
  SessionGuard,
  RolesGuard,
} = require('../dist/modules/auth/session.guard');
const { PrismaService } = require('../dist/prisma/prisma.service');
const { Prisma } = require('../dist/generated/prisma/client');

// Real controller, service and guards; all reads use an in-memory substitute.
test('all employees read factory settings; only admins edit them', async () => {
  const roles = ['admin', 'designer'];
  let settings = {
    sellerLegalName: 'ООО «Новая мебель»',
    sellerDirectorName: 'Иванов Иван Иванович',
    prepaymentPercent: new Prisma.Decimal('70.25'),
    installmentPrepaymentPercent: new Prisma.Decimal('50.00'),
    assemblyPercent: new Prisma.Decimal('8.75'),
    liftingPercent: new Prisma.Decimal('1.00'),
    installmentMaxValue: new Prisma.Decimal('300000.00'),
    version: 0,
    updatedAt: new Date('2026-10-10T00:00:00.000Z'),
  };
  let reads = 0;
  let writes = 0;
  const publicSettings = () => ({
    sellerLegalName: settings.sellerLegalName,
    sellerDirectorName: settings.sellerDirectorName,
    sellerInnKpp: settings.sellerInnKpp ?? null,
    sellerOgrn: settings.sellerOgrn ?? null,
    sellerBik: settings.sellerBik ?? null,
    sellerCorrespondentAccount: settings.sellerCorrespondentAccount ?? null,
    sellerSettlementAccount: settings.sellerSettlementAccount ?? null,
    sellerBankName: settings.sellerBankName ?? null,
    sellerLegalAddress: settings.sellerLegalAddress ?? null,
    sellerPhoneNumbers: settings.sellerPhoneNumbers ?? null,
    prepaymentPercent: settings.prepaymentPercent?.toFixed(2) ?? null,
    installmentPrepaymentPercent:
      settings.installmentPrepaymentPercent?.toFixed(2) ?? null,
    assemblyPercent: settings.assemblyPercent?.toFixed(2) ?? null,
    liftingPercent: settings.liftingPercent.toFixed(2),
    installmentMaxValue: settings.installmentMaxValue.toFixed(2),
    version: settings.version,
    updatedAt: settings.updatedAt.toISOString(),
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
    factorySettings: {
      findUnique: async (query) => {
        assert.deepEqual(query.where, { id: 1 });
        reads++;
        if (query.select) {
          if (query.select.assemblyPercent)
            return settings && { assemblyPercent: settings.assemblyPercent };
          assert.deepEqual(query.select, { liftingPercent: true });
          return settings && { liftingPercent: settings.liftingPercent };
        }
        return settings;
      },
      update: async ({ where, data }) => {
        assert.equal(where.id, 1);
        if (where.version !== settings.version)
          throw new Prisma.PrismaClientKnownRequestError('Stale settings.', {
            code: 'P2025',
            clientVersion: 'test',
          });
        writes++;
        const decimals = [
          'prepaymentPercent',
          'installmentPrepaymentPercent',
          'assemblyPercent',
          'liftingPercent',
          'installmentMaxValue',
        ];
        settings = {
          ...settings,
          ...Object.fromEntries(
            Object.entries(data)
              .filter(([key]) => key !== 'version')
              .map(([key, value]) => [
                key,
                decimals.includes(key) ? new Prisma.Decimal(value) : value,
              ]),
          ),
          version: settings.version + data.version.increment,
          updatedAt: new Date('2026-10-10T01:00:00.000Z'),
        };
        return settings;
      },
    },
  };
  class TestModule {}
  Module({
    controllers: [SettingsController],
    providers: [
      SettingsService,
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
    const path = '/api/v1/factory-settings/assembly-percent';
    const fullPath = '/api/v1/factory-settings';
    const liftingPath = '/api/v1/factory-settings/lifting-percent';
    const input = {
      sellerLegalName: 'ООО «Мебель для дома»',
      sellerDirectorName: 'Петров Пётр Петрович',
      prepaymentPercent: '75.00',
      installmentPrepaymentPercent: '55.00',
      assemblyPercent: '9.25',
      liftingPercent: '1.50',
      installmentMaxValue: '300000.00',
      version: 0,
    };
    await request(server).get(path).expect(401);
    await request(server).get(fullPath).expect(401);
    await request(server).get(liftingPath).expect(401);
    await request(server).get(fullPath).set('x-test-user', '999').expect(401);
    await request(server).patch(fullPath).send(input).expect(401);
    assert.equal(reads, 0);
    assert.equal(writes, 0);
    for (let index = 0; index < roles.length; index++) {
      const before = reads;
      const result = await request(server)
        .get(path)
        .set('x-test-user', String(index + 1))
        .expect(200);
      assert.deepEqual(result.body, { assemblyPercent: '8.75' });
      const lifting = await request(server)
        .get(liftingPath)
        .set('x-test-user', String(index + 1))
        .expect(200);
      assert.deepEqual(lifting.body, { liftingPercent: '1.00' });
      const full = await request(server)
        .get(fullPath)
        .set('x-test-user', String(index + 1))
        .expect(200);
      assert.deepEqual(full.body, publicSettings());
      assert.equal(reads, before + 3);
      if (index > 0) {
        await request(server)
          .patch(fullPath)
          .set('x-test-user', String(index + 1))
          .send(input)
          .expect(403);
      }
      await request(server)
        .patch(path)
        .set('x-test-user', String(index + 1))
        .send({ assemblyPercent: '100' })
        .expect(404);
      assert.equal(writes, 0);
    }
    const updated = await request(server)
      .patch(fullPath)
      .set('x-test-user', '1')
      .send(input)
      .expect(200);
    assert.deepEqual(updated.body, {
      ...publicSettings(),
      ...input,
      version: 1,
      updatedAt: '2026-10-10T01:00:00.000Z',
    });
    assert.equal(writes, 1);
    for (let index = 0; index < roles.length; index++) {
      assert.deepEqual(
        (
          await request(server)
            .get(fullPath)
            .set('x-test-user', String(index + 1))
            .expect(200)
        ).body,
        updated.body,
      );
      assert.deepEqual(
        (
          await request(server)
            .get(path)
            .set('x-test-user', String(index + 1))
            .expect(200)
        ).body,
        { assemblyPercent: '9.25' },
      );
      assert.deepEqual(
        (
          await request(server)
            .get(liftingPath)
            .set('x-test-user', String(index + 1))
            .expect(200)
        ).body,
        { liftingPercent: '1.50' },
      );
    }
    settings = {
      ...settings,
      prepaymentPercent: null,
      installmentPrepaymentPercent: null,
      assemblyPercent: null,
    };
    const empty = await request(server)
      .get(path)
      .set('x-test-user', '2')
      .expect(200);
    assert.deepEqual(empty.body, { assemblyPercent: null });
    assert.deepEqual(
      (await request(server).get(fullPath).set('x-test-user', '2').expect(200))
        .body,
      publicSettings(),
    );
    const sellerPath = '/api/v1/factory-settings/seller';
    const sellerInput = {
      sellerLegalName: 'ООО «Реквизиты договора»',
      sellerDirectorName: 'Сидоров Сидор Сидорович',
      version: settings.version,
    };
    await request(server).patch(sellerPath).send(sellerInput).expect(401);
    await request(server)
      .patch(sellerPath)
      .set('x-test-user', '999')
      .send(sellerInput)
      .expect(401);
    await request(server)
      .patch(sellerPath)
      .set('x-test-user', '2')
      .send(sellerInput)
      .expect(403);
    for (const field of ['sellerLegalName', 'sellerDirectorName']) {
      for (const invalid of [undefined, null, '', ' ', 'x'.repeat(256)]) {
        await request(server)
          .patch(sellerPath)
          .set('x-test-user', '1')
          .send({ ...sellerInput, [field]: invalid })
          .expect(400);
      }
    }
    await request(server)
      .patch(sellerPath)
      .set('x-test-user', '1')
      .send({ ...sellerInput, assemblyPercent: '10' })
      .expect(400);
    const beforeSeller = publicSettings();
    const sellerResult = (
      await request(server)
        .patch(sellerPath)
        .set('x-test-user', '1')
        .send(sellerInput)
        .expect(200)
    ).body;
    assert.equal(sellerResult.prepaymentPercent, null);
    assert.equal(sellerResult.installmentPrepaymentPercent, null);
    assert.equal(sellerResult.assemblyPercent, null);
    assert.equal(sellerResult.liftingPercent, beforeSeller.liftingPercent);
    assert.equal(
      sellerResult.installmentMaxValue,
      beforeSeller.installmentMaxValue,
    );
    assert.equal(sellerResult.sellerLegalName, sellerInput.sellerLegalName);
    assert.equal(sellerResult.version, beforeSeller.version + 1);
    await request(server)
      .patch(sellerPath)
      .set('x-test-user', '1')
      .send(sellerInput)
      .expect(409);
    const calculationInput = {
      prepaymentPercent: input.prepaymentPercent,
      installmentPrepaymentPercent: input.installmentPrepaymentPercent,
      assemblyPercent: input.assemblyPercent,
      liftingPercent: input.liftingPercent,
      installmentMaxValue: input.installmentMaxValue,
    };
    await request(server)
      .patch(fullPath)
      .set('x-test-user', '1')
      .send({ ...calculationInput, version: settings.version })
      .expect(200);
    assert.equal(settings.sellerLegalName, sellerInput.sellerLegalName);
    assert.equal(settings.sellerDirectorName, sellerInput.sellerDirectorName);
    for (const field of ['sellerLegalName', 'sellerDirectorName']) {
      await request(server)
        .patch(fullPath)
        .set('x-test-user', '1')
        .send({ ...calculationInput, [field]: null, version: settings.version })
        .expect(400);
    }
    for (const field of [
      'sellerBik',
      'sellerOgrn',
      'sellerInnKpp',
      'sellerBankName',
      'sellerCorrespondentAccount',
      'sellerSettlementAccount',
      'sellerLegalAddress',
      'sellerPhoneNumbers',
    ]) {
      await request(server)
        .patch(sellerPath)
        .set('x-test-user', '1')
        .send({ ...sellerInput, version: settings.version, [field]: 123 })
        .expect(400);
      await request(server)
        .patch(sellerPath)
        .set('x-test-user', '1')
        .send({
          ...sellerInput,
          version: settings.version,
          [field]: 'x'.repeat(field === 'sellerLegalAddress' ? 1001 : 256),
        })
        .expect(400);
    }
    const savedSeller = (
      await request(server)
        .patch(sellerPath)
        .set('x-test-user', '1')
        .send({
          ...sellerInput,
          version: settings.version,
          sellerBik: ' 044525225 ',
          sellerOgrn: '1027700123456',
          sellerBankName: '  ',
        })
        .expect(200)
    ).body;
    assert.equal(savedSeller.sellerBik, '044525225');
    assert.equal(savedSeller.sellerOgrn, '1027700123456');
    assert.equal(savedSeller.sellerBankName, null);
    const preservedSeller = (
      await request(server)
        .patch(sellerPath)
        .set('x-test-user', '1')
        .send({ ...sellerInput, version: settings.version, sellerOgrn: null })
        .expect(200)
    ).body;
    assert.equal(preservedSeller.sellerBik, '044525225');
    assert.equal(preservedSeller.sellerOgrn, null);
    settings = null;
    await request(server).get(path).set('x-test-user', '1').expect(404);
    await request(server).get(liftingPath).set('x-test-user', '1').expect(404);
    await request(server).get(fullPath).set('x-test-user', '2').expect(404);
    assert.equal(writes, 5);
  } finally {
    await app.close();
  }
});
