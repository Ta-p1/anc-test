import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { DbPool } from '../db';
import { createOrder, CreateOrderInput } from '../services/ordersService';
import { isFutureDate, parseValidDate } from '../utils/age';
import { asyncHandler, parseOrThrow } from '../utils/http';
import { isValidThaiNationalId, THAI_PHONE_REGEX } from '../utils/validation';

const insuredPersonSchema = z.object({
  national_id: z
    .string()
    .trim()
    .regex(/^\d{13}$/, 'national_id must be exactly 13 digits')
    .refine(isValidThaiNationalId, {
      message: 'national_id has an invalid Thai ID checksum',
    }),
  full_name: z
    .string()
    .trim()
    .min(1, 'full_name is required')
    .max(200, 'full_name must not exceed 200 characters'),
  date_of_birth: z
    .string()
    .trim()
    .refine((val) => parseValidDate(val) !== null, {
      message: 'date_of_birth must be a valid YYYY-MM-DD date',
    })
    .refine((val) => parseValidDate(val) === null || !isFutureDate(val), {
      message: 'date_of_birth cannot be in the future',
    }),
});

const orderItemSchema = z.object({
  plan_id: z.string().uuid('plan_id must be a valid UUID'),
  insured_persons: z
    .array(insuredPersonSchema)
    .min(1, 'At least 1 insured person is required per plan')
    .max(20, 'Maximum 20 insured persons per plan'),
});

const createOrderSchema = z.object({
  buyer: z.object({
    full_name: z
      .string()
      .trim()
      .min(1, 'full_name is required')
      .max(200, 'full_name must not exceed 200 characters'),
    email: z
      .string()
      .trim()
      .max(254, 'email must not exceed 254 characters')
      .email('email must be a valid email address'),
    phone: z
      .string()
      .trim()
      .regex(
        THAI_PHONE_REGEX,
        'phone must be 9 to 10 digits starting with 0',
      ),
    shipping_address: z
      .string()
      .trim()
      .min(1, 'shipping_address is required')
      .max(500, 'shipping_address must not exceed 500 characters'),
  }),
  items: z
    .array(orderItemSchema)
    .min(1, 'At least 1 plan item is required')
    .max(10, 'Maximum 10 plan items per order'),
});

export function createOrdersRouter(db: DbPool): Router {
  const router = Router();

  router.post(
    '/',
    asyncHandler(async (req: Request, res: Response) => {
      const input = parseOrThrow<CreateOrderInput>(createOrderSchema, req.body);
      const order = await createOrder(db, input);
      res.status(201).json(order);
    }),
  );

  return router;
}
