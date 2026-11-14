const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { test } = require('node:test');
const { readFileSync, readdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { Pool } = require('pg');
require('../../../scripts/lib/database-approval.mjs').requireDatabaseApproval(
  'Historical migration verification creates and removes a temporary schema and test data.',
);
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl || !new URL(testUrl).pathname.endsWith('_test'))
  throw new Error('Use a dedicated TEST_DATABASE_URL ending in _test.');

test('service-line cleanup preserves totals and refuses meaningful legacy values atomically', async () => {
  const pool = new Pool({ connectionString: testUrl });
  const client = await pool.connect();
  const original = readFileSync(
    resolve(
      __dirname,
      '../prisma/migrations/202610110003_order_contracts/migration.sql',
    ),
    'utf8',
  );
  const start = original.indexOf('CREATE TABLE service_contract_lines (');
  const createTable = original.slice(
    start,
    original.indexOf('\n);', start) + 3,
  );
  const migration = readFileSync(
    resolve(
      __dirname,
      '../prisma/migrations/202611080002_service_line_cleanup/migration.sql',
    ),
    'utf8',
  );
  try {
    for (const variant of ['empty', 'compatible', 'description', 'quantity']) {
      const schema = `service_cleanup_${randomBytes(6).toString('hex')}`;
      try {
        await client.query(`CREATE SCHEMA ${schema}`);
        await client.query(`SET search_path TO ${schema}`);
        await client.query(
          "CREATE TYPE service_kind AS ENUM ('delivery', 'assembly', 'lifting', 'other')",
        );
        await client.query('CREATE TABLE contracts (id UUID PRIMARY KEY)');
        await client.query(createTable);
        const contractId = '11111111-1111-4111-8111-111111111111';
        await client.query('INSERT INTO contracts VALUES ($1)', [contractId]);
        if (variant !== 'empty') {
          await client.query(
            `INSERT INTO service_contract_lines
            (id, contract_id, kind, description, quantity, unit_price, line_total)
            VALUES ('22222222-2222-4222-8222-222222222222', $1, 'other', $2, $3, $4, 100.25)`,
            [
              contractId,
              variant === 'description' ? 'Сохранить текст' : null,
              variant === 'quantity' ? 5 : 1,
              variant === 'quantity' ? '20.05' : '100.25',
            ],
          );
        }
        const before = (
          await client.query('SELECT * FROM service_contract_lines ORDER BY id')
        ).rows;
        if (['description', 'quantity'].includes(variant)) {
          await assert.rejects(
            client.query(migration),
            /Existing data was not changed/,
          );
          await client.query('ROLLBACK');
          assert.deepEqual(
            (
              await client.query(
                'SELECT * FROM service_contract_lines ORDER BY id',
              )
            ).rows,
            before,
          );
          continue;
        }
        await client.query(migration);
        assert.deepEqual(
          (
            await client.query(
              'SELECT * FROM service_contract_lines ORDER BY id',
            )
          ).rows,
          before.map(({ id, contract_id, kind, line_total }) => ({
            id,
            contract_id,
            kind,
            line_total,
          })),
        );
        const columns = (
          await client.query(
            `SELECT column_name FROM information_schema.columns
          WHERE table_schema=$1 AND table_name='service_contract_lines' ORDER BY ordinal_position`,
            [schema],
          )
        ).rows;
        assert.deepEqual(
          columns.map((row) => row.column_name),
          ['id', 'contract_id', 'kind', 'line_total'],
        );
        for (const amount of ['-0.01', 'NaN']) {
          await assert.rejects(
            client.query(
              `INSERT INTO service_contract_lines (id, contract_id, kind, line_total)
            VALUES ('33333333-3333-4333-8333-333333333333', $1, 'delivery', $2)`,
              [contractId, amount],
            ),
            (error) => error.code === '23514',
          );
        }
        await client.query(
          `INSERT INTO service_contract_lines (id, contract_id, kind, line_total)
          VALUES ('33333333-3333-4333-8333-333333333333', $1, 'delivery', 0)`,
          [contractId],
        );
        await assert.rejects(
          client.query(
            `UPDATE service_contract_lines SET contract_id='99999999-9999-4999-8999-999999999999'`,
          ),
          (error) => error.code === '23503',
        );
        await client.query('DELETE FROM contracts WHERE id=$1', [contractId]);
        assert.equal(
          (
            await client.query(
              'SELECT count(*)::int AS count FROM service_contract_lines',
            )
          ).rows[0].count,
          0,
        );
      } finally {
        await client.query('ROLLBACK');
        await client.query('SET search_path TO public');
        await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
});

test('payment reversal removal preserves receipts and allocations and refuses existing reversals', async () => {
  const pool = new Pool({ connectionString: testUrl });
  const client = await pool.connect();
  const migrations = resolve(__dirname, '../prisma/migrations');
  const migrationName = '202611080001_remove_payment_reversals';
  const migration = readFileSync(
    resolve(migrations, migrationName, 'migration.sql'),
    'utf8',
  );
  try {
    for (const hasRefund of [false, true]) {
      const schema = `payment_removal_${randomBytes(6).toString('hex')}`;
      try {
        await client.query(`CREATE SCHEMA ${schema}`);
        await client.query(`SET search_path TO ${schema}`);
        for (const name of readdirSync(migrations)
          .filter((name) => /^\d/.test(name) && name < migrationName)
          .sort()) {
          await client.query(
            readFileSync(resolve(migrations, name, 'migration.sql'), 'utf8'),
          );
        }
        await client.query(`
          BEGIN;
          INSERT INTO users (first_name, last_name, email, password_hash, role)
            VALUES ('Тест', 'Миграция', 'payment@migration.test', 'hash', 'admin');
          INSERT INTO customers (id, customer_first_name, customer_last_name, phone_number)
            VALUES ('11111111-1111-4111-8111-111111111111', 'Имя', 'Фамилия', '+79990000000');
          INSERT INTO showrooms (id, code, name)
            VALUES ('22222222-2222-4222-8222-222222222222', 'PAY', 'Салон');
          INSERT INTO orders (id, created_by_id, customer_id, showroom_id, delivery_date_from, delivery_date_to)
            SELECT '33333333-3333-4333-8333-333333333333', id,
              '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222',
              '2026-12-01', '2026-12-02' FROM users;
          INSERT INTO contracts (id, order_id, kind, number, contract_date, total_amount, required_prepayment, payment_scheme)
            VALUES ('44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333333',
              'furniture', 'МИГ/Р', '2026-11-08', 100.00, 50.00, 'installment');
          INSERT INTO installment_plans (contract_id, period, financed_amount, monthly_payment, first_payment_date)
            VALUES ('44444444-4444-4444-8444-444444444444', 2, 50.00, 25.00, '2026-12-08');
          INSERT INTO installment_schedule_items (id, contract_id, sequence, due_date, amount)
            VALUES ('55555555-5555-4555-8555-555555555555', '44444444-4444-4444-8444-444444444444', 1, '2026-12-08', 25.00),
              ('66666666-6666-4666-8666-666666666666', '44444444-4444-4444-8444-444444444444', 2, '2027-01-08', 25.00);
          INSERT INTO contract_payments (id, contract_id, amount, received_at, method, purpose, recorded_by_id)
            SELECT '77777777-7777-4777-8777-777777777777', '44444444-4444-4444-8444-444444444444',
              25.00, '2026-11-08T12:00:00Z', 'Наличные', 'Рассрочка', id FROM users;
          INSERT INTO installment_payment_allocations (payment_id, schedule_item_id, amount, selected)
            VALUES ('77777777-7777-4777-8777-777777777777', '55555555-5555-4555-8555-555555555555', 25.00, true);
          COMMIT;
        `);
        if (hasRefund) {
          await client.query(`
            BEGIN;
            INSERT INTO contract_payments (id, contract_id, amount, direction, received_at, recorded_by_id, reverses_id)
              SELECT '88888888-8888-4888-8888-888888888888', contract_id, amount, 'refund', received_at, recorded_by_id, id FROM contract_payments;
            INSERT INTO installment_payment_allocations (payment_id, schedule_item_id, amount, selected)
              VALUES ('88888888-8888-4888-8888-888888888888', '55555555-5555-4555-8555-555555555555', 25.00, true);
            COMMIT;
          `);
        }
        const before = (
          await client.query('SELECT * FROM contract_payments ORDER BY id')
        ).rows;
        const allocations = (
          await client.query(
            'SELECT * FROM installment_payment_allocations ORDER BY payment_id',
          )
        ).rows;
        if (hasRefund) {
          await assert.rejects(
            client.query(migration),
            /separately approved data cleanup/,
          );
          await client.query('ROLLBACK');
          assert.deepEqual(
            (await client.query('SELECT * FROM contract_payments ORDER BY id'))
              .rows,
            before,
          );
        } else {
          await client.query(migration);
          assert.deepEqual(
            (await client.query('SELECT * FROM contract_payments ORDER BY id'))
              .rows,
            before.map(
              ({ direction: _d, reverses_id: _r, ...payment }) => payment,
            ),
          );
          assert.equal(
            (
              await client.query(
                "SELECT count(*)::int AS count FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname=current_schema() AND t.typname='contract_payment_direction'",
              )
            ).rows[0].count,
            0,
          );
          await assert.rejects(
            client.query('UPDATE contract_payments SET amount=-1'),
            (error) => error.code === '23514',
          );
        }
        assert.deepEqual(
          (
            await client.query(
              'SELECT * FROM installment_payment_allocations ORDER BY payment_id',
            )
          ).rows,
          allocations,
        );
      } finally {
        await client.query('ROLLBACK');
        await client.query('SET search_path TO public');
        await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
});

test('order migration preserves historical data', async () => {
  const pool = new Pool({ connectionString: testUrl });
  const client = await pool.connect();
  const schema = `orders_migration_${randomBytes(6).toString('hex')}`;
  try {
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET search_path TO ${schema}`);
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610060001_initial/migration.sql',
        ),
        'utf8',
      ),
    );
    await client.query(
      "INSERT INTO customers (id, customer_first_name, customer_last_name, phone_number) VALUES ('customer', 'Имя', 'Фамилия', '123')",
    );
    const oldStatuses = [
      'draft',
      'confirmed',
      'in_production',
      'ready',
      'delivered',
      'cancelled',
    ];
    for (const status of oldStatuses) {
      await client.query(
        'INSERT INTO orders (id, status, contract_number, delivery_cost, assembly_cost, customer_id) VALUES ($1, $1, $2, 123.45, 67.89, $3)',
        [status, `Договор-${status}`, 'customer'],
      );
    }
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610090001_orders/migration.sql',
        ),
        'utf8',
      ),
    );
    const migrated = await client.query('SELECT * FROM orders ORDER BY id');
    const mapping = {
      draft: 'waiting_for_assignment',
      confirmed: 'waiting_for_manufacture',
      in_production: 'manufacturing',
      ready: 'waiting_for_installation',
      delivered: 'installed',
      cancelled: 'cancelled',
    };
    assert.equal(migrated.rows.length, 6);
    for (const order of migrated.rows) {
      assert.equal(order.status, mapping[order.id]);
      assert.equal(order.contract_number, `Договор-${order.id}`);
      assert.equal(order.customer_id, 'customer');
      assert.equal(order.delivery_cost, '123.45');
      assert.equal(order.assembly_cost, '67.89');
      assert.equal(order.product_cost, null);
      assert.equal(order.services_cost, null);
    }
    const detailsMigration = readFileSync(
      resolve(
        __dirname,
        '../prisma/migrations/202610090002_order_details/migration.sql',
      ),
      'utf8',
    );
    await client.query(
      "INSERT INTO orders (id, contract_number, delivery_cost, assembly_cost, services_cost) VALUES ('duplicate', 'Договор-draft', 10, 20, 30)",
    );
    await assert.rejects(
      client.query(detailsMigration),
      (error) => error.code === '23505',
    );
    await client.query('ROLLBACK');
    assert.equal(
      (
        await client.query(
          "SELECT services_cost FROM orders WHERE id='duplicate'",
        )
      ).rows[0].services_cost,
      '30.00',
    );
    await client.query("DELETE FROM orders WHERE id='duplicate'");
    await client.query(
      "UPDATE orders SET has_installment=true WHERE id='draft'",
    );
    await client.query(detailsMigration);
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610090003_order_editing/migration.sql',
        ),
        'utf8',
      ),
    );
    const updated = await client.query('SELECT * FROM orders ORDER BY id');
    assert.equal(updated.rows.length, 6);
    for (const order of updated.rows) {
      assert.equal(
        order.contract_number,
        `Договор-${order.id}${order.has_installment ? '/Р' : ''}`,
      );
      assert.equal(order.delivery_cost, '123.45');
      assert.equal(order.assembly_cost, '67.89');
      assert.equal('services_cost' in order, false);
      assert.equal(order.version, 0);
    }
    await assert.rejects(
      client.query(
        "INSERT INTO orders (id, contract_number, delivery_cost, assembly_cost) VALUES ('collision', 'Договор-draft/Р', 0, 0)",
      ),
      (error) => error.code === '23505',
    );
    for (const role of ['admin', 'designer', 'technologist']) {
      await client.query(
        'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)',
        [`${role} User`, `${role}@migration.test`, 'unchanged-hash', role],
      );
    }
    const existingUsers = (
      await client.query('SELECT * FROM users ORDER BY id')
    ).rows;
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610090004_employee_roles/migration.sql',
        ),
        'utf8',
      ),
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM users ORDER BY id')).rows,
      existingUsers,
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM orders ORDER BY id')).rows,
      updated.rows,
    );
    for (const role of ['senior_technologist', 'claims_manager']) {
      const created = await client.query(
        'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING role',
        [`${role} User`, `${role}@migration.test`, 'test-hash', role],
      );
      assert.equal(created.rows[0].role, role);
    }
    await assert.rejects(
      client.query("UPDATE users SET role='sales' WHERE role='designer'"),
      (error) => error.code === '23514',
    );
    // Exercise populated removed fields, not only nullable/unassigned orders.
    await client.query(`UPDATE orders SET
      designer_id=(SELECT id FROM users WHERE role='designer'),
      tech_id=(SELECT id FROM users WHERE role='senior_technologist'),
      installation_at='2026-11-15T14:30:00+03:00'`);
    const beforeRemoval = (
      await client.query('SELECT * FROM orders ORDER BY id')
    ).rows;
    const allUsers = (await client.query('SELECT * FROM users ORDER BY id'))
      .rows;
    const allCustomers = (
      await client.query('SELECT * FROM customers ORDER BY id')
    ).rows;
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610100001_order_fields_removal/migration.sql',
        ),
        'utf8',
      ),
    );
    const removed = ['status', 'designer_id', 'tech_id', 'installation_at'];
    assert.deepEqual(
      (await client.query('SELECT * FROM orders ORDER BY id')).rows,
      beforeRemoval.map((row) =>
        Object.fromEntries(
          Object.entries(row).filter(([key]) => !removed.includes(key)),
        ),
      ),
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM users ORDER BY id')).rows,
      allUsers,
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM customers ORDER BY id')).rows,
      allCustomers,
    );
    const columns = await client.query(
      `SELECT column_name FROM information_schema.columns
      WHERE table_schema=$1 AND table_name='orders'`,
      [schema],
    );
    assert.ok(!columns.rows.some((row) => removed.includes(row.column_name)));
    const constraints = await client.query(`SELECT conname FROM pg_constraint
      WHERE conrelid='orders'::regclass`);
    for (const name of [
      'orders_status_check',
      'orders_designer_id_foreign',
      'orders_tech_id_foreign',
    ]) {
      assert.ok(!constraints.rows.some((row) => row.conname === name));
    }
    const indexes = await client.query(
      `SELECT indexname FROM pg_indexes
      WHERE schemaname=$1 AND tablename='orders'`,
      [schema],
    );
    for (const name of ['orders_designer_id_idx', 'orders_tech_id_idx']) {
      assert.ok(!indexes.rows.some((row) => row.indexname === name));
    }
    assert.ok(
      indexes.rows.some((row) => row.indexname === 'orders_customer_id_idx'),
    );
    assert.ok(
      indexes.rows.some(
        (row) => row.indexname === 'orders_contract_number_key',
      ),
    );
    await assert.rejects(
      client.query(`INSERT INTO orders
      (id, contract_number, delivery_cost, assembly_cost)
      VALUES ('after-removal-collision', 'Договор-draft/Р', 0, 0)`),
      (error) => error.code === '23505',
    );
    // Nullable delivery columns preserve existing customers and all unrelated tables.
    const beforeDeliveryCustomers = (
      await client.query('SELECT * FROM customers ORDER BY id')
    ).rows;
    const beforeDeliveryOrders = (
      await client.query('SELECT * FROM orders ORDER BY id')
    ).rows;
    const beforeDeliveryUsers = (
      await client.query('SELECT * FROM users ORDER BY id')
    ).rows;
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610100002_customer_delivery_details/migration.sql',
        ),
        'utf8',
      ),
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM customers ORDER BY id')).rows,
      beforeDeliveryCustomers.map((row) => ({
        ...row,
        address: null,
        floor: null,
        elevator: null,
      })),
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM orders ORDER BY id')).rows,
      beforeDeliveryOrders,
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM users ORDER BY id')).rows,
      beforeDeliveryUsers,
    );
    for (const [index, elevator] of [
      'none',
      'freight',
      'passenger',
    ].entries()) {
      const floor = [-1, 0, 5][index];
      await client.query(
        'UPDATE customers SET address=$1, floor=$2, elevator=$3 WHERE id=$4',
        ['Москва, дом 10', floor, elevator, 'customer'],
      );
      assert.deepEqual(
        (
          await client.query(
            'SELECT address, floor, elevator FROM customers WHERE id=$1',
            ['customer'],
          )
        ).rows[0],
        { address: 'Москва, дом 10', floor, elevator },
      );
    }
    await assert.rejects(
      client.query(
        "UPDATE customers SET elevator='unknown' WHERE id='customer'",
      ),
      (error) => error.code === '23514',
    );
    await client.query(
      "UPDATE customers SET address=NULL, floor=NULL, elevator=NULL WHERE id='customer'",
    );
    assert.deepEqual(
      (
        await client.query(
          'SELECT address, floor, elevator FROM customers WHERE id=$1',
          ['customer'],
        )
      ).rows[0],
      { address: null, floor: null, elevator: null },
    );
    // Explicit UTC boundaries prove the historical backfill uses Moscow calendar dates.
    await client.query(
      "UPDATE orders SET created_at='2026-10-09T22:30:00Z' WHERE id='draft'",
    );
    await client.query(
      "UPDATE orders SET created_at='2026-10-09T20:30:00Z' WHERE id='confirmed'",
    );
    const priorOrders = (await client.query('SELECT * FROM orders ORDER BY id'))
      .rows;
    const priorCustomers = (
      await client.query('SELECT * FROM customers ORDER BY id')
    ).rows;
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610100003_order_date_lifting_customer_passport/migration.sql',
        ),
        'utf8',
      ),
    );
    const newOrders = (
      await client.query(
        'SELECT *, order_date::text AS date_text FROM orders ORDER BY id',
      )
    ).rows;
    assert.deepEqual(
      newOrders.map(
        ({
          order_date: _date,
          lifting_cost: _cost,
          date_text: _text,
          ...old
        }) => old,
      ),
      priorOrders,
    );
    for (const row of newOrders) {
      assert.equal(row.lifting_cost, '0.00');
      assert.equal(
        row.date_text,
        new Intl.DateTimeFormat('sv-SE', {
          timeZone: 'Europe/Moscow',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(row.created_at),
      );
    }
    assert.equal(
      newOrders.find((row) => row.id === 'draft').date_text,
      '2026-10-10',
    );
    assert.equal(
      newOrders.find((row) => row.id === 'confirmed').date_text,
      '2026-10-09',
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM customers ORDER BY id')).rows,
      priorCustomers.map((row) => ({
        ...row,
        passport_number: null,
        passport_issued_by: null,
      })),
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM users ORDER BY id')).rows,
      beforeDeliveryUsers,
    );
    const defaults =
      await client.query(`INSERT INTO orders (id, contract_number, delivery_cost, assembly_cost)
      VALUES ('new-defaults','Новый договор',0,0) RETURNING lifting_cost, order_date::text AS date_text,
      (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Moscow')::date::text AS today`);
    assert.equal(defaults.rows[0].date_text, defaults.rows[0].today);
    assert.equal(defaults.rows[0].lifting_cost, '0.00');
    await assert.rejects(
      client.query("UPDATE orders SET lifting_cost=-1 WHERE id='draft'"),
      (err) => err.code === '23514',
    );
    await assert.rejects(
      client.query("UPDATE orders SET order_date=NULL WHERE id='draft'"),
      (err) => err.code === '23502',
    );
    await assert.rejects(
      client.query(
        "UPDATE customers SET passport_number=$1 WHERE id='customer'",
        ['x'.repeat(33)],
      ),
      (err) => err.code === '22001',
    );
    await assert.rejects(
      client.query(
        "UPDATE customers SET passport_issued_by=$1 WHERE id='customer'",
        ['x'.repeat(256)],
      ),
      (err) => err.code === '22001',
    );
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610100004_factory_settings/migration.sql',
        ),
        'utf8',
      ),
    );
    await client.query(
      'UPDATE factory_settings SET assembly_percent=8.75, version=3',
    );
    await client.query(
      "UPDATE customers SET address='Москва, дом 10', floor=0, elevator='freight', passport_number='4510 123456' WHERE id='customer'",
    );
    for (const [id, floor, elevator] of [
      ['without-elevator', -1, 'none'],
      ['passenger', 5, 'passenger'],
      ['unknown', null, null],
      ['unlinked', 9, 'freight'],
    ]) {
      await client.query(
        `INSERT INTO customers (id, customer_first_name, customer_last_name, phone_number, address, floor, elevator)
        VALUES ($1, 'Имя', 'Фамилия', '123', $2, $3, $4)`,
        [id, id === 'unknown' ? null : `Адрес-${id}`, floor, elevator],
      );
      if (id !== 'unlinked') {
        await client.query(
          `INSERT INTO orders (id, customer_id, contract_number, delivery_cost, assembly_cost, version)
          VALUES ($1, $1, $1, 10, 20, 7)`,
          [id],
        );
      }
    }
    const beforeMoveOrders = (
      await client.query('SELECT * FROM orders ORDER BY id')
    ).rows;
    const beforeMoveCustomers = (
      await client.query('SELECT * FROM customers ORDER BY id')
    ).rows;
    const beforeMoveUsers = (
      await client.query('SELECT * FROM users ORDER BY id')
    ).rows;
    const beforeMoveSettings = (
      await client.query('SELECT * FROM factory_settings')
    ).rows;
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610100005_order_delivery_details/migration.sql',
        ),
        'utf8',
      ),
    );
    const deliveryFields = ['address', 'floor', 'elevator'];
    assert.deepEqual(
      (await client.query('SELECT * FROM orders ORDER BY id')).rows,
      beforeMoveOrders.map((order) => {
        const customer = beforeMoveCustomers.find(
          (row) => row.id === order.customer_id,
        );
        return {
          ...order,
          address: customer?.address ?? null,
          floor: customer?.floor ?? null,
          elevator: customer?.elevator ?? null,
        };
      }),
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM customers ORDER BY id')).rows,
      beforeMoveCustomers.map((row) =>
        Object.fromEntries(
          Object.entries(row).filter(([key]) => !deliveryFields.includes(key)),
        ),
      ),
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM users ORDER BY id')).rows,
      beforeMoveUsers,
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM factory_settings')).rows,
      beforeMoveSettings,
    );
    const customerColumns = await client.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name='customers'",
      [schema],
    );
    assert.ok(
      !customerColumns.rows.some((row) =>
        deliveryFields.includes(row.column_name),
      ),
    );
    const orderDefaults = await client.query(
      `INSERT INTO orders (id, contract_number, delivery_cost, assembly_cost)
      VALUES ('delivery-defaults','Доставка по умолчанию',0,0) RETURNING address, floor, elevator`,
    );
    assert.deepEqual(orderDefaults.rows[0], {
      address: null,
      floor: null,
      elevator: null,
    });
    await assert.rejects(
      client.query("UPDATE orders SET elevator='unknown' WHERE id='draft'"),
      (err) => err.code === '23514',
    );
    await assert.rejects(
      client.query("UPDATE orders SET floor=2147483648 WHERE id='draft'"),
      (err) => err.code === '22003',
    );
    await client.query(
      "UPDATE orders SET address=NULL, floor=NULL, elevator=NULL WHERE id='draft'",
    );
    assert.deepEqual(
      (
        await client.query(
          "SELECT address, floor, elevator FROM orders WHERE id='draft'",
        )
      ).rows[0],
      { address: null, floor: null, elevator: null },
    );
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610100006_customer_email/migration.sql',
        ),
        'utf8',
      ),
    );
    assert.ok(
      (
        await client.query(
          "SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name='customers'",
          [schema],
        )
      ).rows.some((row) => row.column_name === 'email'),
    );
    const settingsBeforeLifting = (
      await client.query('SELECT * FROM factory_settings')
    ).rows[0];
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610100007_factory_settings_lifting_percent/migration.sql',
        ),
        'utf8',
      ),
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM factory_settings')).rows[0],
      { ...settingsBeforeLifting, lifting_percent: '1.00' },
    );
    await assert.rejects(
      client.query('UPDATE factory_settings SET lifting_percent=100.01'),
      (err) => err.code === '23514',
    );
    const beforePrepayment = (
      await client.query('SELECT id FROM orders ORDER BY id')
    ).rows;
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610100008_order_prepayment/migration.sql',
        ),
        'utf8',
      ),
    );
    assert.deepEqual(
      (await client.query('SELECT id, prepayment FROM orders ORDER BY id'))
        .rows,
      beforePrepayment.map((row) => ({ ...row, prepayment: '0.00' })),
    );
    await assert.rejects(
      client.query(`INSERT INTO orders
        (id, contract_number, delivery_cost, assembly_cost)
        VALUES ('missing-prepayment','Без предоплаты',0,0)`),
      (err) => err.code === '23502',
    );
    await assert.rejects(
      client.query("UPDATE orders SET prepayment=-1 WHERE id='draft'"),
      (err) => err.code === '23514',
    );
    await client.query(
      "UPDATE orders SET product_cost=100, prepayment=100 WHERE id='draft'",
    );
    await assert.rejects(
      client.query("UPDATE orders SET prepayment=100.01 WHERE id='draft'"),
      (err) => err.code === '23514',
    );
    const settingsBeforeInstallmentMax = (
      await client.query('SELECT * FROM factory_settings')
    ).rows[0];
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610100009_factory_settings_installment_max_value/migration.sql',
        ),
        'utf8',
      ),
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM factory_settings')).rows[0],
      { ...settingsBeforeInstallmentMax, installment_max_value: '0.00' },
    );
    await assert.rejects(
      client.query('UPDATE factory_settings SET installment_max_value = -0.01'),
      (err) => err.code === '23514',
    );
    const ordersBeforeInstallmentDetails = (
      await client.query('SELECT id FROM orders ORDER BY id')
    ).rows;
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610110001_order_installment_details/migration.sql',
        ),
        'utf8',
      ),
    );
    assert.deepEqual(
      (
        await client.query(
          `SELECT id, installment_period, installment_sum,
                  installment_monthly_payment
             FROM orders ORDER BY id`,
        )
      ).rows,
      ordersBeforeInstallmentDetails.map((row) => ({
        ...row,
        installment_period: null,
        installment_sum: null,
        installment_monthly_payment: null,
      })),
    );
    await assert.rejects(
      client.query("UPDATE orders SET installment_period=1 WHERE id='draft'"),
      (err) => err.code === '23514',
    );
    await assert.rejects(
      client.query("UPDATE orders SET installment_sum=-0.01 WHERE id='draft'"),
      (err) => err.code === '23514',
    );
    await assert.rejects(
      client.query(
        `UPDATE orders
            SET has_installment=false,
                installment_period=4,
                installment_sum=100,
                installment_monthly_payment=25
          WHERE id='draft'`,
      ),
      (err) => err.code === '23514',
    );
    await client.query(
      `UPDATE orders
          SET has_installment=true,
              installment_period=4,
              installment_sum=100,
              installment_monthly_payment=25
        WHERE id='draft'`,
    );
    // The hardening migration intentionally accepts only current UUID-backed,
    // complete records. Historical fixtures above have already proved the
    // earlier migrations; replace them with compatible rows for this boundary.
    await client.query('DELETE FROM orders');
    await client.query('DELETE FROM customers');
    const customerId = '11111111-1111-4111-8111-111111111111';
    const regularId = '22222222-2222-4222-8222-222222222222';
    const installmentId = '33333333-3333-4333-8333-333333333333';
    await client.query(
      `INSERT INTO customers
        (id, customer_first_name, customer_last_name, phone_number)
       VALUES ($1, 'Имя', 'Фамилия', '+79991234567')`,
      [customerId],
    );
    await client.query(
      `INSERT INTO orders
        (id, contract_number, product_cost, prepayment, delivery_cost,
         assembly_cost, customer_id, has_installment)
       VALUES ($1, 'Обычный-1', 1000, 500, 100, 50, $2, false)`,
      [regularId, customerId],
    );
    await client.query(
      `INSERT INTO orders
        (id, contract_number, product_cost, prepayment, delivery_cost,
         assembly_cost, customer_id, has_installment, installment_period,
         installment_sum, installment_monthly_payment)
       VALUES ($1, 'Рассрочка-1/Р', 1000, 200, 100, 50, $2, true, 4, 800, 200)`,
      [installmentId, customerId],
    );
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610110002_database_hardening/migration.sql',
        ),
        'utf8',
      ),
    );
    const idTypes = await client.query(
      `SELECT table_name, column_name, udt_name
         FROM information_schema.columns
        WHERE table_schema=$1
          AND (table_name, column_name) IN (
            ('customers', 'id'), ('orders', 'id'), ('orders', 'customer_id')
          )
        ORDER BY table_name, column_name`,
      [schema],
    );
    assert.ok(idTypes.rows.every((row) => row.udt_name === 'uuid'));
    assert.equal(
      (
        await client.query(
          'SELECT count(*)::int AS count FROM orders WHERE customer_id=$1',
          [customerId],
        )
      ).rows[0].count,
      2,
    );
    const hardenedIndexes = (
      await client.query(
        `SELECT indexname FROM pg_indexes
          WHERE schemaname=$1 AND tablename IN ('customers', 'orders', 'users')`,
        [schema],
      )
    ).rows.map((row) => row.indexname);
    for (const name of [
      'customers_name_id_idx',
      'customers_search_trgm_idx',
      'orders_created_at_id_idx',
      'users_created_at_id_idx',
    ])
      assert.ok(hardenedIndexes.includes(name));
    await assert.rejects(
      client.query('UPDATE orders SET installment_sum=799.99 WHERE id=$1', [
        installmentId,
      ]),
      (err) => err.code === '23514',
    );
    await assert.rejects(
      client.query("UPDATE orders SET lifting_cost='NaN' WHERE id=$1", [
        regularId,
      ]),
      (err) => err.code === '23514',
    );
    await assert.rejects(
      client.query("UPDATE factory_settings SET installment_max_value='NaN'"),
      (err) => err.code === '23514',
    );
    await assert.rejects(
      client.query('UPDATE orders SET product_cost=NULL WHERE id=$1', [
        regularId,
      ]),
      (err) => err.code === '23502',
    );
    const customerDefaults = (
      await client.query(
        'SELECT version, updated_at IS NOT NULL AS has_updated_at FROM customers WHERE id=$1',
        [customerId],
      )
    ).rows[0];
    assert.deepEqual(customerDefaults, { version: 0, has_updated_at: true });

    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610110003_order_contracts/migration.sql',
        ),
        'utf8',
      ),
    );
    assert.deepEqual(
      (
        await client.query(
          `SELECT kind, count(*)::int AS count
             FROM contracts
            GROUP BY kind
            ORDER BY kind`,
        )
      ).rows,
      [
        { kind: 'furniture', count: 2 },
        { kind: 'services', count: 2 },
      ],
    );
    assert.equal(
      (
        await client.query(
          'SELECT count(*)::int AS count FROM service_contract_lines',
        )
      ).rows[0].count,
      6,
    );
    assert.deepEqual(
      (
        await client.query(
          `SELECT period, financed_amount, monthly_payment
             FROM installment_plans`,
        )
      ).rows,
      [{ period: 4, financed_amount: '800.00', monthly_payment: '200.00' }],
    );
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610130001_customer_legal_entities/migration.sql',
        ),
        'utf8',
      ),
    );

    const cleanupMigration = readFileSync(
      resolve(
        __dirname,
        '../prisma/migrations/202610180001_order_contract_cleanup/migration.sql',
      ),
      'utf8',
    );
    await client.query(
      'UPDATE orders SET delivery_cost=delivery_cost + 0.01 WHERE id=$1',
      [regularId],
    );
    await assert.rejects(
      client.query(cleanupMigration),
      (err) =>
        err.code === 'P0001' &&
        /service contract data does not match/.test(err.message),
    );
    await client.query('ROLLBACK');
    await client.query(
      'UPDATE orders SET delivery_cost=delivery_cost - 0.01 WHERE id=$1',
      [regularId],
    );
    await client.query(cleanupMigration);

    const removedColumns = [
      'contract_number',
      'product_cost',
      'prepayment',
      'delivery_cost',
      'assembly_cost',
      'lifting_cost',
      'has_installment',
      'installment_period',
      'installment_sum',
      'installment_monthly_payment',
    ];
    assert.deepEqual(
      (
        await client.query(
          `SELECT column_name
             FROM information_schema.columns
            WHERE table_schema=$1
              AND table_name='orders'
              AND column_name = ANY($2::text[])`,
          [schema, removedColumns],
        )
      ).rows,
      [],
    );
    assert.deepEqual(
      (
        await client.query(
          `SELECT id, number, customer_id
             FROM orders
            ORDER BY id`,
        )
      ).rows,
      [
        { id: regularId, number: 'Обычный-1', customer_id: customerId },
        {
          id: installmentId,
          number: 'Рассрочка-1',
          customer_id: customerId,
        },
      ],
    );
    assert.equal(
      (await client.query('SELECT count(*)::int AS count FROM contracts'))
        .rows[0].count,
      4,
    );

    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610190001_order_production_days/migration.sql',
        ),
        'utf8',
      ),
    );
    const migratedProductionDays = (
      await client.query('SELECT id, production_days FROM orders')
    ).rows;
    assert.equal(migratedProductionDays.length, 2);
    assert.deepEqual(
      new Set(migratedProductionDays.map((row) => row.id)),
      new Set([regularId, installmentId]),
    );
    assert.ok(
      migratedProductionDays.every((row) => row.production_days === 25),
    );
    assert.equal(
      (
        await client.query(
          `INSERT INTO orders (id, number)
           VALUES ($1, $2)
           RETURNING production_days`,
          ['00000000-0000-4000-8000-000000000099', 'Срок-по-умолчанию'],
        )
      ).rows[0].production_days,
      25,
    );
    for (const invalid of [0, 366]) {
      await assert.rejects(
        client.query('UPDATE orders SET production_days=$1 WHERE id=$2', [
          invalid,
          regularId,
        ]),
        (err) => err.code === '23514',
      );
    }

    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610200002_order_creator/migration.sql',
        ),
        'utf8',
      ),
    );
    const backfillUserId = (
      await client.query('SELECT id FROM users ORDER BY id LIMIT 1')
    ).rows[0].id;
    const creators = (await client.query('SELECT created_by_id FROM orders'))
      .rows;
    assert.ok(
      creators.length > 0 &&
        creators.every((row) => row.created_by_id === backfillUserId),
    );
    await assert.rejects(
      client.query(
        `INSERT INTO orders (id, number)
         VALUES ($1, $2)`,
        ['00000000-0000-4000-8000-000000000100', 'Без-создателя'],
      ),
      (err) => err.code === '23502',
    );
    const creatorIndex = await client.query(
      `SELECT 1 FROM pg_indexes
       WHERE schemaname=$1 AND indexname='orders_created_by_id_idx'`,
      [schema],
    );
    assert.equal(creatorIndex.rowCount, 1);

    await client.query(
      "UPDATE users SET name='Иванов Иван Иванович' WHERE role='admin'",
    );
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610220001_split_user_name/migration.sql',
        ),
        'utf8',
      ),
    );
    const migratedAdmin = (
      await client.query(
        "SELECT first_name, last_name, middle_name FROM users WHERE role='admin'",
      )
    ).rows[0];
    assert.deepEqual(migratedAdmin, {
      first_name: 'Иван',
      last_name: 'Иванов',
      middle_name: 'Иванович',
    });
    const userColumns = (
      await client.query(
        `SELECT column_name
         FROM information_schema.columns
         WHERE table_schema=$1 AND table_name='users'`,
        [schema],
      )
    ).rows.map((row) => row.column_name);
    assert.ok(!userColumns.includes('name'));
    assert.ok(userColumns.includes('first_name'));
    assert.ok(userColumns.includes('last_name'));
    assert.ok(userColumns.includes('middle_name'));
    await assert.rejects(
      client.query("UPDATE users SET first_name=' ' WHERE role='admin'"),
      (err) => err.code === '23514',
    );

    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202610230001_remove_order_number/migration.sql',
        ),
        'utf8',
      ),
    );
    assert.equal(
      (
        await client.query(
          `SELECT count(*)::int AS count
             FROM information_schema.columns
            WHERE table_schema=$1
              AND table_name='orders'
              AND column_name='number'`,
          [schema],
        )
      ).rows[0].count,
      0,
    );
    assert.equal(
      (
        await client.query(
          `SELECT count(*)::int AS count
             FROM pg_constraint
            WHERE connamespace=$1::regnamespace
              AND conname='orders_number_key'`,
          [schema],
        )
      ).rows[0].count,
      0,
    );
    assert.equal(
      (await client.query('SELECT count(*)::int AS count FROM orders')).rows[0]
        .count,
      3,
    );
    // Removing roles must preserve every user field except the retired role,
    // along with all historical order/customer/contract data.
    const usersBeforeRoleRemoval = (
      await client.query('SELECT * FROM users ORDER BY id')
    ).rows;
    const snapshotsBeforeRoleRemoval = {};
    for (const table of [
      'orders',
      'customers',
      'contracts',
      'contract_payments',
      'contract_documents',
      'sessions',
    ]) {
      snapshotsBeforeRoleRemoval[table] = (
        await client.query(`SELECT * FROM ${table} ORDER BY 1`)
      ).rows;
    }
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202611040001_remove_employee_roles/migration.sql',
        ),
        'utf8',
      ),
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM users ORDER BY id')).rows,
      usersBeforeRoleRemoval.map((user) => ({
        ...user,
        role: [
          'technologist',
          'senior_technologist',
          'claims_manager',
        ].includes(user.role)
          ? 'designer'
          : user.role,
      })),
    );
    for (const [table, rows] of Object.entries(snapshotsBeforeRoleRemoval)) {
      assert.deepEqual(
        (await client.query(`SELECT * FROM ${table} ORDER BY 1`)).rows,
        rows,
      );
    }
    const targetId = usersBeforeRoleRemoval.find(
      (user) => user.role === 'technologist',
    ).id;
    for (const role of [
      'technologist',
      'senior_technologist',
      'claims_manager',
      'sales',
    ]) {
      await assert.rejects(
        client.query('UPDATE users SET role=$1 WHERE id=$2', [role, targetId]),
        (error) => error.code === '23514',
      );
      await assert.rejects(
        client.query(
          `INSERT INTO users (first_name, last_name, email, password_hash, role)
        VALUES ('Invalid', 'Role', $1, 'hash', $2)`,
          [`${role}@retired.test`, role],
        ),
        (error) => error.code === '23514',
      );
    }
    for (const role of ['admin', 'designer']) {
      await client.query(
        `INSERT INTO users (first_name, last_name, email, password_hash, role)
        VALUES ('Supported', 'Role', $1, 'hash', $2)`,
        [`${role}@supported.test`, role],
      );
    }
  } finally {
    await client.query('ROLLBACK');
    await client.query('SET search_path TO public');
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    client.release();
    await pool.end();
  }
});

