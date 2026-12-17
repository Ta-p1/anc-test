import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import { DbPool } from '../db';

const ORDER_ID = '11111111-1111-4111-8111-111111111111';

describe('Admin Orders API (/api/admin/orders)', () => {
  it('GET /api/admin/orders validates query params and returns masked PII with daily summary', async () => {
    const badApp = createApp({ query: vi.fn(), connect: vi.fn() });
    const badRes = await request(badApp).get(
      '/api/admin/orders?date=2026-02-30&status=unknown&per_page=15',
    );
    expect(badRes.status).toBe(400);
    expect(badRes.body.details.map((d: { field: string }) => d.field)).toEqual(
      expect.arrayContaining(['date', 'status', 'per_page']),
    );

    const db: DbPool = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('COUNT(*) FILTER')) {
          return {
            rows: [
              { total: 4, placed_order: 2, paid: 1, policy_issued: 1, cancelled: 0 },
            ],
          };
        }
        if (sql.includes('SELECT COUNT(*)::int AS total FROM orders')) {
          return { rows: [{ total: 1 }] };
        }
        return {
          rows: [
            {
              id: ORDER_ID,
              order_number: 'ORD-20261216-AA1122',
              status: 'placed_order',
              buyer_full_name: 'สมชาย ใจดี',
              buyer_email: 'somchai@example.com',
              buyer_phone: '0812345678',
              total_amount: '2980.00',
              plan_count: 2,
              insured_count: 3,
              ordered_at: '2026-12-16T10:00:00.000Z',
              updated_at: '2026-12-16T10:00:00.000Z',
              paid_at: null,
              policy_issued_at: null,
              cancelled_at: null,
            },
          ],
        };
      }) as DbPool['query'],
      connect: vi.fn(),
    };

    const res = await request(createApp(db)).get(
      '/api/admin/orders?date=2026-12-16&status=placed_order',
    );
    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({
      total: 4,
      placed_order: 2,
      paid: 1,
      policy_issued: 1,
      cancelled: 0,
    });
    expect(res.body.data[0].buyer).toEqual({
      full_name: 'สมชาย ใจดี',
      email: 's***@example.com',
      phone: '08x-xxx-5678',
    });
    expect(res.body.data[0].plan_count).toBe(2);
    expect(res.body.data[0].insured_count).toBe(3);
  });

  it('GET /api/admin/orders filters by payment date range (paid_from, paid_to) and rejects inverted range', async () => {
    const appWithNoopDb = createApp({ query: vi.fn(), connect: vi.fn() });

    const invalidDatesRes = await request(appWithNoopDb).get(
      '/api/admin/orders?paid_from=2026-02-30&paid_to=not-a-date',
    );
    expect(invalidDatesRes.status).toBe(400);
    expect(
      invalidDatesRes.body.details.map((d: { field: string }) => d.field),
    ).toEqual(expect.arrayContaining(['paid_from', 'paid_to']));

    const invertedRes = await request(appWithNoopDb).get(
      '/api/admin/orders?paid_from=2026-12-20&paid_to=2026-12-15',
    );
    expect(invertedRes.status).toBe(400);
    expect(invertedRes.body.details).toEqual([
      {
        field: 'paid_from',
        message: 'paid_from must not be after paid_to',
      },
    ]);

    const capturedCalls: Array<{ sql: string; params: unknown[] }> = [];
    const db: DbPool = {
      query: vi.fn(async (sql: string, params: unknown[] = []) => {
        capturedCalls.push({ sql, params });
        if (sql.includes('COUNT(*) FILTER')) {
          return {
            rows: [
              { total: 1, placed_order: 0, paid: 1, policy_issued: 0, cancelled: 0 },
            ],
          };
        }
        if (sql.includes('SELECT COUNT(*)::int AS total FROM orders')) {
          return { rows: [{ total: 1 }] };
        }
        return {
          rows: [
            {
              id: ORDER_ID,
              order_number: 'ORD-20261217-BB3344',
              status: 'paid',
              buyer_full_name: 'กานดา รักสุขภาพ',
              buyer_email: 'kanda@example.com',
              buyer_phone: '0898765432',
              total_amount: '990.00',
              plan_count: 1,
              insured_count: 1,
              ordered_at: '2026-12-15T10:00:00.000Z',
              updated_at: '2026-12-17T03:00:00.000Z',
              paid_at: '2026-12-17T03:00:00.000Z',
              policy_issued_at: null,
              cancelled_at: null,
            },
          ],
        };
      }) as DbPool['query'],
      connect: vi.fn(),
    };

    const okRes = await request(createApp(db)).get(
      '/api/admin/orders?paid_from=2026-12-16&paid_to=2026-12-17',
    );
    expect(okRes.status).toBe(200);
    expect(okRes.body.summary.paid).toBe(1);
    expect(okRes.body.data).toHaveLength(1);

    for (const call of capturedCalls) {
      expect(call.sql).toContain('o.paid_at >=');
      expect(call.sql).toContain('o.paid_at <');
      expect(call.params.slice(0, 2)).toEqual(['2026-12-16', '2026-12-17']);
    }
  });

  it('GET /api/admin/orders/:id returns 404 when missing and full unmasked PII when found', async () => {
    const emptyDb: DbPool = {
      query: vi.fn(async () => ({ rows: [] })) as unknown as DbPool['query'],
      connect: vi.fn(),
    };
    const notFound = await request(createApp(emptyDb)).get(
      `/api/admin/orders/${ORDER_ID}`,
    );
    expect(notFound.status).toBe(404);

    const db: DbPool = {
      query: vi.fn(async () => ({
        rows: [
          {
            id: ORDER_ID,
            order_number: 'ORD-20261216-AA1122',
            status: 'paid',
            ordered_at: '2026-12-16T10:00:00.000Z',
            updated_at: '2026-12-16T10:05:00.000Z',
            paid_at: '2026-12-16T10:05:00.000Z',
            policy_issued_at: null,
            cancelled_at: null,
            total_amount: '990.00',
            buyer_full_name: 'สมชาย ใจดี',
            buyer_email: 'somchai@example.com',
            buyer_phone: '0812345678',
            buyer_shipping_address: '123 ถ.สุขุมวิท กรุงเทพฯ',
            items: [
              {
                id: 'op-1',
                plan_id: 'p-1',
                plan_name: 'PA Basic',
                insurer_name: 'ประกันภัย A',
                category: 'PA',
                subtotal_amount: 990,
                insured_persons: [
                  {
                    id: 'oip-1',
                    national_id: '1100500123456',
                    full_name: 'สมหญิง ใจดี',
                    date_of_birth: '1995-05-10',
                    age_at_purchase: 31,
                    premium_amount: 990,
                  },
                ],
              },
            ],
          },
        ],
      })) as unknown as DbPool['query'],
      connect: vi.fn(),
    };

    const res = await request(createApp(db)).get(`/api/admin/orders/${ORDER_ID}`);
    expect(res.status).toBe(200);
    expect(res.body.buyer.email).toBe('somchai@example.com');
    expect(res.body.buyer.phone).toBe('0812345678');
    expect(res.body.items[0].insured_persons[0].national_id).toBe('1100500123456');
  });

  it('PATCH /api/admin/orders/:id/status enforces state machine transitions', async () => {
    let currentStatus = 'placed_order';
    const client = {
      query: vi.fn(async (sql: string, params?: unknown[]) => {
        if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
          return { rows: [] };
        }
        if (sql.includes('FOR UPDATE')) {
          return { rows: [{ status: currentStatus }] };
        }
        if (sql.startsWith('UPDATE orders')) {
          currentStatus = params?.[1] as string;
          return { rows: [] };
        }
        return {
          rows: [
            {
              id: ORDER_ID,
              order_number: 'ORD-20261216-AA1122',
              status: currentStatus,
              ordered_at: '2026-12-16T10:00:00.000Z',
              updated_at: '2026-12-16T10:10:00.000Z',
              paid_at: '2026-12-16T10:05:00.000Z',
              policy_issued_at:
                currentStatus === 'policy_issued'
                  ? '2026-12-16T10:10:00.000Z'
                  : null,
              cancelled_at: null,
              total_amount: '990.00',
              buyer_full_name: 'สมชาย ใจดี',
              buyer_email: 'somchai@example.com',
              buyer_phone: '0812345678',
              buyer_shipping_address: '123 ถ.สุขุมวิท กรุงเทพฯ',
              items: [],
            },
          ],
        };
      }),
      release: vi.fn(),
    };

    const db: DbPool = {
      query: vi.fn(),
      connect: vi.fn(async () => client as never),
    };
    const app = createApp(db);

    // Invalid jump: placed_order -> policy_issued
    const skipRes = await request(app)
      .patch(`/api/admin/orders/${ORDER_ID}/status`)
      .send({ status: 'policy_issued' });
    expect(skipRes.status).toBe(422);

    // Valid: placed_order -> paid
    const paidRes = await request(app)
      .patch(`/api/admin/orders/${ORDER_ID}/status`)
      .send({ status: 'paid' });
    expect(paidRes.status).toBe(200);
    expect(paidRes.body.status).toBe('paid');

    // Valid: paid -> policy_issued
    const issueRes = await request(app)
      .patch(`/api/admin/orders/${ORDER_ID}/status`)
      .send({ status: 'policy_issued' });
    expect(issueRes.status).toBe(200);
    expect(issueRes.body.status).toBe('policy_issued');

    // Terminal state check: policy_issued -> cancelled rejected
    const terminalRes = await request(app)
      .patch(`/api/admin/orders/${ORDER_ID}/status`)
      .send({ status: 'cancelled' });
    expect(terminalRes.status).toBe(422);
  });
});
