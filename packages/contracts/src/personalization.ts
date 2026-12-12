import { z } from 'zod';
import { isWithinCampusCoverage } from './campus-coverage';

export const mobilityModes = ['walking', 'transit'] as const;
export type MobilityMode = (typeof mobilityModes)[number];

export const mobilityPriorities = [
  'fastest',
  'accessible',
  'fewest_transfers',
] as const;
export type MobilityPriority = (typeof mobilityPriorities)[number];

export const supportedLanguages = ['es', 'en'] as const;
export type SupportedLanguage = (typeof supportedLanguages)[number];

export const distanceUnits = ['metric', 'imperial'] as const;
export type DistanceUnit = (typeof distanceUnits)[number];

export const timeFormats = ['24h', '12h'] as const;
export type TimeFormat = (typeof timeFormats)[number];

export const preferenceResetSections = [
  'mobility',
  'notifications',
  'presentation',
  'privacy',
  'all',
] as const;
export type PreferenceResetSection = (typeof preferenceResetSections)[number];

export const routeEndpointKinds = ['place', 'stop', 'coordinates'] as const;
export type RouteEndpointKind = (typeof routeEndpointKinds)[number];

export const recentHistoryEntryTypes = ['search', 'route'] as const;
export type RecentHistoryEntryType = (typeof recentHistoryEntryTypes)[number];

export const personalNotificationCategories = [
  'favorites',
  'own_incidents',
  'general',
] as const;
export type PersonalNotificationCategory =
  (typeof personalNotificationCategories)[number];

export const personalNotificationEventTypes = [
  'notice_published',
  'incident_status_changed',
] as const;
export type PersonalNotificationEventType =
  (typeof personalNotificationEventTypes)[number];

export const personalNotificationResourceTypes = ['notice', 'incident'] as const;
export type PersonalNotificationResourceType =
  (typeof personalNotificationResourceTypes)[number];

export const MAX_SAVED_ROUTES_PER_USER = 50;
export const MAX_RECENT_HISTORY_ENTRIES = 30;
export const PUBLIC_SHARE_VERSION = '1';

export const quietHoursTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'La hora debe tener formato HH:MM.');

export const DEFAULT_USER_PREFERENCES = {
  preferredModes: ['walking', 'transit'] as readonly MobilityMode[],
  mobilityPriority: 'fastest' as MobilityPriority,
  notifyFavorites: true,
  notifyOwnIncidents: true,
  notifyGeneralAlerts: false,
  quietHoursEnabled: false,
  quietHoursStart: '22:00' as string | null,
  quietHoursEnd: '08:00' as string | null,
  language: 'es' as SupportedLanguage,
  distanceUnit: 'metric' as DistanceUnit,
  timeFormat: '24h' as TimeFormat,
  saveRecentHistory: true,
};

export interface UserPreferences {
  preferredModes: readonly MobilityMode[];
  mobilityPriority: MobilityPriority;
  notifyFavorites: boolean;
  notifyOwnIncidents: boolean;
  notifyGeneralAlerts: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  language: SupportedLanguage;
  distanceUnit: DistanceUnit;
  timeFormat: TimeFormat;
  saveRecentHistory: boolean;
  revision: number;
  updatedAt: string;
}

export const userPreferencesPatchSchema = z
  .object({
    preferredModes: z
      .array(z.enum(mobilityModes))
      .min(1, 'Selecciona al menos un medio de transporte.')
      .max(2)
      .transform((modes) => Array.from(new Set(modes)))
      .optional(),
    mobilityPriority: z.enum(mobilityPriorities).optional(),
    notifyFavorites: z.boolean().optional(),
    notifyOwnIncidents: z.boolean().optional(),
    notifyGeneralAlerts: z.boolean().optional(),
    quietHoursEnabled: z.boolean().optional(),
    quietHoursStart: quietHoursTimeSchema.nullable().optional(),
    quietHoursEnd: quietHoursTimeSchema.nullable().optional(),
    language: z.enum(supportedLanguages).optional(),
    distanceUnit: z.enum(distanceUnits).optional(),
    timeFormat: z.enum(timeFormats).optional(),
    saveRecentHistory: z.boolean().optional(),
    expectedRevision: z.number().int().positive().optional(),
  })
  .strict()
  .refine(
    (value) => {
      if (value.quietHoursEnabled === true) {
        if (value.quietHoursStart === null || value.quietHoursEnd === null) {
          return false;
        }
      }
      if (
        value.quietHoursStart &&
        value.quietHoursEnd &&
        value.quietHoursStart === value.quietHoursEnd
      ) {
        return false;
      }
      return true;
    },
    {
      message:
        'El horario de silencio requiere horas de inicio y fin válidas y distintas entre sí.',
    },
  );

export type UserPreferencesPatchInput = z.infer<typeof userPreferencesPatchSchema>;

export const resetPreferencesSchema = z
  .object({
    section: z.enum(preferenceResetSections).default('all'),
    expectedRevision: z.number().int().positive().optional(),
  })
  .strict();