test('required order assignments backfill missing links and enforce NOT NULL', async () => {
  const pool = new Pool({ connectionString: testUrl });
  const client = await pool.connect();
  const migrations = resolve(__dirname, '../prisma/migrations');
  const migrationName = '202611060001_required_order_assignments';
  try {
    for (const populated of [false, true]) {
      const schema = `required_assignments_${randomBytes(6).toString('hex')}`;
      try {
        await client.query(`CREATE SCHEMA ${schema}`);
        await client.query(`SET search_path TO ${schema}`);
        for (const name of readdirSync(migrations)
          .filter((name) => /^\d/.test(name) && name < migrationName)
          .sort()) {
          await client.query(
            readFileSync(resolve(migrations, name, 'migration.sql'), 'utf8'),
          );
        }
        const customerId = '11111111-1111-4111-8111-111111111111';
        const showroomId = '22222222-2222-4222-8222-222222222222';
        let before = [];
        if (populated) {
          const creator = (
            await client.query(`INSERT INTO users (first_name, last_name, email, password_hash, role)
            VALUES ('Тест', 'Миграция', 'required@migration.test', 'hash', 'admin') RETURNING id`)
          ).rows[0];
          await client.query(
            `INSERT INTO customers (id, customer_first_name, customer_last_name, phone_number)
            VALUES ($1, 'Имя', 'Фамилия', '+79990000000')`,
            [customerId],
          );
          await client.query(
            `INSERT INTO showrooms (id, code, name) VALUES ($1, 'EXISTING', 'Существующий салон')`,
            [showroomId],
          );
          for (const [customer, showroom] of [
            [null, null],
            [customerId, null],
            [null, showroomId],
            [customerId, showroomId],
          ]) {
            await client.query(
              `INSERT INTO orders (id, created_by_id, customer_id, showroom_id)
              VALUES (gen_random_uuid(), $1, $2, $3)`,
              [creator.id, customer, showroom],
            );
          }
          before = (await client.query('SELECT * FROM orders ORDER BY id'))
            .rows;
        }
        await client.query(
          readFileSync(
            resolve(migrations, migrationName, 'migration.sql'),
            'utf8',
          ),
        );
        const after = (await client.query('SELECT * FROM orders ORDER BY id'))
          .rows;
        assert.equal(after.length, before.length);
        assert.equal(
          (await client.query('SELECT count(*)::int AS count FROM customers'))
            .rows[0].count,
          populated ? 2 : 0,
        );
        assert.equal(
          (await client.query('SELECT count(*)::int AS count FROM showrooms'))
            .rows[0].count,
          populated ? 2 : 0,
        );
        for (const [index, order] of after.entries()) {
          assert.ok(order.customer_id);
          assert.ok(order.showroom_id);
          assert.deepEqual(order, {
            ...before[index],
            customer_id: before[index].customer_id ?? order.customer_id,
            showroom_id: before[index].showroom_id ?? order.showroom_id,
          });
          for (const column of ['customer_id', 'showroom_id']) {
            await assert.rejects(
              client.query(`UPDATE orders SET ${column}=NULL WHERE id=$1`, [
                order.id,
              ]),
              (error) => error.code === '23502',
            );
          }
        }
        if (populated) {
          const fallback = (
            await client.query('SELECT * FROM showrooms WHERE id<>$1', [
              showroomId,
            ])
          ).rows[0];
          assert.equal(fallback.name, 'Салон до миграции');
          assert.equal(fallback.is_active, true);
          assert.match(fallback.code, /^MIG-[A-F0-9]{28}$/);
          assert.ok(
            after.every(
              (order) =>
                order.showroom_id ===
                (before.find((row) => row.id === order.id).showroom_id ??
                  fallback.id),
            ),
          );
          const customer = (
            await client.query('SELECT * FROM customers WHERE id<>$1', [
              customerId,
            ])
          ).rows[0];
          assert.equal(customer.customer_last_name, 'Покупатель до миграции');
          assert.ok(
            after.every(
              (order) =>
                order.customer_id ===
                (before.find((row) => row.id === order.id).customer_id ??
                  customer.id),
            ),
          );
          await assert.rejects(
            client.query('DELETE FROM customers WHERE id=$1', [customerId]),
            (error) => error.code === '23503',
          );
          await assert.rejects(
            client.query('DELETE FROM showrooms WHERE id=$1', [showroomId]),
            (error) => error.code === '23503',
          );
        }
      } finally {
        await client.query('ROLLBACK');
        await client.query('SET search_path TO public');
        await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
});

test('delivery date migration backfills historical orders and enforces valid ranges', async () => {
  const pool = new Pool({ connectionString: testUrl });
  const client = await pool.connect();
  const schema = `delivery_range_${randomBytes(6).toString('hex')}`;
  try {
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET search_path TO ${schema}`);
    await client.query(
      'CREATE TABLE orders (id TEXT PRIMARY KEY, order_date DATE NOT NULL, address TEXT)',
    );
    await client.query(
      "INSERT INTO orders VALUES ('historical', '2024-02-01', 'Сохранённый адрес')",
    );
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202611070001_order_delivery_range/migration.sql',
        ),
        'utf8',
      ),
    );
    const {
      rows: [order],
    } = await client.query(
      'SELECT id, address, delivery_date_from::text, delivery_date_to::text FROM orders',
    );
    assert.deepEqual(order, {
      id: 'historical',
      address: 'Сохранённый адрес',
      delivery_date_from: '2024-03-02',
      delivery_date_to: '2024-03-09',
    });
    await assert.rejects(
      client.query("UPDATE orders SET delivery_date_to='2024-03-01'"),
      (error) => error.code === '23514',
    );
    await assert.rejects(
      client.query('UPDATE orders SET delivery_date_from=NULL'),
      (error) => error.code === '23502',
    );
    await client.query('UPDATE orders SET delivery_date_to=delivery_date_from');
  } finally {
    await client.query('ROLLBACK');
    await client.query('SET search_path TO public');
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    client.release();
    await pool.end();
  }
});

test('product type migration preserves legacy rows and restricts known types', async () => {
  const pool = new Pool({ connectionString: testUrl });
  const client = await pool.connect();
  const schema = `product_type_${randomBytes(6).toString('hex')}`;
  try {
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET search_path TO ${schema}`);
    await client.query(
      'CREATE TABLE orders (id TEXT PRIMARY KEY, comment TEXT)',
    );
    await client.query(
      "INSERT INTO orders VALUES ('legacy', 'Сохранить комментарий')",
    );
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202611080004_order_product_type/migration.sql',
        ),
        'utf8',
      ),
    );
    assert.deepEqual((await client.query('SELECT * FROM orders')).rows, [
      { id: 'legacy', comment: 'Сохранить комментарий', product_type: null },
    ]);
    for (const value of ['cabinetFurniture', 'bed']) {
      await client.query('UPDATE orders SET product_type=$1', [value]);
      assert.equal(
        (await client.query('SELECT product_type FROM orders')).rows[0]
          .product_type,
        value,
      );
    }
    await assert.rejects(
      client.query("UPDATE orders SET product_type='unknown'"),
      (error) => error.code === '23514',
    );
  } finally {
    await client.query('ROLLBACK');
    await client.query('SET search_path TO public');
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    client.release();
    await pool.end();
  }
});

