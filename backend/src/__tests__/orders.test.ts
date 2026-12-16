import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import { DbPool } from '../db';

const PLAN_ID_1 = '11111111-1111-4111-8111-111111111111';
const PLAN_ID_2 = '22222222-2222-4222-8222-222222222222';

function createMockClient(queryImpl: (sql: string, params?: unknown[]) => unknown) {
  return {
    query: vi.fn(async (sql: string, params?: unknown[]) =>
      queryImpl(sql, params),
    ),
    release: vi.fn(),
  };
}

describe('POST /api/orders', () => {
  it('returns 400 with field-level details on invalid buyer and insured_persons input', async () => {
    const db: DbPool = {
      query: vi.fn(),
      connect: vi.fn(),
    };
    const app = createApp(db);

    const res = await request(app)
      .post('/api/orders')
      .send({
        buyer: {
          full_name: '',
          email: 'not-an-email',
          phone: '12345',
          shipping_address: '',
        },
        items: [
          {
            plan_id: 'invalid-uuid',
            insured_persons: [
              {
                national_id: '123456789012',
                full_name: 'Somchai',
                date_of_birth: '2099-01-01',
              },
            ],
          },
        ],
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
    const fields = res.body.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(
      expect.arrayContaining([
        'buyer.full_name',
        'buyer.email',
        'buyer.phone',
        'buyer.shipping_address',
        'items[0].plan_id',
        'items[0].insured_persons[0].national_id',
        'items[0].insured_persons[0].date_of_birth',
      ]),
    );
  });

  it('rejects duplicate national_id within the same plan in the same order', async () => {
    const db: DbPool = {
      query: vi.fn(),
      connect: vi.fn(),
    };
    const app = createApp(db);

    const res = await request(app)
      .post('/api/orders')
      .send({
        buyer: {
          full_name: 'สมชาย ใจดี',
          email: 'somchai@example.com',
          phone: '0812345678',
          shipping_address: '123 ถนนสุขุมวิท กรุงเทพฯ 10110',
        },
        items: [
          {
            plan_id: PLAN_ID_1,
            insured_persons: [
              {
                national_id: '1234567890457',
                full_name: 'สมชาย ใจดี',
                date_of_birth: '1995-01-15',
              },
              {
                national_id: '1234567890457',
                full_name: 'สมชาย ใจดี',
                date_of_birth: '1995-01-15',
              },
            ],
          },
        ],
      });

    expect(res.status).toBe(422);
    expect(res.body).toEqual({
      error: 'Validation failed',
      details: [
        {
          field: 'items[0].insured_persons[1].national_id',
          message: 'Duplicate national_id within the same plan',
        },
      ],
    });
  });

  it('rejects with 422 and exact field path when age is outside plan premium tiers', async () => {
    const client = createMockClient((sql) => {
      if (sql.includes('FROM insurance_plans p')) {
        return {
          rows: [
            {
              id: PLAN_ID_1,
              name: 'PA Basic',
              category: 'PA',
              insurer_name: 'ประกันภัย A',
            },
          ],
        };
      }
      if (sql.includes('FROM plan_premium_tiers')) {
        return {
          rows: [
            { min_age: 15, max_age: 40, premium_amount: '990.00' },
            { min_age: 41, max_age: 60, premium_amount: '1290.00' },
          ],
        };
      }
      return { rows: [] };
    });

    const db: DbPool = {
      query: vi.fn(),
      connect: vi.fn(async () => client as never),
    };
    const app = createApp(db);

    const res = await request(app)
      .post('/api/orders')
      .send({
        buyer: {
          full_name: 'สมชาย ใจดี',
          email: 'somchai@example.com',
          phone: '0812345678',
          shipping_address: '123 ถนนสุขุมวิท กรุงเทพฯ 10110',
        },
        items: [
          {
            plan_id: PLAN_ID_1,
            insured_persons: [
              {
                national_id: '1234567890457',
                full_name: 'เด็กชาย ทดสอบ',
                date_of_birth: '2020-01-01', // age ~6, outside 15-60
              },
            ],
          },
        ],
      });

    expect(res.status).toBe(422);
    expect(res.body.error).toBe('Validation failed');
    expect(res.body.details[0].field).toBe(
      'items[0].insured_persons[0].date_of_birth',
    );
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(client.release).toHaveBeenCalled();
  });

  it('creates order in transaction, ignores client prices, allows same national_id across different plans, and masks PII in response', async () => {
    let orderPlanSeq = 0;
    let insuredSeq = 0;
    let orderInsuredSeq = 0;

    const client = createMockClient((sql, params) => {
      if (sql.includes('FROM insurance_plans p')) {
        const planId = params?.[0];
        if (planId === PLAN_ID_1) {
          return {
            rows: [
              {
                id: PLAN_ID_1,
                name: 'PA Basic',
                category: 'PA',
                insurer_name: 'ประกันภัย A',
              },
            ],
          };
        }
        return {
          rows: [
            {
              id: PLAN_ID_2,
              name: 'Travel Asia',
              category: 'Travel',
              insurer_name: 'ประกันภัย B',
            },
          ],
        };
      }
      if (sql.includes('FROM plan_premium_tiers')) {
        const planId = params?.[0];
        if (planId === PLAN_ID_1) {
          return {
            rows: [{ min_age: 15, max_age: 60, premium_amount: '990.00' }],
          };
        }
        return {
          rows: [{ min_age: 1, max_age: 70, premium_amount: '690.00' }],
        };
      }
      if (sql.includes('INSERT INTO orders')) {
        return {
          rows: [
            {
              id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
              order_number: params?.[0],
              status: 'placed_order',
              ordered_at: '2026-12-16T14:30:00.000Z',
            },
          ],
        };
      }
      if (sql.includes('INSERT INTO order_plans')) {
        orderPlanSeq += 1;
        return { rows: [{ id: `op-${orderPlanSeq}` }] };
      }
      if (sql.includes('INSERT INTO insured_persons')) {
        insuredSeq += 1;
        return { rows: [{ id: `ip-${insuredSeq}` }] };
      }
      if (sql.includes('INSERT INTO order_insured_persons')) {
        orderInsuredSeq += 1;
        return { rows: [{ id: `oip-${orderInsuredSeq}` }] };
      }
      return { rows: [] };
    });

    const db: DbPool = {
      query: vi.fn(),
      connect: vi.fn(async () => client as never),
    };
    const app = createApp(db);

    const res = await request(app)
      .post('/api/orders')
      .send({
        total_amount: 1, // client-sent price must be ignored
        buyer: {
          full_name: 'สมชาย ใจดี',
          email: 'somchai@example.com',
          phone: '0812345678',
          shipping_address: '123 ถนนสุขุมวิท กรุงเทพฯ 10110',
        },
        items: [
          {
            plan_id: PLAN_ID_1,
            subtotal_amount: 1,
            insured_persons: [
              {
                national_id: '1234567890457',
                full_name: 'สมชาย ใจดี',
                date_of_birth: '1995-01-15',
                premium_amount: 1,
              },
            ],
          },
          {
            plan_id: PLAN_ID_2,
            insured_persons: [
              {
                national_id: '1234567890457', // same national_id on different plan is allowed
                full_name: 'สมชาย ใจดี',
                date_of_birth: '1995-01-15',
              },
            ],
          },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('placed_order');
    expect(res.body.total_amount).toBe(1680); // 990 + 690
    expect(res.body.buyer).toEqual({
      full_name: 'สมชาย ใจดี',
      email: 's***@example.com',
      phone: '08x-xxx-5678',
      shipping_address: '123 ถนนสุขุมวิท กรุงเทพฯ 10110',
    });
    expect(res.body.items[0].subtotal_amount).toBe(990);
    expect(res.body.items[0].insured_persons[0].national_id).toBe(
      '1-xxxx-xxxxx-45-7',
    );
    expect(res.body.items[0].insured_persons[0].premium_amount).toBe(990);
    expect(res.body.items[1].subtotal_amount).toBe(690);
    expect(client.query).toHaveBeenCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalled();

    // Verify DB received unmasked PII
    const insertOrderCall = client.query.mock.calls.find(([sql]) =>
      String(sql).includes('INSERT INTO orders'),
    );
    expect(insertOrderCall?.[1]).toEqual(
      expect.arrayContaining(['somchai@example.com', '0812345678', 1680]),
    );
  });

  it('rejects invalid Thai national_id checksum and non-0 phone prefix with 400', async () => {
    const db: DbPool = {
      query: vi.fn(),
      connect: vi.fn(),
    };
    const app = createApp(db);

    const res = await request(app)
      .post('/api/orders')
      .send({
        buyer: {
          full_name: 'สมชาย ใจดี',
          email: 'somchai@example.com',
          phone: '1812345678',
          shipping_address: '123 ถนนสุขุมวิท กรุงเทพฯ 10110',
        },
        items: [
          {
            plan_id: PLAN_ID_1,
            insured_persons: [
              {
                national_id: '1234567890456', // bad Mod-11 checksum
                full_name: 'สมชาย ใจดี',
                date_of_birth: '1995-01-15',
              },
            ],
          },
        ],
      });

    expect(res.status).toBe(400);
    const fields = res.body.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(
      expect.arrayContaining([
        'buyer.phone',
        'items[0].insured_persons[0].national_id',
      ]),
    );
  });

  it('rejects duplicate plan_id and conflicting person details across plans with 422', async () => {
    const db: DbPool = {
      query: vi.fn(),
      connect: vi.fn(),
    };
    const app = createApp(db);

    const dupPlanRes = await request(app)
      .post('/api/orders')
      .send({
        buyer: {
          full_name: 'สมชาย ใจดี',
          email: 'somchai@example.com',
          phone: '0812345678',
          shipping_address: '123 ถนนสุขุมวิท กรุงเทพฯ 10110',
        },
        items: [
          {
            plan_id: PLAN_ID_1,
            insured_persons: [
              {
                national_id: '1234567890457',
                full_name: 'สมชาย ใจดี',
                date_of_birth: '1995-01-15',
              },
            ],
          },
          {
            plan_id: PLAN_ID_1,
            insured_persons: [
              {
                national_id: '1234567890457',
                full_name: 'สมชาย ใจดี',
                date_of_birth: '1995-01-15',
              },
            ],
          },
        ],
      });

    expect(dupPlanRes.status).toBe(422);
    expect(dupPlanRes.body.details.map((d: { field: string }) => d.field)).toContain(
      'items[1].plan_id',
    );

    const conflictRes = await request(app)
      .post('/api/orders')
      .send({
        buyer: {
          full_name: 'สมชาย ใจดี',
          email: 'somchai@example.com',
          phone: '0812345678',
          shipping_address: '123 ถนนสุขุมวิท กรุงเทพฯ 10110',
        },
        items: [
          {
            plan_id: PLAN_ID_1,
            insured_persons: [
              {
                national_id: '1234567890457',
                full_name: 'สมชาย ใจดี',
                date_of_birth: '1995-01-15',
              },
            ],
          },
          {
            plan_id: PLAN_ID_2,
            insured_persons: [
              {
                national_id: '1234567890457',
                full_name: 'ชื่อไม่ตรงกัน',
                date_of_birth: '1995-01-15',
              },
            ],
          },
        ],
      });

    expect(conflictRes.status).toBe(422);
    expect(conflictRes.body.details[0].field).toBe(
      'items[1].insured_persons[0].national_id',
    );
  });

  it('sums decimal premiums in integer satang without floating-point drift', async () => {
    const client = createMockClient((sql, params) => {
      if (sql.includes('FROM insurance_plans p')) {
        const planId = params?.[0];
        return {
          rows: [
            {
              id: planId,
              name: planId === PLAN_ID_1 ? 'Plan 1' : 'Plan 2',
              category: 'PA',
              insurer_name: 'ประกันภัย A',
            },
          ],
        };
      }
      if (sql.includes('FROM plan_premium_tiers')) {
        const planId = params?.[0];
        return {
          rows: [
            {
              min_age: 1,
              max_age: 80,
              premium_amount: planId === PLAN_ID_1 ? '100.10' : '200.20',
            },
          ],
        };
      }
      if (sql.includes('INSERT INTO orders')) {
        return {
          rows: [
            {
              id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
              order_number: params?.[0],
              status: 'placed_order',
              ordered_at: '2026-12-16T14:30:00.000Z',
            },
          ],
        };
      }
      return { rows: [{ id: 'row-1' }] };
    });

    const db: DbPool = {
      query: vi.fn(),
      connect: vi.fn(async () => client as never),
    };
    const res = await request(createApp(db))
      .post('/api/orders')
      .send({
        buyer: {
          full_name: 'สมชาย ใจดี',
          email: 'somchai@example.com',
          phone: '0812345678',
          shipping_address: '123 ถนนสุขุมวิท กรุงเทพฯ 10110',
        },
        items: [
          {
            plan_id: PLAN_ID_1,
            insured_persons: [
              {
                national_id: '1234567890457',
                full_name: 'สมชาย ใจดี',
                date_of_birth: '1995-01-15',
              },
            ],
          },
          {
            plan_id: PLAN_ID_2,
            insured_persons: [
              {
                national_id: '1234567890457',
                full_name: 'สมชาย ใจดี',
                date_of_birth: '1995-01-15',
              },
            ],
          },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.total_amount).toBe(300.3);
  });
});
