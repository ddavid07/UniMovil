import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  MAX_RECENT_HISTORY_ENTRIES,
  MAX_SAVED_ROUTES_PER_USER,
  buildPublicPlaceShareUrl,
  buildPublicRouteShareUrl,
  createRecentHistorySchema,
  parsePublicShareParams,
  savedRouteCreateSchema,
  userPreferencesPatchSchema,
} from '@unimovil/contracts';
import { PersonalizationController } from '../src/account/personalization.controller';
import { PersonalizationService } from '../src/account/personalization.service';
import type { AuthenticatedUser } from '../src/auth/auth.service';
import type { DatabaseService } from '../src/database/database.service';

const USER_A: AuthenticatedUser = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: 'alice@example.test',
  source: 'bearer',
  role: 'user',
};

const USER_B: AuthenticatedUser = {
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  email: 'bob@example.test',
  source: 'bearer',
  role: 'user',
};

const VALID_CAMPUS_COORDS = { latitude: 40.4495, longitude: -3.727 };

interface StoredRoute {
  id: string;
  user_id: string;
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
  created_at: Date;
  updated_at: Date;
}

interface StoredHistory {
  id: string;
  user_id: string;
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
  created_at: Date;
}

function createFakeDatabase() {
  let uuidCounter = 0;
  let timestampMs = Date.parse('2026-12-04T12:00:00.000Z');
  const nextUuid = () => {
    uuidCounter += 1;
    return `11111111-1111-4111-8111-${String(uuidCounter).padStart(12, '0')}`;
  };
  const nextDate = () => {
    timestampMs += 1000;
    return new Date(timestampMs);
  };

  const prefs = new Map<
    string,
    {
      user_id: string;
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
      updated_at: Date;
    }
  >();
  const routes: StoredRoute[] = [];
  const history: StoredHistory[] = [];

  const database = {
    async withRole<T>(
      role: 'anon' | 'authenticated',
      userId: string | null,
      operation: (client: {
        query: (
          sql: string,
          params?: unknown[],
        ) => Promise<{ rows: unknown[]; rowCount: number }>;
      }) => Promise<T>,
    ): Promise<T> {
      assert.equal(role, 'authenticated');
      assert.ok(userId, 'Authenticated role requires explicit userId');

      const client = {
        async query(sql: string, params: unknown[] = []) {
          const normalized = sql.replace(/\s+/g, ' ').trim();

          if (normalized.includes('AS saved_routes')) {
            const owner = String(params[0]);
            return {
              rows: [
                {
                  favorites: 2,
                  saved_routes: routes.filter((item) => item.user_id === owner).length,
                  recent_history: history.filter((item) => item.user_id === owner)
                    .length,
                  notifications: 0,
                  own_incidents: 1,
                },
              ],
              rowCount: 1,
            };
          }

          if (normalized.includes('FROM unimovil.profiles')) {
            return { rows: [{ relationship: 'student' }], rowCount: 1 };
          }

          if (normalized.startsWith('INSERT INTO unimovil.user_preferences')) {
            const owner = String(params[0]);
            if (!prefs.has(owner)) {
              prefs.set(owner, {
                user_id: owner,
                preferred_modes: ['walking', 'transit'],
                mobility_priority: 'fastest',
                notify_favorites: true,
                notify_own_incidents: true,
                notify_general_alerts: false,
                quiet_hours_enabled: false,
                quiet_hours_start: '22:00',
                quiet_hours_end: '08:00',
                language: 'es',
                distance_unit: 'metric',
                time_format: '24h',
                save_recent_history: true,
                revision: 1,
                updated_at: nextDate(),
              });
            }
            return { rows: [], rowCount: 1 };
          }

          if (
            normalized.includes('FROM unimovil.user_preferences WHERE user_id = $1')
          ) {
            const row = prefs.get(String(params[0]));
            return { rows: row ? [structuredClone(row)] : [], rowCount: row ? 1 : 0 };
          }

          if (normalized.startsWith('UPDATE unimovil.user_preferences')) {
            const owner = String(params[0]);
            const row = prefs.get(owner);
            if (!row) return { rows: [], rowCount: 0 };
            row.preferred_modes = [...(params[1] as string[])];
            row.mobility_priority = String(params[2]);
            row.notify_favorites = Boolean(params[3]);
            row.notify_own_incidents = Boolean(params[4]);
            row.notify_general_alerts = Boolean(params[5]);
            row.quiet_hours_enabled = Boolean(params[6]);
            row.quiet_hours_start = (params[7] as string | null) ?? null;
            row.quiet_hours_end = (params[8] as string | null) ?? null;
            row.language = String(params[9]);
            row.distance_unit = String(params[10]);
            row.time_format = String(params[11]);
            row.save_recent_history = Boolean(params[12]);
            row.revision += 1;
            row.updated_at = nextDate();
            return { rows: [structuredClone(row)], rowCount: 1 };
          }

          if (
            normalized.startsWith(
              'SELECT count(*)::int AS total FROM unimovil.saved_routes',
            )
          ) {
            const owner = String(params[0]);
            const total = routes.filter((item) => item.user_id === owner).length;
            return { rows: [{ total }], rowCount: 1 };
          }

          if (normalized.startsWith('INSERT INTO unimovil.saved_routes')) {
            const now = nextDate();
            const created: StoredRoute = {
              id: nextUuid(),
              user_id: String(params[0]),
              label: String(params[1]),
              origin_kind: String(params[2]),
              origin_ref: (params[3] as string | null) ?? null,
              origin_label: String(params[4]),
              origin_latitude: (params[5] as number | null) ?? null,
              origin_longitude: (params[6] as number | null) ?? null,
              destination_kind: String(params[7]),
              destination_ref: (params[8] as string | null) ?? null,
              destination_label: String(params[9]),
              destination_latitude: (params[10] as number | null) ?? null,
              destination_longitude: (params[11] as number | null) ?? null,
              preferred_mode: String(params[12]),
              revision: 1,
              created_at: now,
              updated_at: now,
            };
            routes.push(created);
            return { rows: [structuredClone(created)], rowCount: 1 };
          }

          if (
            normalized.includes(
              'FROM unimovil.saved_routes WHERE id = $1 AND user_id = $2',
            )
          ) {
            const found = routes.find(
              (item) => item.id === params[0] && item.user_id === params[1],
            );
            return {
              rows: found ? [structuredClone(found)] : [],
              rowCount: found ? 1 : 0,
            };
          }

          if (normalized.includes('FROM unimovil.saved_routes WHERE user_id = $1')) {
            const owner = String(params[0]);
            const list = routes
              .filter((item) => item.user_id === owner)
              .sort((a, b) => b.updated_at.getTime() - a.updated_at.getTime());
            return {
              rows: list.map((item) => structuredClone(item)),
              rowCount: list.length,
            };
          }

          if (normalized.startsWith('UPDATE unimovil.saved_routes')) {
            const found = routes.find(
              (item) => item.id === params[0] && item.user_id === params[1],
            );
            if (!found) return { rows: [], rowCount: 0 };
            found.label = String(params[2]);
            found.origin_kind = String(params[3]);
            found.origin_ref = (params[4] as string | null) ?? null;
            found.origin_label = String(params[5]);
            found.origin_latitude = (params[6] as number | null) ?? null;
            found.origin_longitude = (params[7] as number | null) ?? null;
            found.destination_kind = String(params[8]);
            found.destination_ref = (params[9] as string | null) ?? null;
            found.destination_label = String(params[10]);
            found.destination_latitude = (params[11] as number | null) ?? null;
            found.destination_longitude = (params[12] as number | null) ?? null;
            found.preferred_mode = String(params[13]);
            found.revision += 1;
            found.updated_at = nextDate();
            return { rows: [structuredClone(found)], rowCount: 1 };
          }

          if (normalized.startsWith('DELETE FROM unimovil.saved_routes')) {
            const index = routes.findIndex(
              (item) => item.id === params[0] && item.user_id === params[1],
            );
            if (index === -1) return { rows: [], rowCount: 0 };
            const [removed] = routes.splice(index, 1);
            return { rows: [{ id: removed!.id }], rowCount: 1 };
          }

          if (normalized.startsWith('INSERT INTO unimovil.recent_history')) {
            const created: StoredHistory = {
              id: nextUuid(),
              user_id: String(params[0]),
              entry_type: String(params[1]),
              query_text: (params[2] as string | null) ?? null,
              origin_kind: (params[3] as string | null) ?? null,
              origin_ref: (params[4] as string | null) ?? null,
              origin_label: (params[5] as string | null) ?? null,
              origin_latitude: (params[6] as number | null) ?? null,
              origin_longitude: (params[7] as number | null) ?? null,
              destination_kind: (params[8] as string | null) ?? null,
              destination_ref: (params[9] as string | null) ?? null,
              destination_label: (params[10] as string | null) ?? null,
              destination_latitude: (params[11] as number | null) ?? null,
              destination_longitude: (params[12] as number | null) ?? null,
              preferred_mode: (params[13] as string | null) ?? null,
              created_at: nextDate(),
            };
            history.push(created);
            return { rows: [structuredClone(created)], rowCount: 1 };
          }

          if (normalized.includes('AND id NOT IN (')) {
            const owner = String(params[0]);
            const limit = Number(params[1]);
            const keptIds = new Set(
              history
                .filter((item) => item.user_id === owner)
                .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
                .slice(0, limit)
                .map((item) => item.id),
            );
            for (let index = history.length - 1; index >= 0; index -= 1) {
              if (
                history[index]!.user_id === owner &&
                !keptIds.has(history[index]!.id)
              ) {
                history.splice(index, 1);
              }
            }
            return { rows: [], rowCount: 0 };
          }

          if (
            normalized.startsWith('SELECT ') &&
            normalized.includes('FROM unimovil.recent_history WHERE user_id = $1')
          ) {
            const owner = String(params[0]);
            const limit = Number(params[1]);
            const list = history
              .filter((item) => item.user_id === owner)
              .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
              .slice(0, limit);
            return {
              rows: list.map((item) => structuredClone(item)),
              rowCount: list.length,
            };
          }

          if (
            normalized.startsWith(
              'DELETE FROM unimovil.recent_history WHERE id = $1 AND user_id = $2',
            )
          ) {
            const index = history.findIndex(
              (item) => item.id === params[0] && item.user_id === params[1],
            );
            if (index === -1) return { rows: [], rowCount: 0 };
            const [removed] = history.splice(index, 1);
            return { rows: [{ id: removed!.id }], rowCount: 1 };
          }

          if (normalized === 'DELETE FROM unimovil.recent_history WHERE user_id = $1') {
            const owner = String(params[0]);
            let deletedCount = 0;
            for (let index = history.length - 1; index >= 0; index -= 1) {
              if (history[index]!.user_id === owner) {
                history.splice(index, 1);
                deletedCount += 1;
              }
            }
            return { rows: [], rowCount: deletedCount };
          }

          throw new Error(`Unexpected SQL in fake database: ${normalized}`);
        },
      };

      return operation(client);
    },
  } as unknown as DatabaseService;

  return { database };
}