test('informational lifting migration preserves values and payments, and rolls back incompatible totals', async () => {
  const pool = new Pool({ connectionString: testUrl });
  const client = await pool.connect();
  const migration = readFileSync(
    resolve(
      __dirname,
      '../prisma/migrations/202611090001_informational_order_lifting/migration.sql',
    ),
    'utf8',
  );
  try {
    for (const variant of ['compatible', 'mismatch', 'other']) {
      const schema = `lifting_info_${randomBytes(6).toString('hex')}`;
      try {
        await client.query(`CREATE SCHEMA ${schema}`);
        await client.query(`SET search_path TO ${schema}`);
        await client.query(`
          CREATE TABLE orders (id INT PRIMARY KEY, version INT DEFAULT 0, updated_at TIMESTAMPTZ DEFAULT '2020-01-01');
          CREATE TABLE contracts (id INT PRIMARY KEY, order_id INT REFERENCES orders(id), kind TEXT,
            total_amount NUMERIC(12,2), version INT DEFAULT 0, issued_at TIMESTAMPTZ DEFAULT '2020-01-01',
            mandatory_issued_at TIMESTAMPTZ DEFAULT '2020-01-01', updated_at TIMESTAMPTZ DEFAULT '2020-01-01');
          CREATE TABLE service_contract_lines (id INT PRIMARY KEY, contract_id INT REFERENCES contracts(id), kind TEXT, line_total NUMERIC(12,2));
          CREATE TABLE contract_payments (id INT PRIMARY KEY, contract_id INT REFERENCES contracts(id), amount NUMERIC(12,2));
          INSERT INTO orders(id) VALUES (1),(2);
          INSERT INTO contracts(id,order_id,kind,total_amount) VALUES (1,1,'services',150.25),(2,2,'services',0);
          INSERT INTO service_contract_lines VALUES (1,1,'delivery',100),(2,1,'assembly',20),(3,1,'lifting',30.25),(4,2,'lifting',0);
          INSERT INTO contract_payments VALUES (1,1,150.25);
        `);
        if (variant === 'mismatch')
          await client.query(
            'UPDATE contracts SET total_amount=160 WHERE id=1',
          );
        if (variant === 'other')
          await client.query(
            "UPDATE service_contract_lines SET kind='other' WHERE id=2",
          );
        const snapshot = async () => {
          const rows = [];
          for (const table of [
            'orders',
            'contracts',
            'service_contract_lines',
            'contract_payments',
          ]) {
            rows.push(
              (await client.query(`SELECT * FROM ${table} ORDER BY id`)).rows,
            );
          }
          return rows;
        };
        const before = await snapshot();
        if (variant !== 'compatible') {
          await assert.rejects(
            client.query(migration),
            /Existing data was not changed/,
          );
          await client.query('ROLLBACK');
          assert.deepEqual(await snapshot(), before);
          continue;
        }
        await client.query(migration);
        const [orders, contracts, lines, payments] = await snapshot();
        assert.deepEqual(
          orders.map((row) => [row.lifting_cost, row.version]),
          [
            ['30.25', 1],
            ['0.00', 0],
          ],
        );
        assert.deepEqual(payments, before[3]);
        assert.equal(contracts[0].total_amount, '120.00');
        assert.equal(contracts[0].version, 1);
        assert.equal(contracts[0].issued_at, null);
        assert.equal(contracts[0].mandatory_issued_at, null);
        assert.deepEqual(contracts[1], before[1][1]);
        assert.deepEqual(
          lines,
          before[2].filter((line) => line.kind !== 'lifting'),
        );
        assert.equal(
          (
            await client.query(`SELECT sum(p.amount)-c.total_amount AS overpayment
          FROM contracts c JOIN contract_payments p ON p.contract_id=c.id WHERE c.id=1 GROUP BY c.id`)
          ).rows[0].overpayment,
          '30.25',
        );
        await assert.rejects(
          client.query(
            "INSERT INTO service_contract_lines VALUES (5,1,'lifting',1)",
          ),
          /service_contract_lines_no_lifting/,
        );
        await assert.rejects(
          client.query('UPDATE orders SET lifting_cost=-1 WHERE id=1'),
          /orders_lifting_cost_nonnegative/,
        );
      } finally {
        await client.query('ROLLBACK');
        await client.query('SET search_path TO public');
        await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
});

test('mattress catalogue migration preserves historical order and mattress data', async () => {
  const pool = new Pool({ connectionString: testUrl });
  const client = await pool.connect();
  const schema = `mattress_catalogue_${randomBytes(6).toString('hex')}`;
  try {
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET search_path TO ${schema}`);
    await client.query(`CREATE TABLE orders (id UUID PRIMARY KEY, comment TEXT, version INTEGER);
      CREATE TABLE mattress_contract_details (contract_id UUID PRIMARY KEY, series TEXT, width_mm INTEGER, length_mm INTEGER, cover TEXT, quantity INTEGER, unit_price NUMERIC(12,2));
      INSERT INTO orders VALUES ('10000000-0000-4000-8000-000000000001','Исторический заказ',9);
      INSERT INTO mattress_contract_details VALUES ('20000000-0000-4000-8000-000000000001','Старая серия',800,2000,'Старый чехол',2,12345.67);`);
    const before = await client.query('SELECT * FROM orders');
    const details = await client.query(
      'SELECT * FROM mattress_contract_details',
    );
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202611100001_mattress_catalogue/migration.sql',
        ),
        'utf8',
      ),
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM orders')).rows,
      before.rows,
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM mattress_contract_details')).rows,
      details.rows,
    );
    assert.equal(
      (
        await client.query(
          'SELECT count(*)::int AS count FROM mattress_variants',
        )
      ).rows[0].count,
      504,
    );
    assert.equal(
      (await client.query('SELECT count(*)::int AS count FROM mattress_models'))
        .rows[0].count,
      14,
    );
  } finally {
    await client.query('ROLLBACK');
    await client.query('SET search_path TO public');
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    client.release();
    await pool.end();
  }
});

test('order catalogue migration preserves historical mattress snapshots without guessing links', async () => {
  const pool = new Pool({ connectionString: testUrl });
  const client = await pool.connect();
  const schema = `mattress_link_${randomBytes(6).toString('hex')}`;
  try {
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET search_path TO ${schema}`);
    await client.query('CREATE TABLE mattress_variants (id UUID PRIMARY KEY)');
    await client.query(
      'CREATE TABLE mattress_contract_details (contract_id UUID PRIMARY KEY, series VARCHAR(255), width_mm INT, length_mm INT, cover VARCHAR(255), quantity INT, unit_price NUMERIC(12,2))',
    );
    await client.query(
      "INSERT INTO mattress_contract_details VALUES ('11111111-1111-4111-8111-111111111111', 'Историческая серия', 900, 1950, 'Исторический чехол', 2, 12345.67)",
    );
    const before = (
      await client.query('SELECT * FROM mattress_contract_details')
    ).rows[0];
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202611110001_order_mattress_catalogue/migration.sql',
        ),
        'utf8',
      ),
    );
    const after = (
      await client.query('SELECT * FROM mattress_contract_details')
    ).rows[0];
    assert.deepEqual(after, {
      ...before,
      catalogue_variant_id: null,
      model_name: null,
      model_description: null,
    });
  } finally {
    await client.query('SET search_path TO public');
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    client.release();
    await pool.end();
  }
});

