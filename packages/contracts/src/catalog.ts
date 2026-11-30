import { z } from 'zod';
import { isWithinCampusCoverage } from './campus-coverage';
import type { AuditReasonCode } from './incident-management';

export const PLACE_MAX_REVIEW_AGE_DAYS = 365;
export const ACCESSIBILITY_MAX_REVIEW_AGE_DAYS = 90;
export const REVIEW_DUE_SOON_WINDOW_DAYS = 14;

const DAY_MS = 86_400_000;

export const catalogWorkflowStatuses = ['draft', 'published', 'deactivated'] as const;
export type CatalogWorkflowStatus = (typeof catalogWorkflowStatuses)[number];

export const catalogIconKeys = [
  'building',
  'transport',
  'parking',
  'bicycle',
  'service',
  'entrance',
  'accessibility',
  'library',
  'health',
  'info',
] as const;
export type CatalogIconKey = (typeof catalogIconKeys)[number];

export const accessibilityResourceTypes = [
  'ramp',
  'elevator',
  'entrance',
  'obstacle',
  'tactile_paving',
  'restroom',
  'parking',
  'pathway',
] as const;
export type AccessibilityResourceType = (typeof accessibilityResourceTypes)[number];

export const accessibilityCertaintyStatuses = [
  'confirmed',
  'unknown',
  'unavailable',
  'affected',
] as const;
export type AccessibilityCertaintyStatus =
  (typeof accessibilityCertaintyStatuses)[number];

export const catalogSourceKinds = [
  'internal_review',
  'institutional_doc',
  'community_osm',
  'field_observation',
] as const;
export type CatalogSourceKind = (typeof catalogSourceKinds)[number];

export const dataHealthDomains = ['places', 'accessibility', 'categories'] as const;
export type DataHealthDomain = (typeof dataHealthDomains)[number];

export const dataSourceSyncStatuses = ['ok', 'warning', 'error'] as const;
export type DataSourceSyncStatus = (typeof dataSourceSyncStatuses)[number];

export const reviewHealthStates = ['current', 'due_soon', 'overdue', 'error'] as const;
export type ReviewHealthState = (typeof reviewHealthStates)[number];

export interface CatalogCoordinates {
  latitude: number;
  longitude: number;
}

export const catalogCoordinatesSchema = z
  .object({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
  })
  .strict()
  .refine((coordinates) => isWithinCampusCoverage(coordinates), {
    message:
      'Las coordenadas deben estar dentro de la cobertura del Campus de Moncloa.',
  });

const CATEGORY_CODE_REGEX = /^[a-z0-9][a-z0-9_-]{1,39}$/;

export function normalizeCategoryNameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');
}

