import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import { DbPool } from '../db';

const PLAN_ID = '11111111-1111-4111-8111-111111111111';
const INSURER_ID = '22222222-2222-4222-8222-222222222222';
const COV_ID_1 = '33333333-3333-4333-8333-333333333333';
const COV_ID_2 = '44444444-4444-4444-8444-444444444444';

function createMockDb(queryImpl: (sql: string, params?: unknown[]) => unknown): DbPool {
  return {
    query: vi.fn(async (sql: string, params?: unknown[]) =>
      queryImpl(sql, params),
    ) as DbPool['query'],
    connect: vi.fn(),
  };
}

describe('GET /api/plans', () => {
  it('validates query parameters and rejects invalid per_page, category, age, and coverage_ids', async () => {
    const app = createApp(createMockDb(() => ({ rows: [] })));

    const res = await request(app).get(
      '/api/plans?category=Auto&per_page=15&age=-1&coverage_ids=not-a-uuid',
    );

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
    const fields = res.body.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(
      expect.arrayContaining(['category', 'per_page', 'age', 'coverage_ids']),
    );

    const overflowRes = await request(app).get(
      '/api/plans?age=9999999999&page=9999999999',
    );
    expect(overflowRes.status).toBe(400);
    expect(
      overflowRes.body.details.map((d: { field: string }) => d.field),
    ).toEqual(expect.arrayContaining(['age', 'page']));
  });

  it('returns formatted plans, pagination, filter_options, and matched_premium when age is provided', async () => {
    const queryCalls: Array<{ sql: string; params?: unknown[] }> = [];
    const db = createMockDb((sql, params) => {
      queryCalls.push({ sql, params });

      if (sql.includes('COUNT(*)::int AS total')) {
        return { rows: [{ total: 1 }] };
      }
      if (sql.includes('FROM insurance_plans p')) {
        return {
          rows: [
            {
              id: PLAN_ID,
              code: 'PA-BASIC',
              name: 'PA Basic',
              description: 'Basic PA plan',
              category: 'PA',
              insurer_id: INSURER_ID,
              insurer_code: 'INS-A',
              insurer_name: 'ประกันภัย A',
            },
          ],
        };
      }
      if (sql.includes('FROM insurers ORDER BY')) {
        return {
          rows: [{ id: INSURER_ID, code: 'INS-A', name: 'ประกันภัย A' }],
        };
      }
      if (sql.includes('FROM coverages ORDER BY')) {
        return {
          rows: [
            { id: COV_ID_1, code: 'COV-ACC-DEATH', name: 'เสียชีวิตจากอุบัติเหตุ' },
            { id: COV_ID_2, code: 'COV-MED', name: 'ค่ารักษาพยาบาล' },
          ],
        };
      }
      if (sql.includes('FROM plan_coverages pc')) {
        return {
          rows: [
            {
              plan_id: PLAN_ID,
              coverage_id: COV_ID_1,
              code: 'COV-ACC-DEATH',
              name: 'เสียชีวิตจากอุบัติเหตุ',
              sum_insured: '100000.00',
              unit_label: 'บาท',
            },
          ],
        };
      }
      if (sql.includes('FROM plan_premium_tiers ppt')) {
        return {
          rows: [
            {
              plan_id: PLAN_ID,
              min_age: 15,
              max_age: 40,
              premium_amount: '990.00',
            },
            {
              plan_id: PLAN_ID,
              min_age: 41,
              max_age: 60,
              premium_amount: '1290.00',
            },
          ],
        };
      }
      return { rows: [] };
    });

    const app = createApp(db);
    const res = await request(app).get(
      `/api/plans?category=PA&age=45&coverage_ids=${COV_ID_1},${COV_ID_2}&per_page=20&page=1`,
    );

    expect(res.status).toBe(200);
    expect(res.body.pagination).toEqual({
      page: 1,
      per_page: 20,
      total: 1,
      total_pages: 1,
    });
    expect(res.body.filter_options.insurers).toHaveLength(1);
    expect(res.body.filter_options.coverages).toHaveLength(2);
    expect(res.body.data).toEqual([
      {
        id: PLAN_ID,
        code: 'PA-BASIC',
        name: 'PA Basic',
        description: 'Basic PA plan',
        category: 'PA',
        insurer: {
          id: INSURER_ID,
          code: 'INS-A',
          name: 'ประกันภัย A',
        },
        coverages: [
          {
            coverage_id: COV_ID_1,
            code: 'COV-ACC-DEATH',
            name: 'เสียชีวิตจากอุบัติเหตุ',
            sum_insured: 100000,
            unit_label: 'บาท',
          },
        ],
        premium_tiers: [
          { min_age: 15, max_age: 40, premium_amount: 990 },
          { min_age: 41, max_age: 60, premium_amount: 1290 },
        ],
        min_age: 15,
        max_age: 60,
        starting_premium: 990,
        matched_premium: 1290,
      },
    ]);

    const countCall = queryCalls.find((c) =>
      c.sql.includes('COUNT(*)::int AS total'),
    );
    expect(countCall?.params).toEqual(['PA', [COV_ID_1, COV_ID_2], 2, 45]);
  });

  it('returns matched_premium as null when age is not specified', async () => {
    const db = createMockDb((sql) => {
      if (sql.includes('COUNT(*)::int AS total')) return { rows: [{ total: 1 }] };
      if (sql.includes('FROM insurance_plans p')) {
        return {
          rows: [
            {
              id: PLAN_ID,
              code: 'PA-BASIC',
              name: 'PA Basic',
              description: '',
              category: 'PA',
              insurer_id: INSURER_ID,
              insurer_code: 'INS-A',
              insurer_name: 'ประกันภัย A',
            },
          ],
        };
      }
      if (sql.includes('FROM plan_premium_tiers ppt')) {
        return {
          rows: [
            { plan_id: PLAN_ID, min_age: 15, max_age: 40, premium_amount: '990.00' },
          ],
        };
      }
      return { rows: [] };
    });

    const app = createApp(db);
    const res = await request(app).get('/api/plans');

    expect(res.status).toBe(200);
    expect(res.body.data[0].matched_premium).toBeNull();
    expect(res.body.data[0].starting_premium).toBe(990);
  });
});
