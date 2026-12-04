import { z } from 'zod';
import { catalogCoordinatesSchema, type CatalogCoordinates } from './catalog';

export const EMT_GTFS_DATASET_URL =
  'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid';
export const EMT_GTFS_LICENSE_NAME = 'Open Data Commons Attribution License';
export const EMT_GTFS_LICENSE_URL = 'https://opendatacommons.org/licenses/by/1-0/';
export const EMT_GTFS_SOURCE_NAME = 'EMT Madrid';
export const GTFS_MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const GTFS_MAX_ISSUES_REPORTED = 50;

export const transitSourceKinds = ['manual', 'gtfs_emt'] as const;
export type TransitSourceKind = (typeof transitSourceKinds)[number];

export const manualTransitQualityStatuses = ['provisional', 'confirmed'] as const;
export type ManualTransitQualityStatus = (typeof manualTransitQualityStatuses)[number];

export const transitImportRunStatuses = [
  'preview_ready',
  'preview_blocked',
  'applied',
  'failed',
  'superseded',
  'noop_idempotent',
] as const;
export type TransitImportRunStatus = (typeof transitImportRunStatuses)[number];

export const gtfsIssueSeverities = ['blocking', 'warning'] as const;
export type GtfsIssueSeverity = (typeof gtfsIssueSeverities)[number];

export const gtfsIssueCategories = [
  'archive',
  'format',
  'schema',
  'relation',
  'date_range',
  'bounds',
  'duplicate_id',
  'empty_campus_scope',
] as const;
export type GtfsIssueCategory = (typeof gtfsIssueCategories)[number];

export const transitFeedValidityStates = ['valid', 'outdated', 'unknown'] as const;
export type TransitFeedValidityState = (typeof transitFeedValidityStates)[number];

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;
const GTFS_TIME_REGEX = /^([0-3]?\d|4[0-7]):([0-5]\d):([0-5]\d)$/;

