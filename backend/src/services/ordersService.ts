import crypto from 'crypto';
import { DbPool } from '../db';
import { withTransaction } from '../db';
import { OrderStatus, PlanCategory } from '../types';
import { calculateAgeAtBangkokDate, getBangkokToday } from '../utils/age';
import { AppError } from '../utils/http';
import { maskEmail, maskNationalId, maskPhone } from '../utils/masking';
import { sumCurrency } from '../utils/money';
import { ValidationDetail } from '../utils/validation';

export interface CreateOrderInput {
  buyer: {
    full_name: string;
    email: string;
    phone: string;
    shipping_address: string;
  };
  items: Array<{
    plan_id: string;
    insured_persons: Array<{
      national_id: string;
      full_name: string;
      date_of_birth: string;
    }>;
  }>;
}

interface PlanLookupRow {
  id: string;
  name: string;
  category: PlanCategory;
  insurer_name: string;
}

interface TierLookupRow {
  min_age: number;
  max_age: number;
  premium_amount: string | number;
}

interface OrderInsertRow {
  id: string;
  order_number: string;
  status: OrderStatus;
  ordered_at: Date | string;
}

interface ResolvedPerson {
  national_id: string;
  full_name: string;
  date_of_birth: string;
  age_at_purchase: number;
  premium_amount: number;
}

interface ResolvedOrderItem {
  plan: PlanLookupRow;
  subtotalAmount: number;
  persons: ResolvedPerson[];
}

function generateOrderNumber(): string {
  const today = getBangkokToday();
  const y = String(today.year);
  const m = String(today.month).padStart(2, '0');
  const d = String(today.day).padStart(2, '0');
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `ORD-${y}${m}${d}-${suffix}`;
}

function isOrderNumberUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const pgErr = error as { code?: string; constraint?: string };
  return (
    pgErr.code === '23505' &&
    (!pgErr.constraint || pgErr.constraint.includes('order_number'))
  );
}

function validateOrderItemsBusinessRules(
  items: CreateOrderInput['items'],
): ValidationDetail[] {
  const errors: ValidationDetail[] = [];
  const seenPlanIds = new Set<string>();
  const personSnapshots = new Map<
    string,
    { full_name: string; date_of_birth: string }
  >();

  items.forEach((item, itemIdx) => {
    if (seenPlanIds.has(item.plan_id)) {
      errors.push({
        field: `items[${itemIdx}].plan_id`,
        message: 'Duplicate plan_id in the same order',
      });
    } else {
      seenPlanIds.add(item.plan_id);
    }

    const seenInPlan = new Set<string>();
    item.insured_persons.forEach((person, personIdx) => {
      if (seenInPlan.has(person.national_id)) {
        errors.push({
          field: `items[${itemIdx}].insured_persons[${personIdx}].national_id`,
          message: 'Duplicate national_id within the same plan',
        });
      } else {
        seenInPlan.add(person.national_id);
      }

      const existing = personSnapshots.get(person.national_id);
      if (
        existing &&
        (existing.full_name !== person.full_name ||
          existing.date_of_birth !== person.date_of_birth)
      ) {
        errors.push({
          field: `items[${itemIdx}].insured_persons[${personIdx}].national_id`,
          message:
            'Insured person details must match across plans for the same national_id',
        });
      } else if (!existing) {
        personSnapshots.set(person.national_id, {
          full_name: person.full_name,
          date_of_birth: person.date_of_birth,
        });
      }
    });
  });

  return errors;
}

