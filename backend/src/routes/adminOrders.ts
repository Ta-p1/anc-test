import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { DbPool } from '../db';
import {
  AdminOrdersQueryInput,
  AdminUpdatableStatus,
  getAdminOrderDetail,
  listAdminOrders,
  updateAdminOrderStatus,
} from '../services/adminOrdersService';
import { parseValidDate } from '../utils/age';
import { asyncHandler, parseOrThrow } from '../utils/http';
import { paginationFieldsSchema } from '../utils/validation';

const idParamsSchema = z.object({
  id: z.string().uuid('id must be a valid UUID'),
});

const adminOrdersQuerySchema = z.object({
  date: z
    .string()
    .optional()
    .transform((v) =>
      v === undefined || v.trim() === '' ? undefined : v.trim(),
    )
    .refine((v) => v === undefined || parseValidDate(v) !== null, {
      message: 'date must be a valid YYYY-MM-DD date',
    }),
  status: z
    .enum(['placed_order', 'paid', 'policy_issued', 'cancelled'])
    .optional(),
  search: z.string().trim().max(200).optional(),
  ...paginationFieldsSchema,
});

const updateStatusSchema = z.object({
  status: z.enum(['paid', 'policy_issued', 'cancelled']),
});

export function createAdminOrdersRouter(db: DbPool): Router {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (req: Request, res: Response) => {
      const query = parseOrThrow<AdminOrdersQueryInput>(
        adminOrdersQuerySchema,
        req.query,
      );
      const result = await listAdminOrders(db, query);
      res.json(result);
    }),
  );

  router.get(
    '/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const { id } = parseOrThrow<{ id: string }>(idParamsSchema, req.params);
      const detail = await getAdminOrderDetail(db, id);
      res.json(detail);
    }),
  );

  router.patch(
    '/:id/status',
    asyncHandler(async (req: Request, res: Response) => {
      const { id } = parseOrThrow<{ id: string }>(idParamsSchema, req.params);
      const { status } = parseOrThrow<{ status: AdminUpdatableStatus }>(
        updateStatusSchema,
        req.body,
      );
      const updated = await updateAdminOrderStatus(db, id, status);
      res.json(updated);
    }),
  );

  return router;
}
