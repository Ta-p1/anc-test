/**
 * Mask a 13-digit Thai national ID as `1-xxxx-xxxxx-45-6`.
 */
export function maskNationalId(nationalId: string): string {
  const digits = nationalId.replace(/\D/g, '');
  if (digits.length !== 13) {
    return 'x-xxxx-xxxxx-xx-x';
  }
  return `${digits[0]}-xxxx-xxxxx-${digits.slice(10, 12)}-${digits[12]}`;
}

/**
 * Mask an email address as `s***@example.com`.
 */
export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) {
    return '***';
  }
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  return `${local[0]}***@${domain}`;
}

/**
 * Mask a 9-10 digit phone number, e.g. `0812345678` -> `08x-xxx-5678`,
 * `021234567` -> `02x-xx-4567`.
 */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) {
    return 'xxx-xxxx';
  }
  const middleMaskLength = digits.length - 7;
  const middleMask = 'x'.repeat(middleMaskLength);
  return `${digits.slice(0, 2)}x-${middleMask}-${digits.slice(-4)}`;
}
