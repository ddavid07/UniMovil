import { z } from 'zod';

export const noticeCategories = [
  'closure',
  'accessibility',
  'transit',
  'event',
  'maintenance',
  'general',
] as const;

export type NoticeCategory = (typeof noticeCategories)[number];

export const noticePriorities = ['high', 'medium', 'low'] as const;

export type NoticePriority = (typeof noticePriorities)[number];

export const publicNoticeQuerySchema = z.object({
  category: z.enum(noticeCategories).optional(),
  includeExpired: z.boolean().optional(),
});

export interface NoticeCoordinates {
  latitude: number;
  longitude: number;
}

export interface PublicNotice {
  publicId: string;
  title: string;
  summary: string;
  body: string;
  category: NoticeCategory;
  priority: NoticePriority;
  affectedZone: string;
  placeId?: string | null;
  coordinates?: NoticeCoordinates | null;
  startsAt: string;
  expiresAt: string | null;
  updatedAt: string;
  sourceName: string;
  isRestriction: boolean;
  affectsRouting: boolean;
  routeImpactNote?: string | null;
}

const priorityWeight: Record<NoticePriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

/**
 * Returns true only when the notice has started and has not expired at `now`.
 * Expired notices are never treated as active (HU-016.3).
 */
export function isNoticeActive(
  notice: Pick<PublicNotice, 'startsAt' | 'expiresAt'>,
  now: Date = new Date(),
): boolean {
  const nowMs = now.getTime();
  const startsMs = Date.parse(notice.startsAt);
  if (Number.isNaN(startsMs) || startsMs > nowMs) {
    return false;
  }
  if (notice.expiresAt === null) {
    return true;
  }
  const expiresMs = Date.parse(notice.expiresAt);
  if (Number.isNaN(expiresMs)) {
    return false;
  }
  return expiresMs > nowMs;
}

/**
 * Sorts public notices by priority (high -> medium -> low) and then most recently updated (HU-058.1).
 */
export function sortPublicNotices<T extends Pick<PublicNotice, 'priority' | 'updatedAt'>>(
  notices: readonly T[],
): T[] {
  return [...notices].sort((a, b) => {
    const priorityDiff = priorityWeight[b.priority] - priorityWeight[a.priority];
    if (priorityDiff !== 0) {
      return priorityDiff;
    }
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });
}
