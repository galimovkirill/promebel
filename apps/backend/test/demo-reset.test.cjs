const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');

require('../../../scripts/lib/database-approval.mjs').requireDatabaseApproval(
  'Demo-reset verification signs in and writes sessions in a dedicated test database.',
);
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl || !new URL(testUrl).pathname.endsWith('_test'))
  throw new Error('Use a dedicated TEST_DATABASE_URL ending in _test.');
if (!process.env.DEMO_ADMIN_EMAIL || !process.env.DEMO_PASSWORD)
  throw new Error(
    'Provide the credentials used for the disposable demo reset.',
  );
process.env.DATABASE_URL = testUrl;
const { createApp } = require('../dist/create-app');
const { PrismaService } = require('../dist/prisma/prisma.service');

test('reset demo data supports both roles and representative application reads', async () => {
  const app = await createApp({ silent: true });
  await app.init();
  const prisma = app.get(PrismaService);
  const server = app.getHttpServer();
  try {
    const users = await prisma.user.findMany({ orderBy: { id: 'asc' } });
    assert.deepEqual(users.map(({ role }) => role).sort(), [
      'admin',
      'designer',
      'designer',
    ]);
    const sellerSettings = await prisma.factorySettings.findUniqueOrThrow({
      where: { id: 1 },
    });
    assert.equal(sellerSettings.sellerBik, '044525225');
    assert.equal(sellerSettings.sellerOgrn, '1027700123456');
    const seededContract = await prisma.contract.findFirstOrThrow();
    assert.equal(seededContract.sellerSnapshot.bik, sellerSettings.sellerBik);
    assert.equal(
      seededContract.sellerSnapshot.bankName,
      sellerSettings.sellerBankName,
    );
    const variables = await prisma.contractTemplateVariable.findMany({
      orderBy: { type: 'asc' },
    });
    assert.deepEqual(
      variables.map(({ type }) => type),
      ['multiline', 'number', 'text'],
    );
    assert.equal(variables.find(({ type }) => type === 'number').value, '24');
    assert.equal(await prisma.contractTemplateState.count(), 1);
    const templateHistory = await prisma.contractTemplateRevision.findMany({
      orderBy: { version: 'asc' },
    });
    assert.deepEqual(
      templateHistory.map((row) => row.version),
      [0, 1, 2],
    );
    assert.equal(templateHistory[0].publishedAt, null);
    assert.equal(templateHistory[0].publisherName, null);
    assert.equal(templateHistory[2].restoredFromVersion, 0);
    assert.equal(
      templateHistory[2].publishedById,
      users.find((user) => user.role === 'admin').id,
    );
    assert.equal(await prisma.contractTemplateVariableUsage.count(), 0);
    assert.equal(await prisma.mattressSeries.count(), 4);
    assert.equal(await prisma.mattressModel.count(), 15);
    assert.equal(await prisma.mattressCover.count(), 2);
    assert.equal(await prisma.mattressVariant.count(), 505);
    assert.equal(
      await prisma.mattressVariant.count({ where: { isActive: false } }),
      1,
    );
    const linkedMattress =
      await prisma.mattressContractDetails.findFirstOrThrow({
        where: { catalogueVariantId: { not: null } },
        include: { catalogueVariant: { include: { model: true } } },
      });
    assert.equal(
      linkedMattress.modelName,
      linkedMattress.catalogueVariant.model.name,
    );
    assert.equal(
      linkedMattress.unitPrice.toFixed(2),
      linkedMattress.catalogueVariant.unitPrice.toFixed(2),
    );
    assert.ok(
      await prisma.mattressContractDetails.count({
        where: { catalogueVariantId: null, modelName: null },
      }),
    );
    assert.equal(await prisma.blacklistEntry.count(), 2);
    const requests = await prisma.blacklistRequest.findMany({
      orderBy: { id: 'asc' },
    });
    assert.deepEqual(requests.map(({ status }) => status).sort(), [
      'approved',
      'pending',
      'rejected',
    ]);
    assert.ok(requests.find(({ status }) => status === 'approved').entryId);
    assert.ok(
      requests.find(({ status }) => status === 'rejected').rejectionReason,
    );
    assert.equal(await prisma.order.count(), 72);
    assert.ok(await prisma.order.count({ where: { liftingCost: { gt: 0 } } }));
    assert.equal(
      await prisma.serviceContractLine.count({ where: { kind: 'lifting' } }),
      0,
    );
    const serviceContracts = await prisma.contract.findMany({
      where: { kind: 'services' },
      include: { serviceLines: true },
    });
    for (const contract of serviceContracts) {
      assert.equal(
        contract.totalAmount.toFixed(2),
        contract.serviceLines
          .reduce(
            (sum, line) => sum.plus(line.lineTotal),
            contract.totalAmount.minus(contract.totalAmount),
          )
          .toFixed(2),
      );
    }
    for (const productType of ['cabinetFurniture', 'bed']) {
      assert.ok(await prisma.order.count({ where: { productType } }));
    }
    assert.equal(await prisma.order.count({ where: { productType: null } }), 0);
    assert.equal(await prisma.customer.count(), 40);
    assert.equal(await prisma.showroom.count(), 4);
    assert.ok(await prisma.contractPayment.count());
    assert.ok(await prisma.installmentPaymentAllocation.count());
    assert.ok(await prisma.installmentPlan.count());
    assert.ok(await prisma.installmentScheduleItem.count());
    for (const email of [
      process.env.DEMO_ADMIN_EMAIL,
      'designer.one@example.test',
      'designer.two@example.test',
    ]) {
      const agent = request.agent(server);
      const csrf = (await agent.get('/api/v1/auth/csrf').expect(200)).body
        .csrfToken;
      const login = await agent
        .post('/api/v1/auth/login')
        .set('X-CSRF-Token', csrf)
        .send({ email, password: process.env.DEMO_PASSWORD })
        .expect(200);
      const role = users.find((user) => user.email === email).role;
      assert.equal(login.body.user.role, role);
      assert.equal(
        (await agent.get('/api/v1/auth/me').expect(200)).body.role,
        role,
      );
      await agent.get('/api/v1/health').expect(200);
      const orders = await agent.get('/api/v1/orders').expect(200);
      assert.ok(orders.body.data.length);
      assert.ok(
        orders.body.data.every(
          (order) =>
            /^\d{4}-\d{2}-\d{2}$/.test(order.deliveryDateFrom) &&
            order.deliveryDateTo >= order.deliveryDateFrom,
        ),
      );
      assert.ok(
        orders.body.data.every(
          (order) => order.customer?.id && order.showroom?.id,
        ),
      );
      await agent.get('/api/v1/customers').expect(200);
      await agent.get('/api/v1/showrooms').expect(200);
      const catalogue = (await agent.get('/api/v1/mattresses').expect(200))
        .body;
      assert.equal(catalogue.series.length, 3);
      assert.equal(catalogue.models.length, 14);
      assert.equal(
        catalogue.models.flatMap((model) => model.variants).length,
        504,
      );
      await agent
        .get('/api/v1/mattresses?includeArchived=true')
        .expect(role === 'admin' ? 200 : 403);
      await agent.get('/api/v1/blacklist').expect(200);
      const queue = (await agent.get('/api/v1/blacklist/requests').expect(200))
        .body;
      const expected = requests.filter(
        (row) =>
          role === 'admin' ||
          row.createdById === users.find((user) => user.email === email).id,
      );
      assert.equal(queue.total, expected.length);
      const summary = (
        await agent.get('/api/v1/blacklist/requests/summary').expect(200)
      ).body;
      assert.equal(
        summary.pending,
        expected.filter(({ status }) => status === 'pending').length,
      );
      await agent.get('/api/v1/users').expect(role === 'admin' ? 200 : 403);
      if (role === 'admin') {
        const year = Number(
          new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Europe/Moscow',
            year: 'numeric',
          }).format(new Date()),
        );
        const period = `dateFrom=${year}-01-01&dateTo=${year}-12-31&comparison=none`;
        const payments = await prisma.contractPayment.aggregate({
          where: {
            receivedAt: {
              gte: new Date(`${year}-01-01T00:00:00+03:00`),
              lt: new Date(`${year + 1}-01-01T00:00:00+03:00`),
            },
          },
          _sum: { amount: true },
          _count: true,
        });
        const expectedAmount = payments._sum.amount?.toFixed(2) ?? '0.00';
        const base = '/api/v1/statistics/company';
        const overview = (
          await agent.get(`${base}/overview?${period}`).expect(200)
        ).body;
        const cash = (await agent.get(`${base}/payments?${period}`).expect(200))
          .body;
        const ledger = (
          await agent
            .get(`${base}/payment-details?${period}&view=ledger`)
            .expect(200)
        ).body;
        const detail = (
          await agent.get(`${base}/details?${period}&view=payments`).expect(200)
        ).body;
        assert.equal(overview.summary.receiptsAmount, expectedAmount);
        assert.equal(Object.hasOwn(cash, 'summary'), false);
        assert.equal(typeof cash.exposure.balanceAmount, 'string');
        assert.equal(ledger.totalAmount, expectedAmount);
        assert.equal(ledger.total, payments._count);
        assert.equal(detail.totalAmount, expectedAmount);
        assert.ok(
          !('refundsAmount' in cash.exposure) &&
            !('netReceiptsAmount' in cash.exposure),
        );
        assert.ok(
          [...ledger.data, ...detail.data].every(
            (row) => !('direction' in row),
          ),
        );
        for (const view of ['balance', 'overdue', 'currentMonth']) {
          await agent
            .get(`${base}/payment-details?${period}&view=${view}`)
            .expect(200);
        }
        for (const view of ['dueToday', 'upcoming']) {
          await agent
            .get(`${base}/payment-details?${period}&view=${view}`)
            .expect(400);
        }
        await agent
          .get(`${base}/payment-details?${period}&direction=refund`)
          .expect(400);
        const csv = await agent
          .get(`${base}/payment-details.csv?${period}`)
          .expect(200);
        assert.ok(!csv.text.includes('"Операция"'));
      }
    }
  } finally {
    await app.close();
  }
});
