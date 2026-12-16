import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { DbPool } from '../db';
import { listPlans, PlansQueryInput } from '../services/plansService';
import { asyncHandler, parseOrThrow } from '../utils/http';
import { paginationFieldsSchema } from '../utils/validation';

const uuidSchema = z.string().uuid();
const MAX_AGE = 150;

const plansQuerySchema = z.object({
  category: z.enum(['PA', 'Travel', 'Health']).optional(),
  insurer_id: uuidSchema.optional(),
  search: z.string().trim().max(200).optional(),
  coverage_ids: z
    .string()
    .optional()
    .transform((val) => {
      if (!val || val.trim() === '') return undefined;
      return Array.from(
        new Set(
          val
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        ),
      );
    })
    .refine(
      (ids) => !ids || ids.every((id) => uuidSchema.safeParse(id).success),
      { message: 'coverage_ids must be comma-separated valid UUIDs' },
    ),
  age: z
    .string()
    .optional()
    .transform((val) => (val === undefined || val === '' ? undefined : val))
    .refine((val) => val === undefined || /^\d+$/.test(val), {
      message: 'age must be a non-negative integer',
    })
    .transform((val) => (val === undefined ? undefined : Number(val)))
    .refine((val) => val === undefined || val <= MAX_AGE, {
      message: `age must not exceed ${MAX_AGE}`,
    }),
  ...paginationFieldsSchema,
});

export function createPlansRouter(db: DbPool): Router {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (req: Request, res: Response) => {
      const query = parseOrThrow<PlansQueryInput>(plansQuerySchema, req.query);
      const result = await listPlans(db, query);
      res.json(result);
    }),
  );

  return router;
}