describe('Sprint 12 contracts and allowlisted public share links', () => {
  it('validates preference boundaries (modes, quiet hours, units, language)', () => {
    assert.equal(
      userPreferencesPatchSchema.safeParse({ preferredModes: [] }).success,
      false,
    );
    assert.equal(
      userPreferencesPatchSchema.safeParse({
        quietHoursEnabled: true,
        quietHoursStart: '22:00',
        quietHoursEnd: '22:00',
      }).success,
      false,
    );
    assert.equal(
      userPreferencesPatchSchema.safeParse({
        quietHoursEnabled: true,
        quietHoursStart: '24:00',
        quietHoursEnd: '08:00',
      }).success,
      false,
    );
    const valid = userPreferencesPatchSchema.safeParse({
      preferredModes: ['transit', 'transit'],
      mobilityPriority: 'fewest_transfers',
      quietHoursEnabled: true,
      quietHoursStart: '23:59',
      quietHoursEnd: '00:00',
      language: 'en',
      distanceUnit: 'imperial',
      timeFormat: '12h',
    });
    assert.equal(valid.success, true);
    assert.deepEqual(valid.data.preferredModes, ['transit']);
  });

  it('rejects out-of-campus coordinates and invalid recent-history lengths', () => {
    assert.equal(
      createRecentHistorySchema.safeParse({ entryType: 'search', queryText: 'a' })
        .success,
      false,
    );
    assert.equal(
      createRecentHistorySchema.safeParse({ entryType: 'search', queryText: 'ab' })
        .success,
      true,
    );
    assert.equal(
      savedRouteCreateSchema.safeParse({
        label: 'Ruta inválida',
        origin: {
          kind: 'coordinates',
          ref: null,
          label: 'Fuera de campus',
          coordinates: { latitude: 41.3851, longitude: 2.1734 },
        },
        destination: {
          kind: 'place',
          ref: 'facultad-informatica',
          label: 'Facultad de Informática',
          coordinates: VALID_CAMPUS_COORDS,
        },
      }).success,
      false,
    );
  });

  it('builds and parses share links without leaking private identity or session fields', () => {
    const placeUrl = buildPublicPlaceShareUrl(
      'https://unimovil.example///',
      'facultad-informatica',
    );
    assert.equal(new URL(placeUrl).pathname, '/');
    const parsedPlace = parsePublicShareParams(new URL(placeUrl).searchParams);
    assert.deepEqual(parsedPlace, { kind: 'place', placeId: 'facultad-informatica' });

    const routeUrl = buildPublicRouteShareUrl('unimovil://', {
      origin: {
        kind: 'place',
        ref: 'metro-ciudad-universitaria',
        label: 'Metro Ciudad Universitaria',
        coordinates: VALID_CAMPUS_COORDS,
      },
      destination: {
        kind: 'coordinates',
        ref: null,
        label: 'Aulario Sur',
        coordinates: VALID_CAMPUS_COORDS,
      },
      mode: 'transit',
    });
    assert.ok(!routeUrl.includes('token') && !routeUrl.includes('email'));
    const parsedRoute = parsePublicShareParams(new URL(routeUrl).searchParams);
    assert.equal(parsedRoute.kind, 'route');
    if (parsedRoute.kind === 'route') {
      assert.equal(parsedRoute.mode, 'transit');
      assert.equal(parsedRoute.origin.ref, 'metro-ciudad-universitaria');
      assert.equal(parsedRoute.destination.kind, 'coordinates');
    }

    assert.equal(
      parsePublicShareParams({ v: '999', share: 'place', placeId: 'x' }).kind,
      'invalid',
    );
    assert.equal(
      parsePublicShareParams({
        v: '1',
        share: 'route',
        mode: 'walking',
        ok: 'coordinates',
        ol: 'Fuera',
        olat: '40.0',
        olon: '-4.0',
        dk: 'place',
        dr: 'facultad',
        dl: 'Facultad',
      }).kind,
      'invalid',
    );
  });
});

