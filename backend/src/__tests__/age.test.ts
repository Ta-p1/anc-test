import { describe, expect, it } from 'vitest';
import {
  calculateAgeAtBangkokDate,
  getBangkokToday,
  isFutureDate,
  parseValidDate,
} from '../utils/age';

describe('age utilities', () => {
  describe('parseValidDate', () => {
    it('parses valid YYYY-MM-DD dates including leap day', () => {
      expect(parseValidDate('1990-05-15')).toEqual({
        year: 1990,
        month: 5,
        day: 15,
      });
      expect(parseValidDate('2000-02-29')).toEqual({
        year: 2000,
        month: 2,
        day: 29,
      });
    });

    it('rejects invalid calendar dates and malformed strings', () => {
      expect(parseValidDate('2025-02-29')).toBeNull();
      expect(parseValidDate('2025-04-31')).toBeNull();
      expect(parseValidDate('2025-13-01')).toBeNull();
      expect(parseValidDate('15-05-1990')).toBeNull();
      expect(parseValidDate('not-a-date')).toBeNull();
    });
  });

  describe('getBangkokToday', () => {
    it('uses Asia/Bangkok (UTC+7) calendar date across UTC midnight', () => {
      // 2026-05-10 18:00:00 UTC is 2026-05-11 01:00:00 in Asia/Bangkok
      const utcEvening = new Date('2026-05-10T18:00:00Z');
      expect(getBangkokToday(utcEvening)).toEqual({
        year: 2026,
        month: 5,
        day: 11,
      });
    });
  });

  describe('isFutureDate', () => {
    const now = new Date('2026-05-10T18:00:00Z'); // 2026-05-11 in Bangkok

    it('returns false for today or past dates in Bangkok', () => {
      expect(isFutureDate('2026-05-11', now)).toBe(false);
      expect(isFutureDate('2026-05-10', now)).toBe(false);
    });

    it('returns true for dates after today in Bangkok', () => {
      expect(isFutureDate('2026-05-12', now)).toBe(true);
    });
  });

  describe('calculateAgeAtBangkokDate', () => {
    const now = new Date('2026-05-11T05:00:00Z'); // 2026-05-11 12:00 Bangkok

    it('calculates completed years when birthday already passed or is today', () => {
      expect(calculateAgeAtBangkokDate('1996-05-10', now)).toBe(30);
      expect(calculateAgeAtBangkokDate('1996-05-11', now)).toBe(30);
    });

    it('subtracts 1 year when birthday has not yet occurred this year', () => {
      expect(calculateAgeAtBangkokDate('1996-05-12', now)).toBe(29);
      expect(calculateAgeAtBangkokDate('1996-12-31', now)).toBe(29);
    });

    it('returns 0 for a newborn born today', () => {
      expect(calculateAgeAtBangkokDate('2026-05-11', now)).toBe(0);
    });

    it('throws for invalid or future dates', () => {
      expect(() => calculateAgeAtBangkokDate('2025-02-30', now)).toThrow();
      expect(() => calculateAgeAtBangkokDate('2026-05-12', now)).toThrow();
    });
  });
});