export type ResetPreferencesInput = z.infer<typeof resetPreferencesSchema>;

const endpointCoordinatesSchema = z
  .object({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
  })
  .refine((coordinates) => isWithinCampusCoverage(coordinates), {
    message: 'Las coordenadas deben encontrarse dentro del campus de Moncloa.',
  });

export const routeEndpointSchema = z
  .object({
    kind: z.enum(routeEndpointKinds),
    ref: z.string().trim().min(1).max(160).nullable(),
    label: z.string().trim().min(1).max(120),
    coordinates: endpointCoordinatesSchema.nullable().optional(),
  })
  .strict()
  .superRefine((endpoint, context) => {
    if (endpoint.kind === 'coordinates') {
      if (!endpoint.coordinates) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Un punto por coordenadas requiere latitud y longitud válidas.',
        });
      }
      return;
    }
    if (!endpoint.ref) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Un lugar o parada debe incluir su identificador público.',
      });
    }
  });

export type RouteEndpoint = z.infer<typeof routeEndpointSchema>;

export interface SavedRoute {
  id: string;
  label: string;
  origin: RouteEndpoint;
  destination: RouteEndpoint;
  preferredMode: MobilityMode;
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export const savedRouteCreateSchema = z
  .object({
    label: z.string().trim().min(1).max(80),
    origin: routeEndpointSchema,
    destination: routeEndpointSchema,
    preferredMode: z.enum(mobilityModes).default('walking'),
  })
  .strict();

export type SavedRouteCreateInput = z.infer<typeof savedRouteCreateSchema>;

export const savedRoutePatchSchema = z
  .object({
    label: z.string().trim().min(1).max(80).optional(),
    origin: routeEndpointSchema.optional(),
    destination: routeEndpointSchema.optional(),
    preferredMode: z.enum(mobilityModes).optional(),
    expectedRevision: z.number().int().positive().optional(),
  })
  .strict()
  .refine(
    (patch) =>
      patch.label !== undefined ||
      patch.origin !== undefined ||
      patch.destination !== undefined ||
      patch.preferredMode !== undefined,
    { message: 'Indica al menos un campo de la ruta que quieras actualizar.' },
  );

export type SavedRoutePatchInput = z.infer<typeof savedRoutePatchSchema>;

export interface RecentHistoryEntry {
  id: string;
  entryType: RecentHistoryEntryType;
  queryText: string | null;
  origin: RouteEndpoint | null;
  destination: RouteEndpoint | null;
  preferredMode: MobilityMode | null;
  createdAt: string;
}

export interface PersonalNotification {
  id: string;
  category: PersonalNotificationCategory;
  eventType: PersonalNotificationEventType;
  resourceType: PersonalNotificationResourceType;
  resourceId: string;
  createdAt: string;
  readAt: string | null;
}

export const createRecentHistorySchema = z.discriminatedUnion('entryType', [
  z
    .object({
      entryType: z.literal('search'),
      queryText: z.string().trim().min(2).max(120),
    })
    .strict(),
  z
    .object({
      entryType: z.literal('route'),
      origin: routeEndpointSchema,
      destination: routeEndpointSchema,
      preferredMode: z.enum(mobilityModes).default('walking'),
    })
    .strict(),
]);

export type CreateRecentHistoryInput = z.infer<typeof createRecentHistorySchema>;

export interface PersonalDataOverview {
  account: {
    id: string;
    email: string | null;
    role: string;
    relationship: string | null;
  };
  preferences: UserPreferences;
  counts: {
    favorites: number;
    savedRoutes: number;
    recentHistory: number;
    notifications: number;
    ownIncidents: number;
  };
  purposes: readonly {
    category:
      | 'account'
      | 'preferences'
      | 'saved_routes'
      | 'recent_history'
      | 'favorites'
      | 'notifications';
    purpose: string;
    retention: string;
  }[];
}

export type SharedLinkTarget =
  | { kind: 'none' }
  | { kind: 'place'; placeId: string }
  | {
      kind: 'route';
      origin: RouteEndpoint;
      destination: RouteEndpoint;
      mode: MobilityMode;
    }
  | { kind: 'invalid'; reason: string };

function readParamValue(
  source: URLSearchParams | Record<string, string | string[] | undefined>,
  key: string,
): string | undefined {
  if (source instanceof URLSearchParams) {
    return source.get(key) ?? undefined;
  }
  const value = source[key];
  return Array.isArray(value) ? value[0] : value;
}

function appendShareOrigin(baseUrl: string, searchParams: URLSearchParams): string {
  const value = baseUrl.trim();
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) end -= 1;
  const trimmed = value.slice(0, end);
  return `${trimmed}/?${searchParams.toString()}`;
}

