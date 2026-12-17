import { DbPool, DbQueryable, withTransaction } from '../db';
import {
  OrderDetailDto,
  OrderDetailItemDto,
  OrderStatus,
  OrderSummaryCounts,
  PaginationMeta,
} from '../types';
import { AppError } from '../utils/http';
import { maskEmail, maskPhone } from '../utils/masking';
import { paginate } from '../utils/validation';

export type AdminUpdatableStatus = 'paid' | 'policy_issued' | 'cancelled';

export interface AdminOrdersQueryInput {
  date?: string;
  paid_from?: string;
  paid_to?: string;
  status?: OrderStatus;
  search?: string;
  page: number;
  per_page: number;
}

export const ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  placed_order: ['paid', 'cancelled'],
  paid: ['policy_issued', 'cancelled'],
  policy_issued: [],
  cancelled: [],
};

interface OrderListRow {
  id: string;
  order_number: string;
  status: OrderStatus;
  buyer_full_name: string;
  buyer_email: string;
  buyer_phone: string;
  total_amount: string | number;
  ordered_at: Date | string;
  updated_at: Date | string;
  paid_at: Date | string | null;
  policy_issued_at: Date | string | null;
  cancelled_at: Date | string | null;
  plan_count: number;
  insured_count: number;
}

interface OrderDetailRow {
  id: string;
  order_number: string;
  status: OrderStatus;
  ordered_at: Date | string;
  updated_at: Date | string;
  paid_at: Date | string | null;
  policy_issued_at: Date | string | null;
  cancelled_at: Date | string | null;
  total_amount: string | number;
  buyer_full_name: string;
  buyer_email: string;
  buyer_phone: string;
  buyer_shipping_address: string;
  items: OrderDetailItemDto[];
}

function toOrderDetailDto(row: OrderDetailRow): OrderDetailDto {
  return {
    id: row.id,
    order_number: row.order_number,
    status: row.status,
    ordered_at: row.ordered_at,
    updated_at: row.updated_at,
    paid_at: row.paid_at,
    policy_issued_at: row.policy_issued_at,
    cancelled_at: row.cancelled_at,
    total_amount: Number(row.total_amount),
    buyer: {
      full_name: row.buyer_full_name,
      email: row.buyer_email,
      phone: row.buyer_phone,
      shipping_address: row.buyer_shipping_address,
    },
    items: row.items,
  };
}

export async function fetchOrderDetail(
  db: DbQueryable,
  orderId: string,
): Promise<OrderDetailDto | null> {
  const result = await db.query<OrderDetailRow>(
    `SELECT
      o.id,
      o.order_number,
      o.status,
      o.ordered_at,
      o.updated_at,
      o.paid_at,
      o.policy_issued_at,
      o.cancelled_at,
      o.total_amount,
      o.buyer_full_name,
      o.buyer_email,
      o.buyer_phone,
      o.buyer_shipping_address,
      COALESCE(
        (
          SELECT json_agg(
            json_build_object(
              'id', op.id,
              'plan_id', op.plan_id,
              'plan_name', op.plan_name_snapshot,
              'insurer_name', op.insurer_name_snapshot,
              'category', op.category_snapshot,
              'subtotal_amount', op.subtotal_amount::float8,
              'insured_persons', COALESCE(
                (
                  SELECT json_agg(
                    json_build_object(
                      'id', oip.id,
                      'national_id', oip.national_id_snapshot,
                      'full_name', oip.full_name_snapshot,
                      'date_of_birth', oip.date_of_birth_snapshot::text,
                      'age_at_purchase', oip.age_at_purchase,
                      'premium_amount', oip.premium_amount_snapshot::float8
                    )
                    ORDER BY oip.id
                  )
                  FROM order_insured_persons oip
                  WHERE oip.order_plan_id = op.id
                ),
                '[]'::json
              )
            )
            ORDER BY op.id
          )
          FROM order_plans op
          WHERE op.order_id = o.id
        ),
        '[]'::json
      ) AS items
    FROM orders o
    WHERE o.id = $1::uuid`,
    [orderId],
  );

  const row = result.rows[0];
  return row ? toOrderDetailDto(row) : null;
}

