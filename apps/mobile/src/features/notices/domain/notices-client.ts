import { HttpFailure } from '../../../shared/errors';
import {
  isNoticeActive,
  sortPublicNotices,
  type NoticeCategory,
  type PublicNotice,
} from '@unimovil/contracts';

export interface NoticesFeedResult {
  notices: PublicNotice[];
  fetchedAt: string;
}

/**
 * Filters out expired or not-yet-started notices and sorts active ones by priority and date.
 */
export function prepareActiveNotices(
  notices: readonly PublicNotice[],
  category?: NoticeCategory,
  now: Date = new Date(),
): PublicNotice[] {
  const active = notices.filter((notice) => {
    if (!isNoticeActive(notice, now)) {
      return false;
    }
    if (category && notice.category !== category) {
      return false;
    }
    return true;
  });
  return sortPublicNotices(active);
}

/**
 * Formats the validity window of a notice in Spanish without hiding missing end dates.
 */
export function formatNoticeValidity(
  startsAt: string,
  expiresAt: string | null,
): string {
  const startLabel = new Date(startsAt).toLocaleString('es-ES', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
  if (!expiresAt) {
    return `Desde ${startLabel} · Sin fecha de fin definida`;
  }
  const endLabel = new Date(expiresAt).toLocaleString('es-ES', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
  return `Del ${startLabel} al ${endLabel}`;
}

/**
 * Fetches published notices from the public API when configured.
 * Returns an empty list when no API base URL is configured in the environment.
 */
export async function fetchPublicNotices(
  apiBaseUrl: string | undefined,
  signal?: AbortSignal,
): Promise<NoticesFeedResult> {
  const fetchedAt = new Date().toISOString();
  if (!apiBaseUrl) {
    return { notices: [], fetchedAt };
  }

  const response = await fetch(`${apiBaseUrl.replace(/\/$/, '')}/notices`, {
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new HttpFailure(response.status);
  }

  const payload = (await response.json()) as
    { items?: PublicNotice[] } | PublicNotice[];
  const rawItems = Array.isArray(payload) ? payload : payload.items;
  if (!Array.isArray(rawItems)) throw new HttpFailure(502);
  return {
    notices: prepareActiveNotices(rawItems),
    fetchedAt,
  };
}
