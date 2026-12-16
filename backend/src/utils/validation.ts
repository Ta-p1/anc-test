import { z, ZodError } from 'zod';
import { PaginationMeta } from '../types';

export interface ValidationDetail {
  field: string;
  message: string;
}

export const THAI_PHONE_REGEX = /^0\d{8,9}$/;
export const MAX_PAGE_NUMBER = 100_000;

export function isValidThaiNationalId(id: string): boolean {
  if (!/^\d{13}$/.test(id)) {
    return false;
  }
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(id[i]) * (13 - i);
  }
  const checkDigit = (11 - (sum % 11)) % 10;
  return checkDigit === Number(id[12]);
}

export const paginationFieldsSchema = {
  page: z
    .string()
    .optional()
    .transform((val) => (val === undefined || val === '' ? '1' : val))
    .refine((val) => /^[1-9]\d*$/.test(val), {
      message: 'page must be a positive integer',
    })
    .transform(Number)
    .refine((val) => val <= MAX_PAGE_NUMBER, {
      message: `page must not exceed ${MAX_PAGE_NUMBER}`,
    }),
  per_page: z
    .string()
    .optional()
    .transform((val) => (val === undefined || val === '' ? '10' : val))
    .refine((val) => val === '10' || val === '20' || val === '50', {
      message: 'per_page must be one of 10, 20, or 50',
    })
    .transform(Number),
};

export function paginate(
  total: number,
  page: number,
  perPage: number,
): PaginationMeta {
  return {
    page,
    per_page: perPage,
    total,
    total_pages: total === 0 ? 0 : Math.ceil(total / perPage),
  };
}

export function formatZodPath(path: (string | number)[]): string {
  return path.reduce<string>((acc, segment) => {
    if (typeof segment === 'number') {
      return `${acc}[${segment}]`;
    }
    return acc ? `${acc}.${segment}` : segment;
  }, '');
}

export function formatZodError(error: ZodError): ValidationDetail[] {
  return error.issues.map((issue) => ({
    field: formatZodPath(issue.path) || 'body',
    message: issue.message,
  }));
}