describe('PersonalizationService isolation, synchronization and retention', () => {
  it('syncs preferences with optimistic revision conflict check and isolated section resets', async () => {
    const { database } = createFakeDatabase();
    const service = new PersonalizationService(database);

    const initial = await service.getPreferences(USER_A.id);
    assert.equal(initial.revision, 1);
    assert.equal(initial.language, 'es');

    const updated = await service.updatePreferences(USER_A.id, {
      notifyGeneralAlerts: true,
      language: 'en',
      expectedRevision: 1,
    });
    assert.equal(updated.revision, 2);
    assert.equal(updated.notifyGeneralAlerts, true);
    assert.equal(updated.language, 'en');
    assert.equal(updated.mobilityPriority, 'fastest');

    await assert.rejects(
      service.updatePreferences(USER_A.id, {
        mobilityPriority: 'fewest_transfers',
        expectedRevision: 1,
      }),
      ConflictException,
    );

    const resetNotificationsOnly = await service.resetPreferences(USER_A.id, {
      section: 'notifications',
      expectedRevision: 2,
    });
    assert.equal(resetNotificationsOnly.notifyGeneralAlerts, false);
    assert.equal(
      resetNotificationsOnly.language,
      'en',
      'resetting notifications must not reset presentation language',
    );
  });

  it('enforces cross-account isolation and cap on saved routes', async () => {
    const { database } = createFakeDatabase();
    const service = new PersonalizationService(database);

    const created = await service.createSavedRoute(USER_A.id, {
      label: 'Metro a Informática',
      origin: { kind: 'stop', ref: 'emt-101', label: 'Parada Metro CU' },
      destination: { kind: 'place', ref: 'fdi', label: 'Facultad de Informática' },
      preferredMode: 'walking',
    });
    assert.equal(created.revision, 1);

    const userBList = await service.listSavedRoutes(USER_B.id);
    assert.equal(userBList.length, 0);

    await assert.rejects(
      service.updateSavedRoute(USER_B.id, created.id, { label: 'Robada' }),
      NotFoundException,
    );
    await assert.rejects(
      service.deleteSavedRoute(USER_B.id, created.id),
      NotFoundException,
    );

    const updated = await service.updateSavedRoute(USER_A.id, created.id, {
      label: 'Metro a Fdi',
      expectedRevision: 1,
    });
    assert.equal(updated.label, 'Metro a Fdi');
    assert.equal(updated.revision, 2);

    await assert.rejects(
      service.updateSavedRoute(USER_A.id, created.id, {
        label: 'Stale',
        expectedRevision: 1,
      }),
      ConflictException,
    );

    await assert.rejects(
      service.deleteSavedRoute(USER_A.id, 'not-a-uuid'),
      BadRequestException,
    );

    for (let index = 1; index < MAX_SAVED_ROUTES_PER_USER; index += 1) {
      await service.createSavedRoute(USER_A.id, {
        label: `Ruta ${index}`,
        origin: { kind: 'place', ref: 'a', label: 'Origen A' },
        destination: { kind: 'place', ref: 'b', label: 'Destino B' },
        preferredMode: 'walking',
      });
    }
    await assert.rejects(
      service.createSavedRoute(USER_A.id, {
        label: 'Ruta extra 51',
        origin: { kind: 'place', ref: 'a', label: 'Origen A' },
        destination: { kind: 'place', ref: 'b', label: 'Destino B' },
        preferredMode: 'walking',
      }),
      BadRequestException,
    );
  });

  it('respects privacy toggle, bounds history length and isolates deletion (HU-061, HU-092, HU-093)', async () => {
    const { database } = createFakeDatabase();
    const service = new PersonalizationService(database);

    for (let index = 0; index < MAX_RECENT_HISTORY_ENTRIES + 5; index += 1) {
      const result = await service.recordRecentHistory(USER_A.id, {
        entryType: 'search',
        queryText: `Facultad ${index}`,
      });
      assert.equal(result.persisted, true);
    }

    const entries = await service.listRecentHistory(USER_A.id);
    assert.equal(entries.length, MAX_RECENT_HISTORY_ENTRIES);
    assert.equal(entries[0]?.queryText, `Facultad ${MAX_RECENT_HISTORY_ENTRIES + 4}`);

    await assert.rejects(
      service.deleteRecentHistoryEntry(USER_B.id, entries[0]!.id),
      NotFoundException,
    );
    await service.deleteRecentHistoryEntry(USER_A.id, entries[0]!.id);
    assert.equal(
      (await service.listRecentHistory(USER_A.id)).length,
      MAX_RECENT_HISTORY_ENTRIES - 1,
    );

    await service.updatePreferences(USER_A.id, { saveRecentHistory: false });
    const blocked = await service.recordRecentHistory(USER_A.id, {
      entryType: 'search',
      queryText: 'Búsqueda privada',
    });
    assert.equal(blocked.persisted, false);
    assert.equal(blocked.entry, null);

    const overview = await service.getPersonalDataOverview(USER_A);
    assert.equal(overview.account.id, USER_A.id);
    assert.equal(overview.counts.recentHistory, MAX_RECENT_HISTORY_ENTRIES - 1);
    assert.equal(overview.counts.notifications, 0);
    assert.equal(overview.purposes.length, 6);

    const cleared = await service.clearRecentHistory(USER_A.id);
    assert.equal(cleared.deletedCount, MAX_RECENT_HISTORY_ENTRIES - 1);
    assert.equal((await service.listRecentHistory(USER_A.id)).length, 0);
  });

  it('rejects invalid payloads in PersonalizationController with BadRequestException', async () => {
    const { database } = createFakeDatabase();
    const controller = new PersonalizationController(
      new PersonalizationService(database),
      {} as never,
    );

    await assert.rejects(
      controller.updatePreferences(USER_A, { preferredModes: [] }),
      BadRequestException,
    );
    await assert.rejects(
      controller.createSavedRoute(USER_A, { label: '' }),
      BadRequestException,
    );
    await assert.rejects(
      controller.recordRecentHistory(USER_A, { entryType: 'search', queryText: 'x' }),
      BadRequestException,
    );
    const prefsResponse = await controller.getPreferences(USER_A);
    assert.equal(prefsResponse.preferences.language, 'es');
  });
});
