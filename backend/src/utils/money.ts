/**
 * Convert a THB amount to integer satang to avoid IEEE-754 floating-point drift.
 */
export function toSatang(amount: number): number {
  return Math.round(amount * 100);
}

/**
 * Convert integer satang back to a THB amount with at most 2 decimal places.
 */
export function fromSatang(satang: number): number {
  return satang / 100;
}

/**
 * Sum currency amounts accurately in integer satang.
 */
export function sumCurrency(amounts: readonly number[]): number {
  const totalSatang = amounts.reduce((sum, amount) => sum + toSatang(amount), 0);
  return fromSatang(totalSatang);
}
