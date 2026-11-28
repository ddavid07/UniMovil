import { z } from 'zod';
import { isWithinCampusCoverage } from './campus-coverage';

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

export const noticeStatuses = ['draft', 'published', 'withdrawn'] as const;

export type NoticeStatus = (typeof noticeStatuses)[number];

export const noticeEffectiveStates = [
  'draft',
  'scheduled',
  'active',
  'expired',
  'withdrawn',
] as const;

export type NoticeEffectiveState = (typeof noticeEffectiveStates)[number];

export const noticeCoordinatesSchema = z
  .object({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
  })
  .strict()
  .refine((coordinates) => isWithinCampusCoverage(coordinates), {
    message: 'Las coordenadas del aviso deben estar dentro de la cobertura del campus.',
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
  transitLine?: string | null;
  coordinates?: NoticeCoordinates | null;
  startsAt: string;
  expiresAt: string | null;
  updatedAt: string;
  sourceName: string;
  isRestriction: boolean;
  affectsRouting: boolean;
  routeImpactNote?: string | null;
}

export interface AdminNoticeSummary extends PublicNotice {
  id: string;
  status: NoticeStatus;
  effectiveState: NoticeEffectiveState;
  sourceReference: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  publishedBy: string | null;
  publishedAt: string | null;
  withdrawnBy: string | null;
  withdrawnAt: string | null;
  withdrawalReason: string | null;
  revision: number;
  createdAt: string;
}

export const publicNoticeQuerySchema = z
  .object({
    category: z.enum(noticeCategories).optional(),
    isRestriction: z
      .preprocess(
        (value) => (value === 'true' ? true : value === 'false' ? false : value),
        z.boolean(),
      )
      .optional(),
    includeExpired: z
      .preprocess(
        (value) => (value === 'true' ? true : value === 'false' ? false : value),
        z.boolean(),
      )
      .optional(),
  })
  .strict();

export type PublicNoticeQuery = z.infer<typeof publicNoticeQuerySchema>;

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
 * Computes the operational effective state of an administrative notice at `now`
 * distinguishing drafts, scheduled publications, active windows, expired notices
 * and withdrawn notices (HU-057, HU-059).
 */
export function getNoticeEffectiveState(
  notice: Pick<AdminNoticeSummary, 'status' | 'startsAt' | 'expiresAt'>,
  now: Date = new Date(),
): NoticeEffectiveState {
  if (notice.status === 'draft') return 'draft';
  if (notice.status === 'withdrawn') return 'withdrawn';

  const nowMs = now.getTime();
  const startsMs = Date.parse(notice.startsAt);
  if (Number.isNaN(startsMs) || startsMs > nowMs) {
    return 'scheduled';
  }
  if (notice.expiresAt !== null) {
    const expiresMs = Date.parse(notice.expiresAt);
    if (Number.isNaN(expiresMs) || expiresMs <= nowMs) {
      return 'expired';
    }
  }
  return 'active';
}

/**
 * Sorts public notices by priority (high -> medium -> low) and then most recently updated (HU-058.1).
 */
export function sortPublicNotices<
  T extends Pick<PublicNotice, 'priority' | 'updatedAt'>,
>(notices: readonly T[]): T[] {
  return [...notices].sort((a, b) => {
    const priorityDiff = priorityWeight[b.priority] - priorityWeight[a.priority];
    if (priorityDiff !== 0) {
      return priorityDiff;
    }
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });
}

export function validateNoticeValidityWindow(
  startsAt: string,
  expiresAt: string | null | undefined,
): { ok: true } | { ok: false; message: string } {
  const startsMs = Date.parse(startsAt);
  if (Number.isNaN(startsMs)) {
    return { ok: false, message: 'La fecha de inicio del aviso no es válida.' };
  }
  if (expiresAt === null || expiresAt === undefined) {
    return { ok: true };
  }
  const expiresMs = Date.parse(expiresAt);
  if (Number.isNaN(expiresMs)) {
    return { ok: false, message: 'La fecha de caducidad del aviso no es válida.' };
  }
  if (expiresMs <= startsMs) {
    return {
      ok: false,
      message: 'La fecha de caducidad debe ser posterior a la fecha de inicio.',
    };
  }
  return { ok: true };
}

export function validateNoticeRoutingImpact(input: {
  isRestriction: boolean;
  affectsRouting: boolean;
  placeId?: string | null;
  coordinates?: NoticeCoordinates | null;
  routeImpactNote?: string | null;
}): { ok: true } | { ok: false; message: string } {
  if (!input.affectsRouting) {
    return { ok: true };
  }
  if (!input.isRestriction) {
    return {
      ok: false,
      message:
        'Solo una restricción o cierre confirmado puede declarar impacto sobre las rutas.',
    };
  }
  if (!input.coordinates && !input.placeId?.trim()) {
    return {
      ok: false,
      message:
        'Una restricción con impacto en rutas requiere coordenadas dentro del campus o un lugar asociado.',
    };
  }
  if (!input.routeImpactNote?.trim()) {
    return {
      ok: false,
      message:
        'Debes indicar una nota explicativa del alcance cuando la restricción afecte a rutas.',
    };
  }
  return { ok: true };
}

const noticeBaseFields = {
  title: z.string().trim().min(1).max(180),
  summary: z.string().trim().min(1).max(400),
  body: z.string().trim().min(1).max(4000),
  category: z.enum(noticeCategories),
  priority: z.enum(noticePriorities),
  affectedZone: z.string().trim().min(1).max(200),
  placeId: z.string().trim().min(1).max(160).nullable().optional(),
  transitLine: z.string().trim().min(1).max(64).nullable().optional(),
  coordinates: noticeCoordinatesSchema.nullable().optional(),
  sourceName: z.string().trim().min(1).max(160),
  sourceReference: z.string().trim().min(1).max(300).nullable().optional(),
  startsAt: z.string().datetime({ offset: true }),
  expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
  isRestriction: z.boolean().default(false),
  affectsRouting: z.boolean().default(false),
  routeImpactNote: z.string().trim().min(1).max(500).nullable().optional(),
};

export const createAdminNoticeSchema = z
  .object(noticeBaseFields)
  .strict()
  .superRefine((value, context) => {
    const windowCheck = validateNoticeValidityWindow(value.startsAt, value.expiresAt);
    if (!windowCheck.ok) {
      context.addIssue({
        code: 'custom',
        path: ['expiresAt'],
        message: windowCheck.message,
      });
    }
    const routingCheck = validateNoticeRoutingImpact(value);
    if (!routingCheck.ok) {
      context.addIssue({
        code: 'custom',
        path: ['affectsRouting'],
        message: routingCheck.message,
      });
    }
  });

export const updateAdminNoticeSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    title: noticeBaseFields.title.optional(),
    summary: noticeBaseFields.summary.optional(),
    body: noticeBaseFields.body.optional(),
    category: noticeBaseFields.category.optional(),
    priority: noticeBaseFields.priority.optional(),
    affectedZone: noticeBaseFields.affectedZone.optional(),
    placeId: noticeBaseFields.placeId,
    transitLine: noticeBaseFields.transitLine,
    coordinates: noticeBaseFields.coordinates,
    sourceName: noticeBaseFields.sourceName.optional(),
    sourceReference: noticeBaseFields.sourceReference,
    startsAt: noticeBaseFields.startsAt.optional(),
    expiresAt: noticeBaseFields.expiresAt,
    isRestriction: z.boolean().optional(),
    affectsRouting: z.boolean().optional(),
    routeImpactNote: noticeBaseFields.routeImpactNote,
  })
  .strict()
  .refine(
    (value) =>
      value.title !== undefined ||
      value.summary !== undefined ||
      value.body !== undefined ||
      value.category !== undefined ||
      value.priority !== undefined ||
      value.affectedZone !== undefined ||
      value.placeId !== undefined ||
      value.transitLine !== undefined ||
      value.coordinates !== undefined ||
      value.sourceName !== undefined ||
      value.sourceReference !== undefined ||
      value.startsAt !== undefined ||
      value.expiresAt !== undefined ||
      value.isRestriction !== undefined ||
      value.affectsRouting !== undefined ||
      value.routeImpactNote !== undefined,
    { message: 'Debe indicarse al menos un campo para actualizar el aviso.' },
  );

export const publishAdminNoticeSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    startsAt: noticeBaseFields.startsAt.optional(),
    expiresAt: noticeBaseFields.expiresAt,
  })
  .strict();

export const withdrawAdminNoticeSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    reason: z.string().trim().min(1).max(1000),
  })
  .strict();

export const adminNoticeQueueQuerySchema = z
  .object({
    status: z.enum(noticeStatuses).optional(),
    effectiveState: z.enum(noticeEffectiveStates).optional(),
    category: z.enum(noticeCategories).optional(),
    priority: z.enum(noticePriorities).optional(),
    isRestriction: z.enum(['true', 'false']).optional(),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export type CreateAdminNoticeInput = z.infer<typeof createAdminNoticeSchema>;
export type UpdateAdminNoticeInput = z.infer<typeof updateAdminNoticeSchema>;
export type PublishAdminNoticeInput = z.infer<typeof publishAdminNoticeSchema>;
export type WithdrawAdminNoticeInput = z.infer<typeof withdrawAdminNoticeSchema>;
export type AdminNoticeQueueQuery = z.infer<typeof adminNoticeQueueQuerySchema>;
