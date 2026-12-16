import { DbPool } from '../db';
import { PaginationMeta, PlanCategory } from '../types';
import { paginate } from '../utils/validation';

export interface PlansQueryInput {
  category?: PlanCategory;
  insurer_id?: string;
  search?: string;
  coverage_ids?: string[];
  age?: number;
  page: number;
  per_page: number;
}

interface PlanRow {
  id: string;
  code: string;
  name: string;
  description: string;
  category: PlanCategory;
  insurer_id: string;
  insurer_code: string;
  insurer_name: string;
}

interface PlanCoverageRow {
  plan_id: string;
  coverage_id: string;
  code: string;
  name: string;
  sum_insured: string | number;
  unit_label: string;
}

interface PremiumTierRow {
  plan_id: string;
  min_age: number;
  max_age: number;
  premium_amount: string | number;
}

interface FilterOptionRow {
  id: string;
  code: string;
  name: string;
}

export interface PlansListResult {
  data: Array<{
    id: string;
    code: string;
    name: string;
    description: string;
    category: PlanCategory;
    insurer: {
      id: string;
      code: string;
      name: string;
    };
    coverages: Array<{
      coverage_id: string;
      code: string;
      name: string;
      sum_insured: number;
      unit_label: string;
    }>;
    premium_tiers: Array<{
      min_age: number;
      max_age: number;
      premium_amount: number;
    }>;
    min_age: number | null;
    max_age: number | null;
    starting_premium: number | null;
    matched_premium: number | null;
  }>;
  pagination: PaginationMeta;
  filter_options: {
    insurers: FilterOptionRow[];
    coverages: FilterOptionRow[];
  };
}