function formatEuropeMadridDate(referenceNow: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(referenceNow);
  const year = parts.find((part) => part.type === 'year')?.value ?? '1970';
  const month = parts.find((part) => part.type === 'month')?.value ?? '01';
  const day = parts.find((part) => part.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function isValidIsoCalendarDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) return false;
  const [yearText, monthText, dayText] = value.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/**
 * Evaluates declared GTFS service dates without inventing an expiry when none exists.
 */
export function evaluateGtfsServiceValidity(
  serviceStart: string | null | undefined,
  serviceEnd: string | null | undefined,
  now: Date = new Date(),
): TransitFeedValidityState {
  if (!serviceStart && !serviceEnd) return 'unknown';
  if (serviceEnd && !isValidIsoCalendarDate(serviceEnd)) return 'unknown';
  if (serviceStart && !isValidIsoCalendarDate(serviceStart)) return 'unknown';
  if (!serviceEnd) return 'unknown';

  const todayMadrid = formatEuropeMadridDate(now);
  return serviceEnd < todayMadrid ? 'outdated' : 'valid';
}

export function parseGtfsTimeSeconds(value: string): number | null {
  const match = GTFS_TIME_REGEX.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  return hours * 3600 + minutes * 60 + seconds;
}

export interface GtfsValidationIssue {
  severity: GtfsIssueSeverity;
  category: GtfsIssueCategory;
  file: string;
  row: number | null;
  field: string | null;
  code: string;
  message: string;
}

export interface GtfsImportDiffCounts {
  stopsCreated: number;
  stopsUpdated: number;
  stopsDeactivated: number;
  linesCreated: number;
  linesUpdated: number;
  linesDeactivated: number;
  servicesCount: number;
  exceptionsCount: number;
  patternsCount: number;
  tripsCount: number;
  unchangedSkipped: number;
}

export interface TransitImportRunSummary {
  id: string;
  sourceName: string;
  sourceUrl: string;
  license: string;
  fileName: string;
  archiveSha256: string;
  status: TransitImportRunStatus;
  providerUpdatedAt: string | null;
  declaredServiceStart: string | null;
  declaredServiceEnd: string | null;
  validityState: TransitFeedValidityState;
  isDuplicateOfActiveSnapshot: boolean;
  activeSnapshotPreserved: boolean;
  blockingCount: number;
  warningCount: number;
  issues: GtfsValidationIssue[];
  diff: GtfsImportDiffCounts;
  createdBy: string | null;
  appliedBy: string | null;
  createdAt: string;
  appliedAt: string | null;
  expiresAt: string | null;
  revision: number;
}

export interface TransitSourceHealthSummary {
  datasetKey: 'emt_gtfs';
  sourceName: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  activeSnapshotId: string | null;
  activeSnapshotSha256: string | null;
  activeSnapshotRevision: number;
  providerUpdatedAt: string | null;
  lastImportedAt: string | null;
  lastCheckedAt: string | null;
  declaredServiceStart: string | null;
  declaredServiceEnd: string | null;
  validityState: TransitFeedValidityState;
  hasPendingRetry: boolean;
  lastAttemptId: string | null;
  lastAttemptStatus: TransitImportRunStatus | null;
  lastAttemptAt: string | null;
  lastBlockingIssues: GtfsValidationIssue[];
  counts: {
    manualStops: number;
    gtfsStops: number;
    manualLines: number;
    gtfsLines: number;
    locallyDeactivatedStops: number;
    locallyDeactivatedLines: number;
  };
}

export interface AdminTransitStop {
  id: string;
  externalStopId: string;
  sourceKind: TransitSourceKind;
  name: string;
  reference: string;
  coordinates: CatalogCoordinates;
  sourceUrl: string | null;
  manualQualityStatus: ManualTransitQualityStatus | null;
  localDeactivated: boolean;
  localDeactivationReason: string | null;
  localDeactivatedAt: string | null;
  sourceMissingInLatestSnapshot: boolean;
  isEffectivelyActive: boolean;
  revision: number;
  updatedAt: string;
}

export interface ManualScheduleTripInput {
  serviceId: string;
  departureTime: string;
  arrivalTime?: string;
}

export interface ManualTransitServiceInput {
  id: string;
  startDate: string;
  endDate: string;
  weekdays: readonly [boolean, boolean, boolean, boolean, boolean, boolean, boolean];
}

export interface ManualTransitPatternInput {
  id: string;
  directionId: string;
  headsign: string;
  stopIds: string[];
  departures: string[];
  serviceId: string;
  startDate: string;
  endDate: string;
  weekdays: readonly [boolean, boolean, boolean, boolean, boolean, boolean, boolean];
}

export interface AdminTransitLine {
  id: string;
  externalLineId: string;
  sourceKind: TransitSourceKind;
  reference: string;
  name: string;
  color: string;
  textColor: string;
  sourceUrl: string | null;
  manualQualityStatus: ManualTransitQualityStatus | null;
  localDeactivated: boolean;
  localDeactivationReason: string | null;
  localDeactivatedAt: string | null;
  sourceMissingInLatestSnapshot: boolean;
  isEffectivelyActive: boolean;
  stopIds: string[];
  patternsCount: number;
  tripsCount: number;
  patterns: ManualTransitPatternInput[];
  revision: number;
  updatedAt: string;
}

const externalCodeSchema = z
  .string()
  .trim()
  .min(1, 'El identificador de parada o línea es obligatorio.')
  .max(64)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/, {
    message: 'El código solo admite letras, números y guiones/puntos.',
  });

const optionalTrimmedUrl = z
  .string()
  .trim()
  .max(400)
  .url('La URL de referencia no es válida.')
  .nullable()
  .optional();

export const createManualTransitStopSchema = z
  .object({
    externalStopId: externalCodeSchema,
    name: z.string().trim().min(2).max(140),
    reference: z.string().trim().min(1).max(32),
    coordinates: catalogCoordinatesSchema,
    sourceUrl: optionalTrimmedUrl,
    manualQualityStatus: z.enum(manualTransitQualityStatuses).default('provisional'),
  })
  .strict();

export const updateManualTransitStopSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    name: z.string().trim().min(2).max(140).optional(),
    reference: z.string().trim().min(1).max(32).optional(),
    coordinates: catalogCoordinatesSchema.optional(),
    sourceUrl: optionalTrimmedUrl,
    manualQualityStatus: z.enum(manualTransitQualityStatuses).optional(),
  })
  .strict();

const isoDateFieldSchema = z
  .string()
  .trim()
  .refine((value) => isValidIsoCalendarDate(value), {
    message: 'La fecha debe tener formato AAAA-MM-DD válido.',
  });