export async function listAdminOrders(
  db: DbPool,
  query: AdminOrdersQueryInput,
): Promise<{
  data: Array<{
    id: string;
    order_number: string;
    status: OrderStatus;
    buyer: {
      full_name: string;
      email: string;
      phone: string;
    };
    total_amount: number;
    plan_count: number;
    insured_count: number;
    ordered_at: Date | string;
    updated_at: Date | string;
    paid_at: Date | string | null;
    policy_issued_at: Date | string | null;
    cancelled_at: Date | string | null;
  }>;
  summary: OrderSummaryCounts;
  pagination: PaginationMeta;
}> {
  const { date, paid_from, paid_to, status, search, page, per_page } = query;

  const summaryConditions: string[] = [];
  const summaryParams: unknown[] = [];

  if (date) {
    summaryParams.push(date);
    summaryConditions.push(
      `(o.ordered_at AT TIME ZONE 'Asia/Bangkok')::date = $${summaryParams.length}::date`,
    );
  }

  if (paid_from) {
    summaryParams.push(paid_from);
    summaryConditions.push(
      `o.paid_at >= (($${summaryParams.length}::date)::timestamp AT TIME ZONE 'Asia/Bangkok')`,
    );
  }

  if (paid_to) {
    summaryParams.push(paid_to);
    summaryConditions.push(
      `o.paid_at < ((($${summaryParams.length}::date + 1))::timestamp AT TIME ZONE 'Asia/Bangkok')`,
    );
  }

  const listConditions = [...summaryConditions];
  const listParams = [...summaryParams];

  if (status) {
    listParams.push(status);
    listConditions.push(`o.status = $${listParams.length}`);
  }

  if (search && search.length > 0) {
    listParams.push(`%${search}%`);
    const idx = listParams.length;
    listConditions.push(
      `(o.order_number ILIKE $${idx} OR o.buyer_full_name ILIKE $${idx})`,
    );
  }

  const summaryWhere =
    summaryConditions.length > 0
      ? `WHERE ${summaryConditions.join(' AND ')}`
      : '';
  const listWhere =
    listConditions.length > 0 ? `WHERE ${listConditions.join(' AND ')}` : '';
  const offset = (page - 1) * per_page;

  const [summaryResult, countResult, listResult] = await Promise.all([
    db.query<OrderSummaryCounts>(
      `SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE o.status = 'placed_order')::int AS placed_order,
        COUNT(*) FILTER (WHERE o.status = 'paid')::int AS paid,
        COUNT(*) FILTER (WHERE o.status = 'policy_issued')::int AS policy_issued,
        COUNT(*) FILTER (WHERE o.status = 'cancelled')::int AS cancelled
      FROM orders o
      ${summaryWhere}`,
      summaryParams,
    ),
    db.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM orders o ${listWhere}`,
      listParams,
    ),
    db.query<OrderListRow>(
      `SELECT
        o.id,
        o.order_number,
        o.status,
        o.buyer_full_name,
        o.buyer_email,
        o.buyer_phone,
        o.total_amount,
        o.ordered_at,
        o.updated_at,
        o.paid_at,
        o.policy_issued_at,
        o.cancelled_at,
        (SELECT COUNT(*)::int FROM order_plans op WHERE op.order_id = o.id) AS plan_count,
        (
          SELECT COUNT(*)::int
          FROM order_insured_persons oip
          JOIN order_plans op ON op.id = oip.order_plan_id
          WHERE op.order_id = o.id
        ) AS insured_count
      FROM orders o
      ${listWhere}
      ORDER BY o.ordered_at DESC
      LIMIT $${listParams.length + 1} OFFSET $${listParams.length + 2}`,
      [...listParams, per_page, offset],
    ),
  ]);

  const total = Number(countResult.rows[0]?.total ?? 0);
  const summary = summaryResult.rows[0] ?? {
    total: 0,
    placed_order: 0,
    paid: 0,
    policy_issued: 0,
    cancelled: 0,
  };

  const data = listResult.rows.map((row) => ({
    id: row.id,
    order_number: row.order_number,
    status: row.status,
    buyer: {
      full_name: row.buyer_full_name,
      email: maskEmail(row.buyer_email),
      phone: maskPhone(row.buyer_phone),
    },
    total_amount: Number(row.total_amount),
    plan_count: Number(row.plan_count),
    insured_count: Number(row.insured_count),
    ordered_at: row.ordered_at,
    updated_at: row.updated_at,
    paid_at: row.paid_at,
    policy_issued_at: row.policy_issued_at,
    cancelled_at: row.cancelled_at,
  }));

  return {
    data,
    summary: {
      total: Number(summary.total),
      placed_order: Number(summary.placed_order),
      paid: Number(summary.paid),
      policy_issued: Number(summary.policy_issued),
      cancelled: Number(summary.cancelled),
    },
    pagination: paginate(total, page, per_page),
  };
}

export async function getAdminOrderDetail(
  db: DbPool,
  orderId: string,
): Promise<OrderDetailDto> {
  const detail = await fetchOrderDetail(db, orderId);
  if (!detail) {
    throw new AppError(404, 'Order not found');
  }
  return detail;
}

export async function updateAdminOrderStatus(
  db: DbPool,
  orderId: string,
  nextStatus: AdminUpdatableStatus,
): Promise<OrderDetailDto | null> {
  return withTransaction(db, async (client) => {
    const lockResult = await client.query<{ status: OrderStatus }>(
      'SELECT status FROM orders WHERE id = $1::uuid FOR UPDATE',
      [orderId],
    );

    const existing = lockResult.rows[0];
    if (!existing) {
      throw new AppError(404, 'Order not found');
    }

    const allowed = ALLOWED_TRANSITIONS[existing.status] ?? [];
    if (!allowed.includes(nextStatus)) {
      throw new AppError(422, 'Invalid status transition', [
        {
          field: 'status',
          message: `Cannot transition order status from ${existing.status} to ${nextStatus}`,
        },
      ]);
    }

    await client.query(
      `UPDATE orders
      SET status = $2::order_status,
          updated_at = now(),
          paid_at = CASE WHEN $2 = 'paid' THEN now() ELSE paid_at END,
          policy_issued_at = CASE WHEN $2 = 'policy_issued' THEN now() ELSE policy_issued_at END,
          cancelled_at = CASE WHEN $2 = 'cancelled' THEN now() ELSE cancelled_at END
      WHERE id = $1::uuid`,
      [orderId, nextStatus],
    );

    return fetchOrderDetail(client, orderId);
  });
}
