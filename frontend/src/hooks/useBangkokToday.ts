'use client';

import { useSyncExternalStore } from 'react';
import { getBangkokTodayString } from '@/lib/insurance-utils';

const noopSubscribe = () => () => {};

/**
 * Returns today's date in Asia/Bangkok (YYYY-MM-DD) on the client
 * and '' during SSR to prevent hydration mismatches.
 */
export function useBangkokToday(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => getBangkokTodayString(),
    () => '',
  );
}
