import type { OrderStatus, PlanCategory, PremiumTier } from '@/types/insurance';

export const THAI_PHONE_REGEX = /^0\d{8,9}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

export function sumCurrency(amounts: readonly number[]): number {
  const totalSatang = amounts.reduce(
    (sum, amount) => sum + Math.round(amount * 100),
    0,
  );
  return totalSatang / 100;
}

export function getBangkokTodayParts(): {
  year: number;
  month: number;
  day: number;
} {
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const [y, m, d] = formatted.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function getBangkokTodayString(): string {
  const { year, month, day } = getBangkokTodayParts();
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function calculateCompletedAge(dateOfBirth: string): {
  age: number | null;
  error: string | null;
} {
  if (!dateOfBirth) {
    return { age: null, error: null };
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth.trim());
  if (!match) {
    return { age: null, error: 'รูปแบบวันเกิดไม่ถูกต้อง' };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    return { age: null, error: 'วันเกิดไม่ถูกต้อง' };
  }

  const today = getBangkokTodayParts();
  if (
    year > today.year ||
    (year === today.year && month > today.month) ||
    (year === today.year && month === today.month && day > today.day)
  ) {
    return { age: null, error: 'วันเกิดต้องไม่เป็นวันในอนาคต' };
  }

  let age = today.year - year;
  if (
    today.month < month ||
    (today.month === month && today.day < day)
  ) {
    age -= 1;
  }

  return { age, error: null };
}

export function findMatchedTier(
  tiers: PremiumTier[],
  age: number,
): PremiumTier | null {
  return tiers.find((t) => age >= t.min_age && age <= t.max_age) ?? null;
}

export function formatCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return '-';
  }
  return new Intl.NumberFormat('th-TH', {
    style: 'currency',
    currency: 'THB',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatNumber(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return '-';
  }
  return new Intl.NumberFormat('th-TH').format(amount);
}

export function formatThaiDateTime(isoString: string): string {
  try {
    return new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

export function getCategoryLabel(category: PlanCategory): string {
  switch (category) {
    case 'PA':
      return 'อุบัติเหตุ (PA)';
    case 'Travel':
      return 'เดินทาง (Travel)';
    case 'Health':
      return 'สุขภาพ (Health)';
    default:
      return category;
  }
}

export function getOrderStatusLabel(status: OrderStatus | string): string {
  switch (status) {
    case 'placed_order':
      return 'รอชำระเงิน';
    case 'paid':
      return 'ชำระเงินแล้ว (รอออกกรมธรรม์)';
    case 'policy_issued':
      return 'ออกกรมธรรม์แล้ว';
    case 'cancelled':
      return 'ยกเลิกแล้ว';
    default:
      return status;
  }
}

export function getOrderStatusBadgeClass(status: OrderStatus | string): string {
  switch (status) {
    case 'placed_order':
      return 'border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-100';
    case 'paid':
      return 'border-blue-300 bg-blue-100 text-blue-800 hover:bg-blue-100';
    case 'policy_issued':
      return 'border-emerald-300 bg-emerald-100 text-emerald-800 hover:bg-emerald-100';
    case 'cancelled':
      return 'border-rose-300 bg-rose-100 text-rose-800 hover:bg-rose-100';
    default:
      return '';
  }
}
