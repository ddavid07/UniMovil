import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import {
  DEFAULT_USER_PREFERENCES,
  MAX_RECENT_HISTORY_ENTRIES,
  MAX_SAVED_ROUTES_PER_USER,
  type CreateRecentHistoryInput,
  type PersonalDataOverview,
  type RecentHistoryEntry,
  type ResetPreferencesInput,
  type RouteEndpoint,
  type SavedRoute,
  type SavedRouteCreateInput,
  type SavedRoutePatchInput,
  type UserPreferences,
  type UserPreferencesPatchInput,
} from '@unimovil/contracts';
import type { AuthenticatedUser } from '../auth/auth.service';
import { DatabaseService } from '../database/database.service';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PreferencesRow {
  preferred_modes: string[];
  mobility_priority: string;
  notify_favorites: boolean;
  notify_own_incidents: boolean;
  notify_general_alerts: boolean;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  language: string;
  distance_unit: string;
  time_format: string;
  save_recent_history: boolean;
  revision: number;
  updated_at: Date | string;
}

interface SavedRouteRow {
  id: string;
  label: string;
  origin_kind: string;
  origin_ref: string | null;
  origin_label: string;
  origin_latitude: number | null;
  origin_longitude: number | null;
  destination_kind: string;
  destination_ref: string | null;
  destination_label: string;
  destination_latitude: number | null;
  destination_longitude: number | null;
  preferred_mode: string;
  revision: number;
  created_at: Date | string;
  updated_at: Date | string;
}

interface RecentHistoryRow {
  id: string;
  entry_type: string;
  query_text: string | null;
  origin_kind: string | null;
  origin_ref: string | null;
  origin_label: string | null;
  origin_latitude: number | null;
  origin_longitude: number | null;
  destination_kind: string | null;
  destination_ref: string | null;
  destination_label: string | null;
  destination_latitude: number | null;
  destination_longitude: number | null;
  preferred_mode: string | null;
  created_at: Date | string;
}

const PREFERENCES_COLUMNS = `
  preferred_modes,
  mobility_priority,
  notify_favorites,
  notify_own_incidents,
  notify_general_alerts,
  quiet_hours_enabled,
  quiet_hours_start,
  quiet_hours_end,
  language,
  distance_unit,
  time_format,
  save_recent_history,
  revision,
  updated_at
`;

const SAVED_ROUTE_COLUMNS = `
  id,
  label,
  origin_kind,
  origin_ref,
  origin_label,
  origin_latitude,
  origin_longitude,
  destination_kind,
  destination_ref,
  destination_label,
  destination_latitude,
  destination_longitude,
  preferred_mode,
  revision,
  created_at,
  updated_at
`;

const HISTORY_COLUMNS = `
  id,
  entry_type,
  query_text,
  origin_kind,
  origin_ref,
  origin_label,
  origin_latitude,
  origin_longitude,
  destination_kind,
  destination_ref,
  destination_label,
  destination_latitude,
  destination_longitude,
  preferred_mode,
  created_at
`;

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function assertValidUuid(value: string, label: string): void {
  if (!UUID_REGEX.test(value)) {
    throw new BadRequestException(`El identificador de ${label} no es válido.`);
  }
}

function mapPreferencesRow(row: PreferencesRow): UserPreferences {
  return {
    preferredModes: row.preferred_modes as UserPreferences['preferredModes'],
    mobilityPriority: row.mobility_priority as UserPreferences['mobilityPriority'],
    notifyFavorites: row.notify_favorites,
    notifyOwnIncidents: row.notify_own_incidents,
    notifyGeneralAlerts: row.notify_general_alerts,
    quietHoursEnabled: row.quiet_hours_enabled,
    quietHoursStart: row.quiet_hours_start,
    quietHoursEnd: row.quiet_hours_end,
    language: row.language as UserPreferences['language'],
    distanceUnit: row.distance_unit as UserPreferences['distanceUnit'],
    timeFormat: row.time_format as UserPreferences['timeFormat'],
    saveRecentHistory: row.save_recent_history,
    revision: row.revision,
    updatedAt: toIsoString(row.updated_at),
  };
}