export async function listPlans(
  db: DbPool,
  query: PlansQueryInput,
): Promise<PlansListResult> {
  const { category, insurer_id, search, coverage_ids, age, page, per_page } =
    query;

  const conditions: string[] = ['p.is_active = true'];
  const params: unknown[] = [];

  if (category) {
    params.push(category);
    conditions.push(`p.category = $${params.length}`);
  }

  if (insurer_id) {
    params.push(insurer_id);
    conditions.push(`p.insurer_id = $${params.length}::uuid`);
  }

  if (search && search.length > 0) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(p.name ILIKE $${idx} OR p.code ILIKE $${idx} OR p.description ILIKE $${idx} OR i.name ILIKE $${idx})`,
    );
  }

  if (coverage_ids && coverage_ids.length > 0) {
    params.push(coverage_ids);
    const idsIdx = params.length;
    params.push(coverage_ids.length);
    const countIdx = params.length;
    conditions.push(`(
      SELECT COUNT(DISTINCT pc_filter.coverage_id)
      FROM plan_coverages pc_filter
      WHERE pc_filter.plan_id = p.id
        AND pc_filter.coverage_id = ANY($${idsIdx}::uuid[])
    ) = $${countIdx}`);
  }

  if (age !== undefined) {
    params.push(age);
    const ageIdx = params.length;
    conditions.push(`EXISTS (
      SELECT 1
      FROM plan_premium_tiers ppt_filter
      WHERE ppt_filter.plan_id = p.id
        AND $${ageIdx}::int BETWEEN ppt_filter.min_age AND ppt_filter.max_age
    )`);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const offset = (page - 1) * per_page;

  const countSql = `
    SELECT COUNT(*)::int AS total
    FROM insurance_plans p
    JOIN insurers i ON i.id = p.insurer_id
    ${whereClause}
  `;

  const plansSql = `
    SELECT
      p.id,
      p.code,
      p.name,
      p.description,
      p.category,
      i.id AS insurer_id,
      i.code AS insurer_code,
      i.name AS insurer_name
    FROM insurance_plans p
    JOIN insurers i ON i.id = p.insurer_id
    ${whereClause}
    ORDER BY p.created_at ASC, p.code ASC
    LIMIT $${params.length + 1} OFFSET $${params.length + 2}
  `;

  const insurersSql = `SELECT id, code, name FROM insurers ORDER BY code ASC`;
  const coveragesFilterSql = `SELECT id, code, name FROM coverages ORDER BY name ASC`;

  const [countResult, plansResult, insurersResult, coveragesFilterResult] =
    await Promise.all([
      db.query<{ total: number }>(countSql, params),
      db.query<PlanRow>(plansSql, [...params, per_page, offset]),
      db.query<FilterOptionRow>(insurersSql),
      db.query<FilterOptionRow>(coveragesFilterSql),
    ]);

  const total = Number(countResult.rows[0]?.total ?? 0);
  const planRows = plansResult.rows;

  const coveragesByPlan = new Map<
    string,
    PlansListResult['data'][number]['coverages']
  >();
  const tiersByPlan = new Map<
    string,
    PlansListResult['data'][number]['premium_tiers']
  >();

  if (planRows.length > 0) {
    const planIds = planRows.map((row) => row.id);
    const [planCoveragesResult, planTiersResult] = await Promise.all([
      db.query<PlanCoverageRow>(
        `SELECT
          pc.plan_id,
          c.id AS coverage_id,
          c.code,
          c.name,
          pc.sum_insured,
          pc.unit_label
        FROM plan_coverages pc
        JOIN coverages c ON c.id = pc.coverage_id
        WHERE pc.plan_id = ANY($1::uuid[])
        ORDER BY c.code ASC`,
        [planIds],
      ),
      db.query<PremiumTierRow>(
        `SELECT
          ppt.plan_id,
          ppt.min_age,
          ppt.max_age,
          ppt.premium_amount
        FROM plan_premium_tiers ppt
        WHERE ppt.plan_id = ANY($1::uuid[])
        ORDER BY ppt.min_age ASC`,
        [planIds],
      ),
    ]);

    for (const row of planCoveragesResult.rows) {
      const list = coveragesByPlan.get(row.plan_id) ?? [];
      list.push({
        coverage_id: row.coverage_id,
        code: row.code,
        name: row.name,
        sum_insured: Number(row.sum_insured),
        unit_label: row.unit_label,
      });
      coveragesByPlan.set(row.plan_id, list);
    }

    for (const row of planTiersResult.rows) {
      const list = tiersByPlan.get(row.plan_id) ?? [];
      list.push({
        min_age: Number(row.min_age),
        max_age: Number(row.max_age),
        premium_amount: Number(row.premium_amount),
      });
      tiersByPlan.set(row.plan_id, list);
    }
  }

  const data = planRows.map((plan) => {
    const tiers = tiersByPlan.get(plan.id) ?? [];
    const minAge =
      tiers.length > 0 ? Math.min(...tiers.map((t) => t.min_age)) : null;
    const maxAge =
      tiers.length > 0 ? Math.max(...tiers.map((t) => t.max_age)) : null;
    const startingPremium =
      tiers.length > 0
        ? Math.min(...tiers.map((t) => t.premium_amount))
        : null;

    let matchedPremium: number | null = null;
    if (age !== undefined) {
      const matchedTier = tiers.find(
        (t) => age >= t.min_age && age <= t.max_age,
      );
      matchedPremium = matchedTier ? matchedTier.premium_amount : null;
    }

    return {
      id: plan.id,
      code: plan.code,
      name: plan.name,
      description: plan.description,
      category: plan.category,
      insurer: {
        id: plan.insurer_id,
        code: plan.insurer_code,
        name: plan.insurer_name,
      },
      coverages: coveragesByPlan.get(plan.id) ?? [],
      premium_tiers: tiers,
      min_age: minAge,
      max_age: maxAge,
      starting_premium: startingPremium,
      matched_premium: matchedPremium,
    };
  });

  return {
    data,
    pagination: paginate(total, page, per_page),
    filter_options: {
      insurers: insurersResult.rows,
      coverages: coveragesFilterResult.rows,
    },
  };
}