function toTimestampMs(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

export function computeEffectiveReviewDueAt(params: {
  kind: 'place' | 'accessibility';
  checkedAt: string | Date;
  sourceExpiresAt?: string | Date | null;
  certaintyStatus?: AccessibilityCertaintyStatus;
  restrictionExpiresAt?: string | Date | null;
}): string | null {
  const checkedMs = toTimestampMs(params.checkedAt);
  if (checkedMs === null) return null;

  const maxAgeDays =
    params.kind === 'place'
      ? PLACE_MAX_REVIEW_AGE_DAYS
      : ACCESSIBILITY_MAX_REVIEW_AGE_DAYS;
  let dueMs = checkedMs + maxAgeDays * DAY_MS;

  const sourceExpiryMs = toTimestampMs(params.sourceExpiresAt);
  if (sourceExpiryMs !== null && sourceExpiryMs < dueMs) {
    dueMs = sourceExpiryMs;
  }

  if (params.kind === 'accessibility' && params.certaintyStatus === 'affected') {
    const restrictionExpiryMs = toTimestampMs(params.restrictionExpiresAt);
    if (restrictionExpiryMs !== null && restrictionExpiryMs < dueMs) {
      dueMs = restrictionExpiryMs;
    }
  }

  return new Date(dueMs).toISOString();
}

export function computeReviewHealth(params: {
  kind: 'place' | 'accessibility' | 'category';
  checkedAt: string | Date;
  sourceExpiresAt?: string | Date | null;
  certaintyStatus?: AccessibilityCertaintyStatus;
  restrictionExpiresAt?: string | Date | null;
  syncErrorMessage?: string | null;
  now?: Date;
}): {
  reviewDueAt: string | null;
  isOverdue: boolean;
  isDueSoon: boolean;
  effectiveCertaintyStatus?: AccessibilityCertaintyStatus;
  healthState: ReviewHealthState;
} {
  if (params.kind === 'category') {
    return {
      reviewDueAt: null,
      isOverdue: false,
      isDueSoon: false,
      healthState: params.syncErrorMessage ? 'error' : 'current',
    };
  }

  const nowMs = (params.now ?? new Date()).getTime();
  const reviewDueAt = computeEffectiveReviewDueAt({
    kind: params.kind,
    checkedAt: params.checkedAt,
    sourceExpiresAt: params.sourceExpiresAt,
    certaintyStatus: params.certaintyStatus,
    restrictionExpiresAt: params.restrictionExpiresAt,
  });
  const dueMs = toTimestampMs(reviewDueAt);
  const isOverdue = dueMs !== null && nowMs >= dueMs;
  const isDueSoon =
    dueMs !== null &&
    !isOverdue &&
    dueMs - nowMs <= REVIEW_DUE_SOON_WINDOW_DAYS * DAY_MS;

  let effectiveCertaintyStatus = params.certaintyStatus;
  if (params.kind === 'accessibility' && effectiveCertaintyStatus !== undefined) {
    const restrictionExpired =
      effectiveCertaintyStatus === 'affected' &&
      (toTimestampMs(params.restrictionExpiresAt) === null ||
        (toTimestampMs(params.restrictionExpiresAt) ?? 0) <= nowMs);
    if (isOverdue || restrictionExpired) {
      effectiveCertaintyStatus = 'unknown';
    }
  }

  const healthState: ReviewHealthState = params.syncErrorMessage
    ? 'error'
    : isOverdue
      ? 'overdue'
      : isDueSoon
        ? 'due_soon'
        : 'current';

  return {
    reviewDueAt,
    isOverdue,
    isDueSoon,
    effectiveCertaintyStatus,
    healthState,
  };
}

export type AccessibilityCertaintyValidationResult =
  { ok: true } | { ok: false; reasonCode: AuditReasonCode; message: string };

export function validateAccessibilityCertaintyRules(input: {
  certaintyStatus: AccessibilityCertaintyStatus;
  sourceKind: CatalogSourceKind;
  evidenceReference?: string | null;
  restrictionSummary?: string | null;
  restrictionStartsAt?: string | Date | null;
  restrictionExpiresAt?: string | Date | null;
}): AccessibilityCertaintyValidationResult {
  if (input.certaintyStatus === 'confirmed') {
    if (input.sourceKind === 'community_osm') {
      return {
        ok: false,
        reasonCode: 'OSM_INSUFFICIENT_FOR_CONFIRMED',
        message:
          'Una etiqueta comunitaria de OpenStreetMap por sí sola no permite marcar accesibilidad como confirmada.',
      };
    }
    if (!input.evidenceReference || input.evidenceReference.trim().length === 0) {
      return {
        ok: false,
        reasonCode: 'MISSING_EVIDENCE_REFERENCE',
        message:
          'El estado confirmed exige indicar una referencia verificable a evidencia o revisión.',
      };
    }
  }

  if (input.certaintyStatus === 'affected') {
    if (!input.restrictionSummary || input.restrictionSummary.trim().length === 0) {
      return {
        ok: false,
        reasonCode: 'MISSING_RESTRICTION_VALIDITY',
        message:
          'El estado affected exige describir la restricción temporal o incidencia observada.',
      };
    }
    const expiryMs = toTimestampMs(input.restrictionExpiresAt);
    if (expiryMs === null) {
      return {
        ok: false,
        reasonCode: 'MISSING_RESTRICTION_VALIDITY',
        message: 'El estado affected requiere una fecha de fin o vigencia comprobable.',
      };
    }
    const startMs = toTimestampMs(input.restrictionStartsAt);
    if (startMs !== null && expiryMs <= startMs) {
      return {
        ok: false,
        reasonCode: 'INVALID_VALIDITY_WINDOW',
        message:
          'La vigencia de la restricción temporal debe terminar después de su inicio.',
      };
    }
  }

  return { ok: true };
}

const isoDatetimeSchema = z.string().datetime({ offset: true });
const optionalTrimmedText = (max: number) => z.string().trim().max(max).nullable();

export const createCatalogCategorySchema = z
  .object({
    code: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        CATEGORY_CODE_REGEX,
        'El código debe usar entre 2 y 40 caracteres (minúsculas, números, guiones o guiones bajos).',
      ),
    name: z.string().trim().min(2).max(60),
    description: optionalTrimmedText(240).optional(),
    iconKey: z.enum(catalogIconKeys).nullable().optional(),
    iconText: z.string().trim().min(1).max(3).default('P'),
    displayOrder: z.number().int().min(0).max(9999).default(100),
  })
  .strict();