export async function createOrder(db: DbPool, input: CreateOrderInput) {
  const { buyer, items } = input;

  const duplicateErrors = validateOrderItemsBusinessRules(items);
  if (duplicateErrors.length > 0) {
    throw new AppError(422, 'Validation failed', duplicateErrors);
  }

  return withTransaction(db, async (client) => {
    const businessErrors: ValidationDetail[] = [];
    const resolvedItems: ResolvedOrderItem[] = [];

    for (let itemIdx = 0; itemIdx < items.length; itemIdx++) {
      const item = items[itemIdx];
      const planResult = await client.query<PlanLookupRow>(
        `SELECT
          p.id,
          p.name,
          p.category,
          i.name AS insurer_name
        FROM insurance_plans p
        JOIN insurers i ON i.id = p.insurer_id
        WHERE p.id = $1::uuid AND p.is_active = true`,
        [item.plan_id],
      );

      const plan = planResult.rows[0];
      if (!plan) {
        businessErrors.push({
          field: `items[${itemIdx}].plan_id`,
          message: 'Insurance plan not found or inactive',
        });
        continue;
      }

      const tiersResult = await client.query<TierLookupRow>(
        `SELECT min_age, max_age, premium_amount
        FROM plan_premium_tiers
        WHERE plan_id = $1::uuid
        ORDER BY min_age ASC`,
        [item.plan_id],
      );

      const tiers = tiersResult.rows.map((t) => ({
        min_age: Number(t.min_age),
        max_age: Number(t.max_age),
        premium_amount: Number(t.premium_amount),
      }));

      const resolvedPersons: ResolvedPerson[] = [];

      for (
        let personIdx = 0;
        personIdx < item.insured_persons.length;
        personIdx++
      ) {
        const person = item.insured_persons[personIdx];
        const ageAtPurchase = calculateAgeAtBangkokDate(person.date_of_birth);
        const matchedTier = tiers.find(
          (t) => ageAtPurchase >= t.min_age && ageAtPurchase <= t.max_age,
        );

        if (!matchedTier) {
          businessErrors.push({
            field: `items[${itemIdx}].insured_persons[${personIdx}].date_of_birth`,
            message: `Age ${ageAtPurchase} is outside the eligible age range for plan ${plan.name}`,
          });
          continue;
        }

        resolvedPersons.push({
          national_id: person.national_id,
          full_name: person.full_name,
          date_of_birth: person.date_of_birth,
          age_at_purchase: ageAtPurchase,
          premium_amount: matchedTier.premium_amount,
        });
      }

      resolvedItems.push({
        plan,
        subtotalAmount: sumCurrency(
          resolvedPersons.map((p) => p.premium_amount),
        ),
        persons: resolvedPersons,
      });
    }

    if (businessErrors.length > 0) {
      throw new AppError(422, 'Validation failed', businessErrors);
    }

    const totalAmount = sumCurrency(
      resolvedItems.map((item) => item.subtotalAmount),
    );

    let createdOrder: OrderInsertRow | undefined;
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const orderNumber = generateOrderNumber();
      try {
        if (attempt > 1) {
          await client.query('SAVEPOINT order_insert');
        }
        const orderResult = await client.query<OrderInsertRow>(
          `INSERT INTO orders (
            order_number,
            status,
            buyer_full_name,
            buyer_email,
            buyer_phone,
            buyer_shipping_address,
            total_amount
          ) VALUES ($1, 'placed_order', $2, $3, $4, $5, $6)
          RETURNING id, order_number, status, ordered_at`,
          [
            orderNumber,
            buyer.full_name,
            buyer.email,
            buyer.phone,
            buyer.shipping_address,
            totalAmount,
          ],
        );
        createdOrder = orderResult.rows[0];
        if (attempt > 1) {
          await client.query('RELEASE SAVEPOINT order_insert');
        }
        break;
      } catch (error) {
        if (attempt > 1) {
          await client.query('ROLLBACK TO SAVEPOINT order_insert').catch(() => undefined);
        }
        if (!isOrderNumberUniqueViolation(error) || attempt === maxAttempts) {
          throw error;
        }
      }
    }

    if (!createdOrder) {
      throw new Error('Failed to insert order');
    }

    const responseItems = [];

    for (const resolvedItem of resolvedItems) {
      const orderPlanResult = await client.query<{ id: string }>(
        `INSERT INTO order_plans (
          order_id,
          plan_id,
          plan_name_snapshot,
          insurer_name_snapshot,
          category_snapshot,
          subtotal_amount
        ) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6)
        RETURNING id`,
        [
          createdOrder.id,
          resolvedItem.plan.id,
          resolvedItem.plan.name,
          resolvedItem.plan.insurer_name,
          resolvedItem.plan.category,
          resolvedItem.subtotalAmount,
        ],
      );

      const orderPlanId = orderPlanResult.rows[0].id;
      const responsePersons = [];

      for (const person of resolvedItem.persons) {
        const insuredResult = await client.query<{ id: string }>(
          `INSERT INTO insured_persons (
            national_id,
            full_name,
            date_of_birth,
            updated_at
          ) VALUES ($1, $2, $3::date, now())
          ON CONFLICT (national_id) DO UPDATE
          SET full_name = EXCLUDED.full_name,
              date_of_birth = EXCLUDED.date_of_birth,
              updated_at = now()
          RETURNING id`,
          [person.national_id, person.full_name, person.date_of_birth],
        );

        const insuredPersonId = insuredResult.rows[0].id;

        const orderInsuredResult = await client.query<{ id: string }>(
          `INSERT INTO order_insured_persons (
            order_plan_id,
            insured_person_id,
            national_id_snapshot,
            full_name_snapshot,
            date_of_birth_snapshot,
            age_at_purchase,
            premium_amount_snapshot
          ) VALUES ($1::uuid, $2::uuid, $3, $4, $5::date, $6, $7)
          RETURNING id`,
          [
            orderPlanId,
            insuredPersonId,
            person.national_id,
            person.full_name,
            person.date_of_birth,
            person.age_at_purchase,
            person.premium_amount,
          ],
        );

        responsePersons.push({
          id: orderInsuredResult.rows[0].id,
          national_id: maskNationalId(person.national_id),
          full_name: person.full_name,
          date_of_birth: person.date_of_birth,
          age_at_purchase: person.age_at_purchase,
          premium_amount: person.premium_amount,
        });
      }

      responseItems.push({
        id: orderPlanId,
        plan_id: resolvedItem.plan.id,
        plan_name: resolvedItem.plan.name,
        insurer_name: resolvedItem.plan.insurer_name,
        category: resolvedItem.plan.category,
        subtotal_amount: resolvedItem.subtotalAmount,
        insured_persons: responsePersons,
      });
    }

    return {
      id: createdOrder.id,
      order_number: createdOrder.order_number,
      status: createdOrder.status,
      ordered_at: createdOrder.ordered_at,
      total_amount: totalAmount,
      buyer: {
        full_name: buyer.full_name,
        email: maskEmail(buyer.email),
        phone: maskPhone(buyer.phone),
        shipping_address: buyer.shipping_address,
      },
      items: responseItems,
    };
  });
}