test('contract variable migration preserves historical revisions and enforces stable keys and active usage', async () => {
  const pool = new Pool({ connectionString: testUrl });
  const client = await pool.connect();
  const schema = `contract_variables_${randomBytes(6).toString('hex')}`;
  try {
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET search_path TO ${schema}`);
    await client.query(
      'CREATE TABLE contract_documents (id UUID PRIMARY KEY, template_version TEXT, content_hash TEXT)',
    );
    await client.query(
      "INSERT INTO contract_documents VALUES ('11111111-1111-4111-8111-111111111111', 'historical', 'unchanged')",
    );
    const before = (await client.query('SELECT * FROM contract_documents'))
      .rows[0];
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202611120001_contract_template_variables/migration.sql',
        ),
        'utf8',
      ),
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM contract_documents')).rows[0],
      { ...before, variables_snapshot: null },
    );
    await assert.rejects(
      client.query(
        "UPDATE contract_documents SET variables_snapshot='[]'::jsonb",
      ),
      { code: '23514' },
    );
    await client.query(
      "INSERT INTO contract_template_variables(id,key,label,type,value) VALUES ('22222222-2222-4222-8222-222222222222','custom_warranty','Гарантия','number','24')",
    );
    for (const sql of [
      "UPDATE contract_template_variables SET key='custom_changed'",
      "UPDATE contract_template_variables SET type='text'",
      "UPDATE contract_template_variables SET value='1e2'",
    ])
      await assert.rejects(client.query(sql), { code: '23514' });
    await client.query(
      'INSERT INTO contract_template_states(id,storage_reference,content_hash) VALUES ($1,$2,$3)',
      ['furniture', `${'a'.repeat(64)}.docx`, 'a'.repeat(64)],
    );
    await client.query(
      "INSERT INTO contract_template_variable_usages VALUES ('furniture','22222222-2222-4222-8222-222222222222')",
    );
    await assert.rejects(
      client.query('DELETE FROM contract_template_variables'),
      { code: '23503' },
    );
    await client.query('DELETE FROM contract_template_states');
    assert.equal(
      (
        await client.query(
          'SELECT count(*)::int AS count FROM contract_template_variable_usages',
        )
      ).rows[0].count,
      0,
    );
    await client.query('DELETE FROM contract_template_variables');
    assert.deepEqual(
      (await client.query('SELECT * FROM contract_documents')).rows[0],
      { ...before, variables_snapshot: null },
    );
  } finally {
    await client.query('SET search_path TO public');
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    client.release();
    await pool.end();
  }
});

test('template history migration preserves current state and records unknown legacy authors honestly', async () => {
  const pool = new Pool({ connectionString: testUrl });
  const client = await pool.connect();
  const schema = `template_history_${randomBytes(6).toString('hex')}`;
  try {
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET search_path TO ${schema}`);
    await client.query('CREATE TABLE users (id BIGINT PRIMARY KEY)');
    await client.query(
      'CREATE TABLE contract_template_states (id VARCHAR(64) PRIMARY KEY, version INT NOT NULL, storage_reference VARCHAR(100) NOT NULL, content_hash VARCHAR(64) NOT NULL, updated_at TIMESTAMPTZ NOT NULL)',
    );
    await client.query(
      "INSERT INTO contract_template_states VALUES ('furniture', 7, 'legacy.docx', repeat('a',64), '2026-11-11T12:00:00Z')",
    );
    const before = (
      await client.query('SELECT * FROM contract_template_states')
    ).rows;
    await client.query(
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/202611120002_contract_template_history/migration.sql',
        ),
        'utf8',
      ),
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM contract_template_states')).rows,
      before,
    );
    const row = (
      await client.query('SELECT * FROM contract_template_revisions')
    ).rows[0];
    assert.equal(row.version, 7);
    assert.equal(row.storage_reference, 'legacy.docx');
    assert.equal(row.publisher_name, null);
    assert.equal(row.published_by_id, null);
    assert.equal(row.original_filename, null);
    assert.equal(row.published_at.toISOString(), '2026-11-11T12:00:00.000Z');
    await client.query('INSERT INTO users VALUES (42)');
    await client.query(
      "UPDATE contract_template_revisions SET published_by_id=42, publisher_name='Исторический автор'",
    );
    await client.query('DELETE FROM users WHERE id=42');
    const orphaned = (
      await client.query('SELECT * FROM contract_template_revisions')
    ).rows[0];
    assert.equal(orphaned.published_by_id, null);
    assert.equal(orphaned.publisher_name, 'Исторический автор');
    await assert.rejects(client.query('DELETE FROM contract_template_states'), {
      code: '23503',
    });
    await assert.rejects(
      client.query('UPDATE contract_template_revisions SET version=-1'),
      { code: '23514' },
    );
    await assert.rejects(
      client.query(
        'UPDATE contract_template_revisions SET restored_from_version=-1',
      ),
      { code: '23514' },
    );
    assert.equal(
      (
        await client.query(
          'SELECT count(*)::int AS count FROM contract_template_revisions',
        )
      ).rows[0].count,
      1,
    );
  } finally {
    await client.query('SET search_path TO public');
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    client.release();
    await pool.end();
  }
});