const manualPatternSchema = z
  .object({
    id: externalCodeSchema,
    directionId: z.string().trim().min(1).max(16),
    headsign: z.string().trim().min(2).max(140),
    stopIds: z
      .array(externalCodeSchema)
      .min(2, 'Cada recorrido manual requiere al menos dos paradas ordenadas.')
      .max(60),
    departures: z
      .array(
        z
          .string()
          .trim()
          .refine((value) => parseGtfsTimeSeconds(value) !== null, {
            message: 'Cada salida debe tener formato HH:MM:SS válido.',
          }),
      )
      .min(1, 'Cada recorrido manual requiere al menos una hora de salida.')
      .max(240),
    serviceId: externalCodeSchema.default('manual-default'),
    startDate: isoDateFieldSchema,
    endDate: isoDateFieldSchema,
    weekdays: z.tuple([
      z.boolean(),
      z.boolean(),
      z.boolean(),
      z.boolean(),
      z.boolean(),
      z.boolean(),
      z.boolean(),
    ]),
  })
  .strict()
  .refine((value) => value.startDate <= value.endDate, {
    message: 'La fecha de fin del calendario debe ser igual o posterior al inicio.',
  })
  .refine((value) => value.weekdays.some(Boolean), {
    message: 'El calendario debe estar activo al menos un día de la semana.',
  });

export const createManualTransitLineSchema = z
  .object({
    externalLineId: externalCodeSchema,
    reference: z.string().trim().min(1).max(32),
    name: z.string().trim().min(2).max(140),
    color: z.string().trim().regex(HEX_COLOR_REGEX).default('#163C6B'),
    textColor: z.string().trim().regex(HEX_COLOR_REGEX).default('#FFFFFF'),
    sourceUrl: optionalTrimmedUrl,
    manualQualityStatus: z.enum(manualTransitQualityStatuses).default('provisional'),
    patterns: z.array(manualPatternSchema).min(1).max(10),
  })
  .strict();

export const updateManualTransitLineSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    reference: z.string().trim().min(1).max(32).optional(),
    name: z.string().trim().min(2).max(140).optional(),
    color: z.string().trim().regex(HEX_COLOR_REGEX).optional(),
    textColor: z.string().trim().regex(HEX_COLOR_REGEX).optional(),
    sourceUrl: optionalTrimmedUrl,
    manualQualityStatus: z.enum(manualTransitQualityStatuses).optional(),
    patterns: z.array(manualPatternSchema).min(1).max(10).optional(),
  })
  .strict();

export const setTransitLocalStatusSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    deactivated: z.boolean(),
    reason: z.string().trim().max(400).optional(),
  })
  .strict()
  .superRefine((input, context) => {
    if (input.deactivated && (!input.reason || input.reason.trim().length < 3)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message:
          'Debes indicar un motivo de al menos 3 caracteres para desactivar localmente.',
      });
    }
  });

export const adminTransitEntitiesQuerySchema = z
  .object({
    sourceKind: z.enum(transitSourceKinds).optional(),
    includeDeactivated: z.enum(['true', 'false']).optional(),
    includeMissing: z.enum(['true', 'false']).optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().min(1).max(500).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();

export const previewGtfsImportMetadataSchema = z
  .object({
    providerUpdatedAt: z
      .string()
      .trim()
      .datetime({ offset: true, message: 'La fecha del proveedor no es válida.' })
      .nullable()
      .optional(),
  })
  .strict();

export const applyGtfsImportSchema = z
  .object({
    expectedActiveSnapshotRevision: z.number().int().min(0).optional(),
  })
  .strict();

export const recordTransitSourceCheckSchema = z
  .object({
    expectedRevision: z.number().int().min(0),
    providerUpdatedAt: z
      .string()
      .trim()
      .datetime({ offset: true })
      .nullable()
      .optional(),
  })
  .strict();

export type CreateManualTransitStopInput = z.infer<
  typeof createManualTransitStopSchema
>;
export type UpdateManualTransitStopInput = z.infer<
  typeof updateManualTransitStopSchema
>;
export type CreateManualTransitLineInput = z.infer<
  typeof createManualTransitLineSchema
>;
export type UpdateManualTransitLineInput = z.infer<
  typeof updateManualTransitLineSchema
>;
export type SetTransitLocalStatusInput = z.infer<typeof setTransitLocalStatusSchema>;
export type AdminTransitEntitiesQuery = z.infer<typeof adminTransitEntitiesQuerySchema>;
export type ApplyGtfsImportInput = z.infer<typeof applyGtfsImportSchema>;
export type RecordTransitSourceCheckInput = z.infer<
  typeof recordTransitSourceCheckSchema
>;
