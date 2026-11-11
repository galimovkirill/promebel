const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const request = require('supertest');
const PizZip = require('pizzip');
const { configureApi } = require('../dist/create-app');
const {
  ContractTemplatesController,
} = require('../dist/modules/documents/contract-templates.controller');
const {
  ContractTemplatesService,
  TEMPLATE_MAX_BYTES,
} = require('../dist/modules/documents/contract-templates.service');
const {
  readContractTemplate,
} = require('../dist/modules/documents/contract-templates');
const {
  SessionGuard,
  RolesGuard,
} = require('../dist/modules/auth/session.guard');
const { PrismaService } = require('../dist/prisma/prisma.service');

test('fixed contract templates enforce admin access, validate DOCX and persist replacements for rendering', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'promebel-templates-'));
  const previous = process.env.DOCUMENT_TEMPLATE_OVERRIDE_DIR;
  process.env.DOCUMENT_TEMPLATE_OVERRIDE_DIR = directory;
  class TestModule {}
  Module({
    controllers: [ContractTemplatesController],
    providers: [
      ContractTemplatesService,
      SessionGuard,
      RolesGuard,
      {
        provide: PrismaService,
        useValue: {
          user: {
            findUnique: async ({ where }) =>
              ['1', '2'].includes(String(where.id))
                ? {
                    id: where.id,
                    firstName: 'Тестовый',
                    lastName: 'Сотрудник',
                    middleName: null,
                    email: 'employee@example.test',
                    createdAt: new Date('2026-10-10'),
                    role: String(where.id) === '1' ? 'admin' : 'designer',
                  }
                : null,
          },
        },
      },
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
    const root = '/api/v1/contract-templates';
    const path = `${root}/furniture/content`;
    for (const [user, status] of [
      ['', 401],
      ['999', 401],
      ['2', 403],
    ]) {
      await request(server).get(root).set('x-test-user', user).expect(status);
      await request(server).get(path).set('x-test-user', user).expect(status);
      await request(server)
        .put(path)
        .set('x-test-user', user)
        .attach('file', Buffer.from('bad'), 'test.docx')
        .expect(status);
    }
    const list = (
      await request(server).get(root).set('x-test-user', '1').expect(200)
    ).body;
    assert.equal(list.length, 7);
    assert.equal(new Set(list.map((item) => item.id)).size, 7);
    for (const item of list) {
      const original = await readFile(join('templates', item.filename));
      // Every bundled template must remain a valid replacement for its own type.
      await request(server)
        .put(`${root}/${item.id}/content`)
        .set('x-test-user', '1')
        .attach('file', original, item.filename)
        .expect(204);
      const result = await app.get(ContractTemplatesService).download(item.id);
      assert.deepEqual(result.content, original);
    }
    await request(server)
      .post(root)
      .set('x-test-user', '1')
      .send({ id: 'new' })
      .expect(404);
    await request(server)
      .put(`${root}/unknown/content`)
      .set('x-test-user', '1')
      .expect(404);
    await request(server)
      .get(`${root}/unknown/content`)
      .set('x-test-user', '1')
      .expect(404);
    await request(server).delete(path).set('x-test-user', '1').expect(404);
    const original = await readFile('templates/furniture-contract.docx');
    const zip = new PizZip(original);
    zip.file(
      'word/document.xml',
      zip
        .file('word/document.xml')
        .asText()
        .replace('ДОГОВОР', 'НОВЫЙ ДОГОВОР'),
    );
    const updated = zip.generate({ type: 'nodebuffer' });
    assert.notDeepEqual(updated, original);
    await request(server)
      .put(path)
      .set('x-test-user', '1')
      .attach('file', updated, 'updated.docx')
      .expect(204);
    assert.deepEqual(
      await readContractTemplate('furniture-contract.docx'),
      updated,
    );
    const download = await request(server)
      .get(path)
      .set('x-test-user', '1')
      .buffer(true)
      .parse((response, callback) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      })
      .expect(200);
    assert.match(
      download.headers['content-disposition'],
      /furniture-contract.docx/,
    );
    assert.equal(download.headers['cache-control'], 'no-store');
    assert.deepEqual(download.body, updated);
    zip.file(
      'word/document.xml',
      zip
        .file('word/document.xml')
        .asText()
        .replace(
          '</w:body>',
          '<w:p><w:r><w:t>{{unknown_placeholder}}</w:t></w:r></w:p></w:body>',
        ),
    );
    const unknown = zip.generate({ type: 'nodebuffer' });
    for (const [content, filename] of [
      [Buffer.from('invalid'), 'test.docx'],
      [original, 'test.pdf'],
      [Buffer.alloc(0), 'empty.docx'],
      [unknown, 'unknown.docx'],
    ]) {
      await request(server)
        .put(path)
        .set('x-test-user', '1')
        .attach('file', content, filename)
        .expect(400);
      assert.deepEqual(
        await readContractTemplate('furniture-contract.docx'),
        updated,
      );
    }
    await request(server).put(path).set('x-test-user', '1').expect(400);
    await request(server)
      .put(path)
      .set('x-test-user', '1')
      .attach('file', Buffer.alloc(TEMPLATE_MAX_BYTES + 1), 'large.docx')
      .expect(413);
    // A new service instance and the shared renderer reader observe the persisted bytes.
    assert.deepEqual(
      (await new ContractTemplatesService().download('furniture')).content,
      updated,
    );
    assert.deepEqual(
      await readContractTemplate('furniture-contract.docx'),
      updated,
    );
  } finally {
    await app.close();
    if (previous === undefined)
      delete process.env.DOCUMENT_TEMPLATE_OVERRIDE_DIR;
    else process.env.DOCUMENT_TEMPLATE_OVERRIDE_DIR = previous;
    await rm(directory, { recursive: true, force: true });
  }
});