test('seller placeholder settings migration adds nullable values and preserves legacy settings and snapshots', async () => {
  const pool = new Pool({ connectionString: testUrl });
  const client = await pool.connect();
  const schema = `seller_settings_${randomBytes(6).toString('hex')}`;
  try {
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET search_path TO ${schema}`);
    await client.query(
      'CREATE TABLE factory_settings (id INTEGER PRIMARY KEY, seller_legal_name TEXT, version INTEGER)',
    );
    await client.query(
      "INSERT INTO factory_settings VALUES (1, 'Существующая компания', 7)",
    );
    await client.query(
      'CREATE TABLE contract_documents (id INTEGER PRIMARY KEY, seller_snapshot JSONB, variables_snapshot JSONB)',
    );
    await client.query(
      `INSERT INTO contract_documents VALUES (1, '{"bik":"старый БИК"}', '{"seller_bik":"старый БИК"}')`,
    );
    const documents = (await client.query('SELECT * FROM contract_documents'))
      .rows;
    const migration = readFileSync(
      resolve(
        'prisma/migrations/202611150001_seller_placeholder_settings/migration.sql',
      ),
      'utf8',
    );
    await client.query(migration);
    const settings = (await client.query('SELECT * FROM factory_settings'))
      .rows[0];
    assert.equal(settings.seller_legal_name, 'Существующая компания');
    assert.equal(settings.version, 7);
    for (const key of [
      'seller_inn_kpp',
      'seller_ogrn',
      'seller_bik',
      'seller_correspondent_account',
      'seller_settlement_account',
      'seller_bank_name',
      'seller_legal_address',
      'seller_phone_numbers',
    ])
      assert.equal(settings[key], null);
    assert.deepEqual(
      (await client.query('SELECT * FROM contract_documents')).rows,
      documents,
    );
  } finally {
    await client.query('ROLLBACK');
    await client.query('SET search_path TO public');
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    client.release();
    await pool.end();
  }
});