export const updateCatalogCategorySchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    name: z.string().trim().min(2).max(60).optional(),
    description: optionalTrimmedText(240).optional(),
    iconKey: z.enum(catalogIconKeys).nullable().optional(),
    iconText: z.string().trim().min(1).max(3).optional(),
    displayOrder: z.number().int().min(0).max(9999).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined ||
      value.description !== undefined ||
      value.iconKey !== undefined ||
      value.iconText !== undefined ||
      value.displayOrder !== undefined,
    { message: 'Debe modificarse al menos un campo de la categoría.' },
  );

export const publishCatalogRecordSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
  })
  .strict();

export const deactivateCatalogRecordSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    reason: z.string().trim().min(3).max(400),
  })
  .strict();

export const adminCategoryQuerySchema = z
  .object({
    status: z.enum(catalogWorkflowStatuses).optional(),
    search: z.string().trim().max(80).optional(),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();

const placeAliasesSchema = z
  .array(z.string().trim().min(1).max(80))
  .max(12)
  .default([]);

export const createCatalogPlaceSchema = z
  .object({
    categoryId: z.string().uuid(),
    name: z.string().trim().min(2).max(140),
    description: optionalTrimmedText(1000).optional(),
    aliases: placeAliasesSchema,
    accessNotes: optionalTrimmedText(500).optional(),
    coordinates: catalogCoordinatesSchema,
    sourceName: z.string().trim().min(2).max(120),
    sourceReference: optionalTrimmedText(300).optional(),
    sourceLicense: optionalTrimmedText(120).optional(),
    checkedAt: isoDatetimeSchema,
    sourceExpiresAt: isoDatetimeSchema.nullable().optional(),
  })
  .strict();

export const updateCatalogPlaceSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    categoryId: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(140).optional(),
    description: optionalTrimmedText(1000).optional(),
    aliases: z.array(z.string().trim().min(1).max(80)).max(12).optional(),
    accessNotes: optionalTrimmedText(500).optional(),
    coordinates: catalogCoordinatesSchema.optional(),
    sourceName: z.string().trim().min(2).max(120).optional(),
    sourceReference: optionalTrimmedText(300).optional(),
    sourceLicense: optionalTrimmedText(120).optional(),
    checkedAt: isoDatetimeSchema.optional(),
    sourceExpiresAt: isoDatetimeSchema.nullable().optional(),
    syncErrorMessage: optionalTrimmedText(300).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.categoryId !== undefined ||
      value.name !== undefined ||
      value.description !== undefined ||
      value.aliases !== undefined ||
      value.accessNotes !== undefined ||
      value.coordinates !== undefined ||
      value.sourceName !== undefined ||
      value.sourceReference !== undefined ||
      value.sourceLicense !== undefined ||
      value.checkedAt !== undefined ||
      value.sourceExpiresAt !== undefined ||
      value.syncErrorMessage !== undefined,
    { message: 'Debe indicarse al menos un campo del lugar para actualizar.' },
  );

export const adminPlaceQuerySchema = z
  .object({
    status: z.enum(catalogWorkflowStatuses).optional(),
    categoryId: z.string().uuid().optional(),
    overdueOnly: z.enum(['true', 'false']).optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export const publicPlaceQuerySchema = z
  .object({
    categoryCode: z.string().trim().max(40).optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict();

export const createAccessibilityResourceSchema = z
  .object({
    placeId: z.string().uuid().nullable().optional(),
    resourceType: z.enum(accessibilityResourceTypes),
    title: z.string().trim().min(2).max(140),
    affectedScope: z.string().trim().min(3).max(200),
    operationalNote: optionalTrimmedText(500).optional(),
    coordinates: catalogCoordinatesSchema.nullable().optional(),
    certaintyStatus: z.literal('unknown').optional().default('unknown'),
    sourceName: z.string().trim().min(2).max(120),
    sourceKind: z.enum(catalogSourceKinds),
    sourceReference: optionalTrimmedText(300).optional(),
    sourceLicense: optionalTrimmedText(120).optional(),
    checkedAt: isoDatetimeSchema,
    sourceExpiresAt: isoDatetimeSchema.nullable().optional(),
  })
  .strict();

export const updateAccessibilityResourceSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    placeId: z.string().uuid().nullable().optional(),
    resourceType: z.enum(accessibilityResourceTypes).optional(),
    title: z.string().trim().min(2).max(140).optional(),
    affectedScope: z.string().trim().min(3).max(200).optional(),
    operationalNote: optionalTrimmedText(500).optional(),
    coordinates: catalogCoordinatesSchema.nullable().optional(),
    certaintyStatus: z.enum(accessibilityCertaintyStatuses).optional(),
    sourceName: z.string().trim().min(2).max(120).optional(),
    sourceKind: z.enum(catalogSourceKinds).optional(),
    evidenceReference: optionalTrimmedText(300).optional(),
    sourceReference: optionalTrimmedText(300).optional(),
    sourceLicense: optionalTrimmedText(120).optional(),
    checkedAt: isoDatetimeSchema.optional(),
    sourceExpiresAt: isoDatetimeSchema.nullable().optional(),
    restrictionSummary: optionalTrimmedText(300).optional(),
    restrictionStartsAt: isoDatetimeSchema.nullable().optional(),
    restrictionExpiresAt: isoDatetimeSchema.nullable().optional(),
    syncErrorMessage: optionalTrimmedText(300).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.placeId !== undefined ||
      value.resourceType !== undefined ||
      value.title !== undefined ||
      value.affectedScope !== undefined ||
      value.operationalNote !== undefined ||
      value.coordinates !== undefined ||
      value.certaintyStatus !== undefined ||
      value.sourceName !== undefined ||
      value.sourceKind !== undefined ||
      value.evidenceReference !== undefined ||
      value.sourceReference !== undefined ||
      value.sourceLicense !== undefined ||
      value.checkedAt !== undefined ||
      value.sourceExpiresAt !== undefined ||
      value.restrictionSummary !== undefined ||
      value.restrictionStartsAt !== undefined ||
      value.restrictionExpiresAt !== undefined ||
      value.syncErrorMessage !== undefined,
    { message: 'Debe indicarse al menos un campo de accesibilidad para actualizar.' },
  );

export const adminAccessibilityQuerySchema = z
  .object({
    status: z.enum(catalogWorkflowStatuses).optional(),
    certaintyStatus: z.enum(accessibilityCertaintyStatuses).optional(),
    placeId: z.string().uuid().optional(),
    overdueOnly: z.enum(['true', 'false']).optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export const publicAccessibilityQuerySchema = z
  .object({
    placePublicId: z.string().trim().max(100).optional(),
    certaintyStatus: z.enum(accessibilityCertaintyStatuses).optional(),
  })
  .strict();

export const adminDataHealthQuerySchema = z
  .object({
    domain: z.enum(dataHealthDomains).optional(),
    overdueOnly: z.enum(['true', 'false']).optional(),
    certaintyStatus: z.enum(accessibilityCertaintyStatuses).optional(),
    hasError: z.enum(['true', 'false']).optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export const updateDataSourceStatusSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    syncStatus: z.enum(dataSourceSyncStatuses),
    lastCheckedAt: isoDatetimeSchema.optional(),
    lastErrorSummary: optionalTrimmedText(300).optional(),
  })
  .strict();

export type CreateCatalogCategoryInput = z.infer<typeof createCatalogCategorySchema>;
export type UpdateCatalogCategoryInput = z.infer<typeof updateCatalogCategorySchema>;
export type AdminCategoryQuery = z.infer<typeof adminCategoryQuerySchema>;

export type CreateCatalogPlaceInput = z.infer<typeof createCatalogPlaceSchema>;
export type UpdateCatalogPlaceInput = z.infer<typeof updateCatalogPlaceSchema>;
export type AdminPlaceQuery = z.infer<typeof adminPlaceQuerySchema>;
export type PublicPlaceQuery = z.infer<typeof publicPlaceQuerySchema>;

export type CreateAccessibilityResourceInput = z.infer<
  typeof createAccessibilityResourceSchema
>;
export type UpdateAccessibilityResourceInput = z.infer<
  typeof updateAccessibilityResourceSchema
>;
export type AdminAccessibilityQuery = z.infer<typeof adminAccessibilityQuerySchema>;
export type PublicAccessibilityQuery = z.infer<typeof publicAccessibilityQuerySchema>;

export type AdminDataHealthQuery = z.infer<typeof adminDataHealthQuerySchema>;
export type UpdateDataSourceStatusInput = z.infer<typeof updateDataSourceStatusSchema>;

export interface CatalogCategorySnapshot {
  id: string;
  code: string;
  name: string;
  description: string | null;
  iconKey: CatalogIconKey | null;
  iconText: string;
  displayOrder: number;
}

export interface AdminCatalogCategory extends CatalogCategorySnapshot {
  status: CatalogWorkflowStatus;
  hasPendingChanges: boolean;
  publishedSnapshot: CatalogCategorySnapshot | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  publishedBy: string | null;
  publishedAt: string | null;
  deactivatedBy: string | null;
  deactivatedAt: string | null;
  deactivationReason: string | null;
  activePlaceCount: number;
  revision: number;
  publishedRevision: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicCatalogCategory {
  code: string;
  name: string;
  description: string | null;
  iconKey: CatalogIconKey | null;
  iconText: string;
  displayOrder: number;
  updatedAt: string;
}

export interface CatalogPlaceSnapshot {
  publicId: string;
  categoryId: string;
  categoryCode: string;
  categoryName: string;
  name: string;
  description: string | null;
  aliases: readonly string[];
  accessNotes: string | null;
  coordinates: CatalogCoordinates;
  sourceName: string;
  sourceReference: string | null;
  sourceLicense: string | null;
  checkedAt: string;
  sourceExpiresAt: string | null;
}

export interface AdminCatalogPlace extends CatalogPlaceSnapshot {
  id: string;
  status: CatalogWorkflowStatus;
  hasPendingChanges: boolean;
  publishedSnapshot: CatalogPlaceSnapshot | null;
  reviewDueAt: string;
  isOverdue: boolean;
  healthState: ReviewHealthState;
  syncErrorMessage: string | null;
  lastSyncErrorAt: string | null;
  publishedBy: string | null;
  publishedAt: string | null;
  deactivatedBy: string | null;
  deactivatedAt: string | null;
  deactivationReason: string | null;
  revision: number;
  publishedRevision: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicCatalogPlace {
  publicId: string;
  categoryCode: string;
  categoryName: string;
  name: string;
  description: string | null;
  aliases: readonly string[];
  accessNotes: string | null;
  coordinates: CatalogCoordinates;
  sourceName: string;
  sourceReference: string | null;
  sourceLicense: string | null;
  checkedAt: string;
  reviewDueAt: string;
  isOutdated: boolean;
  updatedAt: string;
}

export interface AccessibilityResourceSnapshot {
  publicId: string;
  placeId: string | null;
  placePublicId: string | null;
  placeName: string | null;
  resourceType: AccessibilityResourceType;
  title: string;
  affectedScope: string;
  operationalNote: string | null;
  coordinates: CatalogCoordinates | null;
  certaintyStatus: AccessibilityCertaintyStatus;
  sourceName: string;
  sourceKind: CatalogSourceKind;
  evidenceReference: string | null;
  sourceReference: string | null;
  sourceLicense: string | null;
  checkedAt: string;
  sourceExpiresAt: string | null;
  restrictionSummary: string | null;
  restrictionStartsAt: string | null;
  restrictionExpiresAt: string | null;
}

export interface AdminAccessibilityResource extends AccessibilityResourceSnapshot {
  id: string;
  status: CatalogWorkflowStatus;
  hasPendingChanges: boolean;
  publishedSnapshot: AccessibilityResourceSnapshot | null;
  effectiveCertaintyStatus: AccessibilityCertaintyStatus;
  reviewDueAt: string;
  isOverdue: boolean;
  healthState: ReviewHealthState;
  syncErrorMessage: string | null;
  lastSyncErrorAt: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  publishedBy: string | null;
  publishedAt: string | null;
  deactivatedBy: string | null;
  deactivatedAt: string | null;
  deactivationReason: string | null;
  revision: number;
  publishedRevision: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicAccessibilityResource {
  publicId: string;
  placePublicId: string | null;
  placeName: string | null;
  resourceType: AccessibilityResourceType;
  title: string;
  affectedScope: string;
  operationalNote: string | null;
  coordinates: CatalogCoordinates | null;
  certaintyStatus: AccessibilityCertaintyStatus;
  isVerifiedAccessible: boolean;
  sourceName: string;
  sourceKind: CatalogSourceKind;
  sourceReference: string | null;
  sourceLicense: string | null;
  checkedAt: string;
  reviewDueAt: string;
  isOutdated: boolean;
  restrictionSummary: string | null;
  restrictionStartsAt: string | null;
  restrictionExpiresAt: string | null;
  authorityNotice: string;
  updatedAt: string;
}

export interface AdminDataSourceSummary {
  datasetKey: string;
  displayName: string;
  domain: DataHealthDomain;
  sourceName: string;
  acquisitionMethod: string;
  license: string | null;
  validityDays: number | null;
  lastUpdatedAt: string;
  lastCheckedAt: string | null;
  nextReviewAt: string | null;
  isOverdue: boolean;
  syncStatus: DataSourceSyncStatus;
  lastErrorSummary: string | null;
  lastErrorAt: string | null;
  totalCount: number;
  publishedCount: number;
  overdueCount: number;
  errorCount: number;
  revision: number;
}

export interface AdminDataHealthRecord {
  domain: DataHealthDomain;
  recordId: string;
  publicId: string;
  title: string;
  status: CatalogWorkflowStatus;
  sourceName: string;
  acquisitionMethod: string;
  updatedAt: string;
  checkedAt: string;
  reviewDueAt: string | null;
  isOverdue: boolean;
  certaintyStatus: AccessibilityCertaintyStatus | null;
  effectiveCertaintyStatus: AccessibilityCertaintyStatus | null;
  syncErrorMessage: string | null;
  lastSyncErrorAt: string | null;
  healthState: ReviewHealthState;
}