/** Builds a public, non-personal share link to a campus place or transit stop (HU-017). */
export function buildPublicPlaceShareUrl(baseUrl: string, placeId: string): string {
  const cleanPlaceId = placeId.trim();
  if (!cleanPlaceId || cleanPlaceId.length > 160) {
    throw new Error('Identificador de lugar público no válido para compartir.');
  }
  const params = new URLSearchParams();
  params.set('v', PUBLIC_SHARE_VERSION);
  params.set('share', 'place');
  params.set('placeId', cleanPlaceId);
  return appendShareOrigin(baseUrl, params);
}

/**
 * Builds a public, non-personal share link to a campus route (HU-066).
 * Uses an explicit parameter allowlist so session, identity and history never leak.
 */
export function buildPublicRouteShareUrl(
  baseUrl: string,
  input: {
    origin: RouteEndpoint;
    destination: RouteEndpoint;
    mode: MobilityMode;
  },
): string {
  const parsed = routeEndpointSchema.safeParse(input.origin);
  const parsedDestination = routeEndpointSchema.safeParse(input.destination);
  if (!parsed.success || !parsedDestination.success) {
    throw new Error('La ruta compartida contiene puntos no válidos.');
  }
  const params = new URLSearchParams();
  params.set('v', PUBLIC_SHARE_VERSION);
  params.set('share', 'route');
  params.set('mode', input.mode);
  params.set('ok', parsed.data.kind);
  if (parsed.data.ref) params.set('or', parsed.data.ref);
  params.set('ol', parsed.data.label);
  if (parsed.data.kind === 'coordinates' && parsed.data.coordinates) {
    params.set('olat', parsed.data.coordinates.latitude.toFixed(6));
    params.set('olon', parsed.data.coordinates.longitude.toFixed(6));
  }
  params.set('dk', parsedDestination.data.kind);
  if (parsedDestination.data.ref) params.set('dr', parsedDestination.data.ref);
  params.set('dl', parsedDestination.data.label);
  if (
    parsedDestination.data.kind === 'coordinates' &&
    parsedDestination.data.coordinates
  ) {
    params.set('dlat', parsedDestination.data.coordinates.latitude.toFixed(6));
    params.set('dlon', parsedDestination.data.coordinates.longitude.toFixed(6));
  }
  return appendShareOrigin(baseUrl, params);
}

function parseSharedEndpoint(
  source: URLSearchParams | Record<string, string | string[] | undefined>,
  prefix: 'o' | 'd',
): RouteEndpoint | null {
  const kindRaw = readParamValue(source, `${prefix}k`);
  const refRaw = readParamValue(source, `${prefix}r`)?.trim() ?? null;
  const labelRaw = readParamValue(source, `${prefix}l`)?.trim();
  const latRaw = readParamValue(source, `${prefix}lat`);
  const lonRaw = readParamValue(source, `${prefix}lon`);

  if (!kindRaw || !labelRaw) return null;
  let coordinates: { latitude: number; longitude: number } | null = null;
  if (latRaw !== undefined || lonRaw !== undefined) {
    const latitude = Number(latRaw);
    const longitude = Number(lonRaw);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return null;
    }
    coordinates = { latitude, longitude };
  }

  const candidate = {
    kind: kindRaw,
    ref: kindRaw === 'coordinates' ? null : refRaw,
    label: labelRaw,
    coordinates,
  };
  const parsed = routeEndpointSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

/** Parses and validates allowlisted public share parameters from a deep link or URL. */
export function parsePublicShareParams(
  source: URLSearchParams | Record<string, string | string[] | undefined>,
): SharedLinkTarget {
  const shareType = readParamValue(source, 'share');
  if (!shareType) return { kind: 'none' };

  const version = readParamValue(source, 'v');
  if (version !== PUBLIC_SHARE_VERSION) {
    return {
      kind: 'invalid',
      reason: 'El enlace compartido tiene una versión incompatible o incompleta.',
    };
  }

  if (shareType === 'place') {
    const placeId = readParamValue(source, 'placeId')?.trim();
    if (!placeId || placeId.length > 160) {
      return {
        kind: 'invalid',
        reason: 'El enlace compartido no incluye un identificador de lugar válido.',
      };
    }
    return { kind: 'place', placeId };
  }

  if (shareType === 'route') {
    const modeRaw = readParamValue(source, 'mode') ?? 'walking';
    if (modeRaw !== 'walking' && modeRaw !== 'transit') {
      return {
        kind: 'invalid',
        reason: 'El enlace compartido especifica un modo de transporte no válido.',
      };
    }
    const origin = parseSharedEndpoint(source, 'o');
    const destination = parseSharedEndpoint(source, 'd');
    if (!origin || !destination) {
      return {
        kind: 'invalid',
        reason:
          'El enlace de ruta compartida está dañado o contiene coordenadas fuera del campus.',
      };
    }
    return { kind: 'route', origin, destination, mode: modeRaw };
  }

  return {
    kind: 'invalid',
    reason: 'El tipo de enlace compartido no es compatible con UniMovil.',
  };
}