function mapEndpoint(
  kind: string,
  ref: string | null,
  label: string,
  latitude: number | null,
  longitude: number | null,
): RouteEndpoint {
  return {
    kind: kind as RouteEndpoint['kind'],
    ref,
    label,
    coordinates:
      latitude !== null && longitude !== null ? { latitude, longitude } : null,
  };
}

function mapSavedRouteRow(row: SavedRouteRow): SavedRoute {
  return {
    id: row.id,
    label: row.label,
    origin: mapEndpoint(
      row.origin_kind,
      row.origin_ref,
      row.origin_label,
      row.origin_latitude,
      row.origin_longitude,
    ),
    destination: mapEndpoint(
      row.destination_kind,
      row.destination_ref,
      row.destination_label,
      row.destination_latitude,
      row.destination_longitude,
    ),
    preferredMode: row.preferred_mode as SavedRoute['preferredMode'],
    revision: row.revision,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

function mapHistoryRow(row: RecentHistoryRow): RecentHistoryEntry {
  const isRoute =
    row.entry_type === 'route' &&
    row.origin_kind &&
    row.origin_label &&
    row.destination_kind &&
    row.destination_label;

  return {
    id: row.id,
    entryType: row.entry_type as RecentHistoryEntry['entryType'],
    queryText: row.query_text,
    origin: isRoute
      ? mapEndpoint(
          row.origin_kind!,
          row.origin_ref,
          row.origin_label!,
          row.origin_latitude,
          row.origin_longitude,
        )
      : null,
    destination: isRoute
      ? mapEndpoint(
          row.destination_kind!,
          row.destination_ref,
          row.destination_label!,
          row.destination_latitude,
          row.destination_longitude,
        )
      : null,
    preferredMode: row.preferred_mode as RecentHistoryEntry['preferredMode'],
    createdAt: toIsoString(row.created_at),
  };
}

function endpointValues(endpoint: RouteEndpoint) {
  return {
    kind: endpoint.kind,
    ref: endpoint.kind === 'coordinates' ? null : (endpoint.ref ?? null),
    label: endpoint.label,
    latitude: endpoint.coordinates?.latitude ?? null,
    longitude: endpoint.coordinates?.longitude ?? null,
  };
}

@Injectable()
export class PersonalizationService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  private async ensurePreferencesLocked(
    client: PoolClient,
    userId: string,
  ): Promise<PreferencesRow> {
    await client.query(
      `INSERT INTO unimovil.user_preferences (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId],
    );
    const result = await client.query<PreferencesRow>(
      `SELECT ${PREFERENCES_COLUMNS}
       FROM unimovil.user_preferences
       WHERE user_id = $1
       FOR UPDATE`,
      [userId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('No se pudieron inicializar las preferencias.');
    }
    return row;
  }

  private assertExpectedRevision(
    expectedRevision: number | undefined,
    actualRevision: number,
    message: string,
  ): void {
    if (expectedRevision !== undefined && expectedRevision !== actualRevision) {
      throw new ConflictException(message);
    }
  }

  async getPreferences(userId: string): Promise<UserPreferences> {
    return this.database.withRole('authenticated', userId, async (client) => {
      await client.query(
        `INSERT INTO unimovil.user_preferences (user_id)
         VALUES ($1)
         ON CONFLICT (user_id) DO NOTHING`,
        [userId],
      );
      const result = await client.query<PreferencesRow>(
        `SELECT ${PREFERENCES_COLUMNS}
         FROM unimovil.user_preferences
         WHERE user_id = $1`,
        [userId],
      );
      const row = result.rows[0];
      if (!row) {
        throw new NotFoundException('No se encontraron las preferencias de la cuenta.');
      }
      return mapPreferencesRow(row);
    });
  }

  async updatePreferences(
    userId: string,
    patch: UserPreferencesPatchInput,
  ): Promise<UserPreferences> {
    return this.database.withRole('authenticated', userId, async (client) => {
      const current = await this.ensurePreferencesLocked(client, userId);
      this.assertExpectedRevision(
        patch.expectedRevision,
        current.revision,
        'Las preferencias cambiaron en otra sesión. Recarga antes de volver a guardar.',
      );

      const nextQuietEnabled = patch.quietHoursEnabled ?? current.quiet_hours_enabled;
      const nextQuietStart =
        patch.quietHoursStart !== undefined
          ? patch.quietHoursStart
          : current.quiet_hours_start;
      const nextQuietEnd =
        patch.quietHoursEnd !== undefined
          ? patch.quietHoursEnd
          : current.quiet_hours_end;

      if (
        nextQuietEnabled &&
        (!nextQuietStart || !nextQuietEnd || nextQuietStart === nextQuietEnd)
      ) {
        throw new BadRequestException(
          'El horario de silencio activo necesita horas de inicio y fin distintas.',
        );
      }

      const result = await client.query<PreferencesRow>(
        `UPDATE unimovil.user_preferences
         SET preferred_modes = $2,
             mobility_priority = $3,
             notify_favorites = $4,
             notify_own_incidents = $5,
             notify_general_alerts = $6,
             quiet_hours_enabled = $7,
             quiet_hours_start = $8,
             quiet_hours_end = $9,
             language = $10,
             distance_unit = $11,
             time_format = $12,
             save_recent_history = $13,
             revision = revision + 1,
             updated_at = now()
         WHERE user_id = $1
         RETURNING ${PREFERENCES_COLUMNS}`,
        [
          userId,
          patch.preferredModes ?? current.preferred_modes,
          patch.mobilityPriority ?? current.mobility_priority,
          patch.notifyFavorites ?? current.notify_favorites,
          patch.notifyOwnIncidents ?? current.notify_own_incidents,
          patch.notifyGeneralAlerts ?? current.notify_general_alerts,
          nextQuietEnabled,
          nextQuietStart,
          nextQuietEnd,
          patch.language ?? current.language,
          patch.distanceUnit ?? current.distance_unit,
          patch.timeFormat ?? current.time_format,
          patch.saveRecentHistory ?? current.save_recent_history,
        ],
      );
      return mapPreferencesRow(result.rows[0]!);
    });
  }

  async resetPreferences(
    userId: string,
    input: ResetPreferencesInput,
  ): Promise<UserPreferences> {
    return this.database.withRole('authenticated', userId, async (client) => {
      const current = await this.ensurePreferencesLocked(client, userId);
      this.assertExpectedRevision(
        input.expectedRevision,
        current.revision,
        'Las preferencias cambiaron en otra sesión. Recarga antes de restablecerlas.',
      );

      const resetMobility = input.section === 'all' || input.section === 'mobility';
      const resetNotifications =
        input.section === 'all' || input.section === 'notifications';
      const resetPresentation =
        input.section === 'all' || input.section === 'presentation';
      const resetPrivacy = input.section === 'all' || input.section === 'privacy';

      const result = await client.query<PreferencesRow>(
        `UPDATE unimovil.user_preferences
         SET preferred_modes = $2,
             mobility_priority = $3,
             notify_favorites = $4,
             notify_own_incidents = $5,
             notify_general_alerts = $6,
             quiet_hours_enabled = $7,
             quiet_hours_start = $8,
             quiet_hours_end = $9,
             language = $10,
             distance_unit = $11,
             time_format = $12,
             save_recent_history = $13,
             revision = revision + 1,
             updated_at = now()
         WHERE user_id = $1
         RETURNING ${PREFERENCES_COLUMNS}`,
        [
          userId,
          resetMobility
            ? [...DEFAULT_USER_PREFERENCES.preferredModes]
            : current.preferred_modes,
          resetMobility
            ? DEFAULT_USER_PREFERENCES.mobilityPriority
            : current.mobility_priority,
          resetNotifications
            ? DEFAULT_USER_PREFERENCES.notifyFavorites
            : current.notify_favorites,
          resetNotifications
            ? DEFAULT_USER_PREFERENCES.notifyOwnIncidents
            : current.notify_own_incidents,
          resetNotifications
            ? DEFAULT_USER_PREFERENCES.notifyGeneralAlerts
            : current.notify_general_alerts,
          resetNotifications
            ? DEFAULT_USER_PREFERENCES.quietHoursEnabled
            : current.quiet_hours_enabled,
          resetNotifications
            ? DEFAULT_USER_PREFERENCES.quietHoursStart
            : current.quiet_hours_start,
          resetNotifications
            ? DEFAULT_USER_PREFERENCES.quietHoursEnd
            : current.quiet_hours_end,
          resetPresentation ? DEFAULT_USER_PREFERENCES.language : current.language,
          resetPresentation
            ? DEFAULT_USER_PREFERENCES.distanceUnit
            : current.distance_unit,
          resetPresentation ? DEFAULT_USER_PREFERENCES.timeFormat : current.time_format,
          resetPrivacy
            ? DEFAULT_USER_PREFERENCES.saveRecentHistory
            : current.save_recent_history,
        ],
      );
      return mapPreferencesRow(result.rows[0]!);
    });
  }

  async listSavedRoutes(userId: string): Promise<SavedRoute[]> {
    return this.database.withRole('authenticated', userId, async (client) => {
      const result = await client.query<SavedRouteRow>(
        `SELECT ${SAVED_ROUTE_COLUMNS}
         FROM unimovil.saved_routes
         WHERE user_id = $1
         ORDER BY updated_at DESC, id DESC`,
        [userId],
      );
      return result.rows.map(mapSavedRouteRow);
    });
  }

  async createSavedRoute(
    userId: string,
    input: SavedRouteCreateInput,
  ): Promise<SavedRoute> {
    return this.database.withRole('authenticated', userId, async (client) => {
      const countResult = await client.query<{ total: number }>(
        `SELECT count(*)::int AS total
         FROM unimovil.saved_routes
         WHERE user_id = $1`,
        [userId],
      );
      if ((countResult.rows[0]?.total ?? 0) >= MAX_SAVED_ROUTES_PER_USER) {
        throw new BadRequestException(
          `Has alcanzado el límite de ${MAX_SAVED_ROUTES_PER_USER} rutas guardadas.`,
        );
      }

      const origin = endpointValues(input.origin);
      const destination = endpointValues(input.destination);
      const result = await client.query<SavedRouteRow>(
        `INSERT INTO unimovil.saved_routes (
           user_id, label,
           origin_kind, origin_ref, origin_label, origin_latitude, origin_longitude,
           destination_kind, destination_ref, destination_label, destination_latitude, destination_longitude,
           preferred_mode
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING ${SAVED_ROUTE_COLUMNS}`,
        [
          userId,
          input.label,
          origin.kind,
          origin.ref,
          origin.label,
          origin.latitude,
          origin.longitude,
          destination.kind,
          destination.ref,
          destination.label,
          destination.latitude,
          destination.longitude,
          input.preferredMode,
        ],
      );
      return mapSavedRouteRow(result.rows[0]!);
    });
  }

  async updateSavedRoute(
    userId: string,
    routeId: string,
    patch: SavedRoutePatchInput,
  ): Promise<SavedRoute> {
    assertValidUuid(routeId, 'ruta guardada');
    return this.database.withRole('authenticated', userId, async (client) => {
      const existingResult = await client.query<SavedRouteRow>(
        `SELECT ${SAVED_ROUTE_COLUMNS}
         FROM unimovil.saved_routes
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [routeId, userId],
      );
      const existing = existingResult.rows[0];
      if (!existing) {
        throw new NotFoundException('No se encontró la ruta guardada.');
      }
      this.assertExpectedRevision(
        patch.expectedRevision,
        existing.revision,
        'La ruta guardada cambió en otra sesión. Recarga antes de editarla.',
      );

      const nextOrigin = endpointValues(
        patch.origin ??
          mapEndpoint(
            existing.origin_kind,
            existing.origin_ref,
            existing.origin_label,
            existing.origin_latitude,
            existing.origin_longitude,
          ),
      );
      const nextDestination = endpointValues(
        patch.destination ??
          mapEndpoint(
            existing.destination_kind,
            existing.destination_ref,
            existing.destination_label,
            existing.destination_latitude,
            existing.destination_longitude,
          ),
      );

      const result = await client.query<SavedRouteRow>(
        `UPDATE unimovil.saved_routes
         SET label = $3,
             origin_kind = $4,
             origin_ref = $5,
             origin_label = $6,
             origin_latitude = $7,
             origin_longitude = $8,
             destination_kind = $9,
             destination_ref = $10,
             destination_label = $11,
             destination_latitude = $12,
             destination_longitude = $13,
             preferred_mode = $14,
             revision = revision + 1,
             updated_at = now()
         WHERE id = $1 AND user_id = $2
         RETURNING ${SAVED_ROUTE_COLUMNS}`,
        [
          routeId,
          userId,
          patch.label ?? existing.label,
          nextOrigin.kind,
          nextOrigin.ref,
          nextOrigin.label,
          nextOrigin.latitude,
          nextOrigin.longitude,
          nextDestination.kind,
          nextDestination.ref,
          nextDestination.label,
          nextDestination.latitude,
          nextDestination.longitude,
          patch.preferredMode ?? existing.preferred_mode,
        ],
      );
      return mapSavedRouteRow(result.rows[0]!);
    });
  }

  async deleteSavedRoute(userId: string, routeId: string): Promise<void> {
    assertValidUuid(routeId, 'ruta guardada');
    await this.database.withRole('authenticated', userId, async (client) => {
      const result = await client.query(
        `DELETE FROM unimovil.saved_routes
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [routeId, userId],
      );
      if (result.rowCount === 0) {
        throw new NotFoundException('No se encontró la ruta guardada.');
      }
    });
  }

  async listRecentHistory(userId: string): Promise<RecentHistoryEntry[]> {
    return this.database.withRole('authenticated', userId, async (client) => {
      const result = await client.query<RecentHistoryRow>(
        `SELECT ${HISTORY_COLUMNS}
         FROM unimovil.recent_history
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT $2`,
        [userId, MAX_RECENT_HISTORY_ENTRIES],
      );
      return result.rows.map(mapHistoryRow);
    });
  }

  async recordRecentHistory(
    userId: string,
    input: CreateRecentHistoryInput,
  ): Promise<{ persisted: boolean; entry: RecentHistoryEntry | null }> {
    return this.database.withRole('authenticated', userId, async (client) => {
      const preferences = await this.ensurePreferencesLocked(client, userId);
      if (!preferences.save_recent_history) {
        return { persisted: false, entry: null };
      }

      const origin = input.entryType === 'route' ? endpointValues(input.origin) : null;
      const destination =
        input.entryType === 'route' ? endpointValues(input.destination) : null;

      const inserted = await client.query<RecentHistoryRow>(
        `INSERT INTO unimovil.recent_history (
           user_id,
           entry_type,
           query_text,
           origin_kind, origin_ref, origin_label, origin_latitude, origin_longitude,
           destination_kind, destination_ref, destination_label, destination_latitude, destination_longitude,
           preferred_mode
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING ${HISTORY_COLUMNS}`,
        [
          userId,
          input.entryType,
          input.entryType === 'search' ? input.queryText : null,
          origin?.kind ?? null,
          origin?.ref ?? null,
          origin?.label ?? null,
          origin?.latitude ?? null,
          origin?.longitude ?? null,
          destination?.kind ?? null,
          destination?.ref ?? null,
          destination?.label ?? null,
          destination?.latitude ?? null,
          destination?.longitude ?? null,
          input.entryType === 'route' ? input.preferredMode : null,
        ],
      );

      await client.query(
        `DELETE FROM unimovil.recent_history
         WHERE user_id = $1
           AND id NOT IN (
             SELECT id
             FROM unimovil.recent_history
             WHERE user_id = $1
             ORDER BY created_at DESC, id DESC
             LIMIT $2
           )`,
        [userId, MAX_RECENT_HISTORY_ENTRIES],
      );

      return { persisted: true, entry: mapHistoryRow(inserted.rows[0]!) };
    });
  }

  async deleteRecentHistoryEntry(userId: string, entryId: string): Promise<void> {
    assertValidUuid(entryId, 'historial reciente');
    await this.database.withRole('authenticated', userId, async (client) => {
      const result = await client.query(
        `DELETE FROM unimovil.recent_history
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [entryId, userId],
      );
      if (result.rowCount === 0) {
        throw new NotFoundException('No se encontró el elemento del historial.');
      }
    });
  }

  async clearRecentHistory(userId: string): Promise<{ deletedCount: number }> {
    return this.database.withRole('authenticated', userId, async (client) => {
      const result = await client.query(
        `DELETE FROM unimovil.recent_history WHERE user_id = $1`,
        [userId],
      );
      return { deletedCount: result.rowCount ?? 0 };
    });
  }

  async getPersonalDataOverview(
    user: AuthenticatedUser,
  ): Promise<PersonalDataOverview> {
    return this.database.withRole('authenticated', user.id, async (client) => {
      await client.query(
        `INSERT INTO unimovil.user_preferences (user_id)
         VALUES ($1)
         ON CONFLICT (user_id) DO NOTHING`,
        [user.id],
      );
      const [profileResult, prefsResult, countsResult] = await Promise.all([
        client.query<{ relationship: string | null }>(
          `SELECT relationship FROM unimovil.profiles WHERE user_id = $1`,
          [user.id],
        ),
        client.query<PreferencesRow>(
          `SELECT ${PREFERENCES_COLUMNS}
           FROM unimovil.user_preferences
           WHERE user_id = $1`,
          [user.id],
        ),
        client.query<{
          favorites: number;
          saved_routes: number;
          recent_history: number;
          notifications: number;
          own_incidents: number;
        }>(
          `SELECT
             (SELECT count(*)::int FROM unimovil.favorites WHERE user_id = $1) AS favorites,
             (SELECT count(*)::int FROM unimovil.saved_routes WHERE user_id = $1) AS saved_routes,
             (SELECT count(*)::int FROM unimovil.recent_history WHERE user_id = $1) AS recent_history,
             (SELECT count(*)::int FROM unimovil.personal_notifications WHERE user_id = $1) AS notifications,
             (SELECT count(*)::int FROM unimovil.incidents WHERE owner_id = $1) AS own_incidents`,
          [user.id],
        ),
      ]);

      const counts = countsResult.rows[0] ?? {
        favorites: 0,
        saved_routes: 0,
        recent_history: 0,
        notifications: 0,
        own_incidents: 0,
      };
      const prefsRow = prefsResult.rows[0];
      if (!prefsRow) {
        throw new NotFoundException('No se encontraron los datos personales.');
      }

      return {
        account: {
          id: user.id,
          email: user.email,
          role: user.role,
          relationship: profileResult.rows[0]?.relationship ?? null,
        },
        preferences: mapPreferencesRow(prefsRow),
        counts: {
          favorites: counts.favorites,
          savedRoutes: counts.saved_routes,
          recentHistory: counts.recent_history,
          notifications: counts.notifications,
          ownIncidents: counts.own_incidents,
        },
        purposes: [
          {
            category: 'account',
            purpose:
              'Autenticación y relación opcional con la UCM para acceder a funciones personales.',
            retention:
              'Se conserva mientras mantengas la cuenta activa y se elimina al borrar la cuenta.',
          },
          {
            category: 'preferences',
            purpose:
              'Recordar idioma, unidades, preferencias de movilidad, categorías de avisos y horario de silencio.',
            retention:
              'Se sincroniza entre tus sesiones y puedes restablecerla en cualquier momento.',
          },
          {
            category: 'saved_routes',
            purpose:
              'Repetir trayectos habituales entre puntos públicos elegidos sin guardar ubicación continua.',
            retention:
              'Hasta 50 rutas editables y eliminables individualmente o al borrar la cuenta.',
          },
          {
            category: 'recent_history',
            purpose:
              'Facilitar el acceso rápido a tus últimas búsquedas y trayectos cuando activas su conservación.',
            retention: `Máximo ${MAX_RECENT_HISTORY_ENTRIES} entradas; puedes desactivar el guardado o borrar el historial completo.`,
          },
          {
            category: 'favorites',
            purpose: 'Acceso directo privado a lugares, paradas y líneas frecuentes.',
            retention:
              'Privado por cuenta; editable individualmente y eliminado con la cuenta.',
          },
          {
            category: 'notifications',
            purpose:
              'Conservar avisos de campus e incidencias propias para consultarlos dentro de la aplicación.',
            retention:
              'Privados por cuenta; puedes eliminarlos individualmente o vaciar el buzón. Se borran al eliminar la cuenta.',
          },
        ],
      };
    });
  }
}
