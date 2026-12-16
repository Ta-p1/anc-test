import { describe, expect, it } from 'vitest';
import { maskEmail, maskNationalId, maskPhone } from '../utils/masking';

describe('PII masking utilities', () => {
  describe('maskNationalId', () => {
    it('masks 13-digit national ID keeping first 1 and last 3 digits', () => {
      expect(maskNationalId('1234567890456')).toBe('1-xxxx-xxxxx-45-6');
    });

    it('returns fallback mask for unexpected length', () => {
      expect(maskNationalId('12345')).toBe('x-xxxx-xxxxx-xx-x');
    });
  });

  describe('maskEmail', () => {
    it('masks local part keeping first character and domain', () => {
      expect(maskEmail('somchai@example.com')).toBe('s***@example.com');
      expect(maskEmail('a@b.co.th')).toBe('a***@b.co.th');
    });
  });

  describe('maskPhone', () => {
    it('masks 10-digit mobile phone numbers', () => {
      expect(maskPhone('0812345678')).toBe('08x-xxx-5678');
    });

    it('masks 9-digit landline phone numbers', () => {
      expect(maskPhone('021234567')).toBe('02x-xx-4567');
    });
  });
});
