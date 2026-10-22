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
  const roles = [
    'admin',
    'designer',
    'technologist',
    'senior_technologist',
    'claims_manager',
  ];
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
        assert.deepEqual(where, { id: 1, version: settings.version });
        writes++;
        settings = {
          sellerLegalName: data.sellerLegalName,
          sellerDirectorName: data.sellerDirectorName,
          prepaymentPercent: new Prisma.Decimal(data.prepaymentPercent),
          installmentPrepaymentPercent: new Prisma.Decimal(
            data.installmentPrepaymentPercent,
          ),
          assemblyPercent: new Prisma.Decimal(data.assemblyPercent),
          liftingPercent: new Prisma.Decimal(data.liftingPercent),
          installmentMaxValue: new Prisma.Decimal(data.installmentMaxValue),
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
      (await request(server).get(fullPath).set('x-test-user', '5').expect(200))
        .body,
      publicSettings(),
    );
    settings = null;
    await request(server).get(path).set('x-test-user', '1').expect(404);
    await request(server).get(liftingPath).set('x-test-user', '1').expect(404);
    await request(server).get(fullPath).set('x-test-user', '5').expect(404);
    assert.equal(writes, 1);
  } finally {
    await app.close();
  }
});
