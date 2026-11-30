import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import type { PublicNotice } from '@unimovil/contracts';

const MAX_TIMEOUT_MS = 2_147_483_647;

/**
 * Computes the nearest future validity boundary (start or expiration) among
 * active or upcoming notices so screens can reconcile visibility on time.
 */
export function getNextNoticeTransitionDelayMs(
  notices: readonly PublicNotice[],
  nowMs: number,
): number | null {
  let nearestMs: number | null = null;

  for (const notice of notices) {
    for (const timestamp of [notice.startsAt, notice.expiresAt]) {
      if (!timestamp) continue;
      const ms = Date.parse(timestamp);
      if (Number.isNaN(ms) || ms <= nowMs) continue;
      if (nearestMs === null || ms < nearestMs) {
        nearestMs = ms;
      }
    }
  }

  return nearestMs === null ? null : Math.max(1, nearestMs - nowMs);
}

/**
 * Returns a reference clock that ticks right when a notice starts or expires
 * and whenever the application returns to the foreground.
 */
export function useActiveReferenceClock(notices: readonly PublicNotice[]): Date {
  const [referenceClock, setReferenceClock] = useState<Date>(() => new Date());

  useEffect(() => {
    const nowMs = Date.now();
    const delayMs = getNextNoticeTransitionDelayMs(notices, nowMs);
    if (delayMs === null) return undefined;

    const timer = setTimeout(
      () => {
        setReferenceClock(new Date());
      },
      Math.min(delayMs, MAX_TIMEOUT_MS),
    );

    return () => clearTimeout(timer);
  }, [notices, referenceClock]);

  useEffect(() => {
    const subscription = AppState.addEventListener?.('change', (nextState) => {
      if (nextState === 'active') {
        setReferenceClock(new Date());
      }
    });

    const hasDocument =
      typeof document !== 'undefined' &&
      typeof document.addEventListener === 'function';
    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        setReferenceClock(new Date());
      }
    };
    if (hasDocument) {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    return () => {
      subscription?.remove?.();
      if (hasDocument) {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, []);

  return referenceClock;
}
