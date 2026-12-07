import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  isWithinQuietHours,
  MAX_NOTIFICATION_DEVICES_PER_USER,
  resolveNotificationDeepLink,
} from '@unimovil/contracts';
import type { AuthenticatedUser } from '../src/auth/auth.service';
import type { DatabaseService } from '../src/database/database.service';
import {
  hashDeviceSubscriptionToken,
  NotificationEventsService,
} from '../src/notifications/notification-events.service';
import { NotificationsController } from '../src/notifications/notifications.controller';

const USER_A: AuthenticatedUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'user-a@ucm.es',
  source: 'bearer',
  role: 'user',
  accountStatus: 'active',
};

const USER_B: AuthenticatedUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'user-b@ucm.es',
  source: 'bearer',
  role: 'user',
  accountStatus: 'active',
};

interface StoredDevice {
  id: string;
  user_id: string;
  installation_id: string;
  platform: 'android' | 'ios' | 'web';
  permission_status: 'granted' | 'denied' | 'blocked' | 'undetermined' | 'unsupported';
  token_sha256: string | null;
  token_hint: string | null;
  label: string | null;
  expires_at: string;
  revoked_at: string | null;
  last_seen_at: string;
  updated_at: string;
}

interface StoredEvent {
  id: string;
  user_id: string;
  event_key: string;
  category: 'favorites' | 'own_incidents' | 'general_alerts';
  reason_label: string;
  title: string;
  body: string;
  target_type: 'notice' | 'incident' | 'place' | 'transit-stop' | 'transit-line';
  target_id: string;
  delivery_status:
    'in_app_only_provider_pending' | 'in_app_only_no_device' | 'suppressed_quiet_hours';
  read_at: string | null;
  created_at: string;
}

interface StoredPrefs {
  notifyFavorites: boolean;
  notifyOwnIncidents: boolean;
  notifyGeneralAlerts: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
}

function createFakeNotificationDatabase() {
  const devices: StoredDevice[] = [];
  const events: StoredEvent[] = [];
  const favorites: Array<{
    userId: string;
    resourceType: string;
    resourceId: string;
  }> = [];
  const prefs = new Map<string, StoredPrefs>();

  function getPrefs(userId: string): StoredPrefs {
    return (
      prefs.get(userId) ?? {
        notifyFavorites: true,
        notifyOwnIncidents: true,
        notifyGeneralAlerts: false,
        quietHoursEnabled: false,
        quietHoursStart: '22:00',
        quietHoursEnd: '08:00',
      }
    );
  }

  function hasActiveDevice(userId: string, nowIso: string): boolean {
    const nowMs = Date.parse(nowIso);
    return devices.some(
      (dev) =>
        dev.user_id === userId &&
        dev.permission_status === 'granted' &&
        dev.revoked_at === null &&
        Date.parse(dev.expires_at) > nowMs,
    );
  }

  async function executeQuery(
    activeUserId: string | null,
    sql: string,
    params: readonly unknown[] = [],
  ) {
    if (
      sql.includes('FROM unimovil.notification_devices') &&
      sql.includes('FOR UPDATE')
    ) {
      const [userId, installationId] = params as [string, string];
      const found = devices.find(
        (d) =>
          d.user_id === userId &&
          d.user_id === activeUserId &&
          d.installation_id === installationId,
      );
      return { rows: found ? [{ ...found }] : [], rowCount: found ? 1 : 0 };
    }

    if (
      sql.includes('count(*)::int AS total') &&
      sql.includes('FROM unimovil.notification_devices')
    ) {
      const [userId] = params as [string];
      const total = devices.filter(
        (d) => d.user_id === userId && d.user_id === activeUserId,
      ).length;
      return { rows: [{ total }], rowCount: 1 };
    }

    if (sql.includes('INSERT INTO unimovil.notification_devices')) {
      const [
        userId,
        installationId,
        platform,
        permissionStatus,
        tokenSha256,
        tokenHint,
        label,
        expiresAt,
        revokedAt,
        nowIso,
      ] = params as [
        string,
        string,
        StoredDevice['platform'],
        StoredDevice['permission_status'],
        string | null,
        string | null,
        string | null,
        string,
        string | null,
        string,
      ];
      assert.equal(userId, activeUserId, 'RLS enforces owner match on device upsert');
      const existing = devices.find(
        (d) => d.user_id === userId && d.installation_id === installationId,
      );
      if (existing) {
        existing.platform = platform;
        existing.permission_status = permissionStatus;
        existing.token_sha256 = tokenSha256;
        existing.token_hint = tokenHint;
        existing.label = label;
        existing.expires_at = expiresAt;
        existing.revoked_at = revokedAt;
        existing.last_seen_at = nowIso;
        existing.updated_at = nowIso;
        return { rows: [{ ...existing }], rowCount: 1 };
      }
      const created: StoredDevice = {
        id: randomUUID(),
        user_id: userId,
        installation_id: installationId,
        platform,
        permission_status: permissionStatus,
        token_sha256: tokenSha256,
        token_hint: tokenHint,
        label,
        expires_at: expiresAt,
        revoked_at: revokedAt,
        last_seen_at: nowIso,
        updated_at: nowIso,
      };
      devices.push(created);
      return { rows: [{ ...created }], rowCount: 1 };
    }

    if (sql.includes('UPDATE unimovil.notification_devices')) {
      const [deviceId, userId, nowIso] = params as [string, string, string];
      const found = devices.find(
        (d) => d.id === deviceId && d.user_id === userId && d.user_id === activeUserId,
      );
      if (!found) return { rows: [], rowCount: 0 };
      if (found.permission_status === 'granted') {
        found.permission_status = 'denied';
      }
      found.token_sha256 = null;
      found.token_hint = null;
      found.revoked_at = found.revoked_at ?? nowIso;
      found.updated_at = nowIso;
      return { rows: [{ ...found }], rowCount: 1 };
    }

    if (sql.includes('DELETE FROM unimovil.notification_devices')) {
      const [deviceId, userId] = params as [string, string];
      const idx = devices.findIndex(
        (d) => d.id === deviceId && d.user_id === userId && d.user_id === activeUserId,
      );
      if (idx < 0) return { rows: [], rowCount: 0 };
      devices.splice(idx, 1);
      return { rows: [], rowCount: 1 };
    }

    if (sql.includes('WITH favorite_matches AS')) {
      const [placeId, rawStopId, lineCandidates, nowIso] = params as [
        string | null,
        string | null,
        string[],
        string,
      ];
      const favUsers = new Set<string>();
      for (const fav of favorites) {
        if (placeId && fav.resourceType === 'place' && fav.resourceId === placeId) {
          favUsers.add(fav.userId);
        } else if (
          rawStopId &&
          fav.resourceType === 'transit-stop' &&
          (fav.resourceId === placeId || fav.resourceId === rawStopId)
        ) {
          favUsers.add(fav.userId);
        } else if (
          lineCandidates.length > 0 &&
          fav.resourceType === 'transit-line' &&
          lineCandidates.includes(fav.resourceId)
        ) {
          favUsers.add(fav.userId);
        }
      }

      const candidateIds = new Set<string>([
        ...favUsers,
        ...[...prefs.entries()]
          .filter(([, p]) => p.notifyGeneralAlerts)
          .map(([uid]) => uid),
      ]);

      const rows: Array<{
        userId: string;
        category: 'favorites' | 'general_alerts';
        quietHoursEnabled: boolean;
        quietHoursStart: string | null;
        quietHoursEnd: string | null;
        hasActiveDevice: boolean;
      }> = [];

      for (const uid of candidateIds) {
        const p = getPrefs(uid);
        let category: 'favorites' | 'general_alerts' | null = null;
        if (favUsers.has(uid) && p.notifyFavorites) {
          category = 'favorites';
        } else if (p.notifyGeneralAlerts) {
          category = 'general_alerts';
        }
        if (category) {
          rows.push({
            userId: uid,
            category,
            quietHoursEnabled: p.quietHoursEnabled,
            quietHoursStart: p.quietHoursStart,
            quietHoursEnd: p.quietHoursEnd,
            hasActiveDevice: hasActiveDevice(uid, nowIso),
          });
        }
      }
      return { rows, rowCount: rows.length };
    }

    if (sql.includes('notify_own_incidents')) {
      const [ownerId, nowIso] = params as [string, string];
      const p = getPrefs(ownerId);
      return {
        rows: [
          {
            notifyOwnIncidents: p.notifyOwnIncidents,
            quietHoursEnabled: p.quietHoursEnabled,
            quietHoursStart: p.quietHoursStart,
            quietHoursEnd: p.quietHoursEnd,
            hasActiveDevice: hasActiveDevice(ownerId, nowIso),
          },
        ],
        rowCount: 1,
      };
    }

    if (sql.includes('FROM unimovil.notification_devices')) {
      const [userId] = params as [string];
      const owned = devices.filter(
        (d) => d.user_id === userId && d.user_id === activeUserId,
      );
      return { rows: owned.map((d) => ({ ...d })), rowCount: owned.length };
    }

    if (sql.includes('INSERT INTO unimovil.notification_events')) {
      if (sql.includes("'notice'")) {
        const [
          userId,
          eventKey,
          category,
          reasonLabel,
          title,
          body,
          targetId,
          deliveryStatus,
          nowIso,
        ] = params as [
          string,
          string,
          StoredEvent['category'],
          string,
          string,
          string,
          string,
          StoredEvent['delivery_status'],
          string,
        ];
        if (events.some((e) => e.user_id === userId && e.event_key === eventKey)) {
          return { rows: [], rowCount: 0 };
        }
        events.push({
          id: randomUUID(),
          user_id: userId,
          event_key: eventKey,
          category,
          reason_label: reasonLabel,
          title,
          body,
          target_type: 'notice',
          target_id: targetId,
          delivery_status: deliveryStatus,
          read_at: null,
          created_at: nowIso,
        });
        return { rows: [], rowCount: 1 };
      }

      const [
        userId,
        eventKey,
        reasonLabel,
        title,
        body,
        targetId,
        deliveryStatus,
        nowIso,
      ] = params as [
        string,
        string,
        string,
        string,
        string,
        string,
        StoredEvent['delivery_status'],
        string,
      ];
      if (events.some((e) => e.user_id === userId && e.event_key === eventKey)) {
        return { rows: [], rowCount: 0 };
      }
      events.push({
        id: randomUUID(),
        user_id: userId,
        event_key: eventKey,
        category: 'own_incidents',
        reason_label: reasonLabel,
        title,
        body,
        target_type: 'incident',
        target_id: targetId,
        delivery_status: deliveryStatus,
        read_at: null,
        created_at: nowIso,
      });
      return { rows: [], rowCount: 1 };
    }

    if (
      sql.includes('DELETE FROM unimovil.notification_events') &&
      sql.includes('OFFSET')
    ) {
      return { rows: [], rowCount: 0 };
    }

    if (sql.includes('DELETE FROM unimovil.notification_events')) {
      const [eventId, userId] = params as [string, string];
      const idx = events.findIndex(
        (e) => e.id === eventId && e.user_id === userId && e.user_id === activeUserId,
      );
      if (idx < 0) return { rows: [], rowCount: 0 };
      events.splice(idx, 1);
      return { rows: [], rowCount: 1 };
    }

    if (
      sql.includes('UPDATE unimovil.notification_events') &&
      sql.includes('read_at IS NULL')
    ) {
      const [userId, nowIso] = params as [string, string];
      let count = 0;
      for (const item of events) {
        if (item.user_id === userId && item.user_id === activeUserId && !item.read_at) {
          item.read_at = nowIso;
          count += 1;
        }
      }
      return { rows: [], rowCount: count };
    }

    if (sql.includes('UPDATE unimovil.notification_events')) {
      const [eventId, userId, nowIso] = params as [string, string, string];
      const found = events.find(
        (e) => e.id === eventId && e.user_id === userId && e.user_id === activeUserId,
      );
      if (!found) return { rows: [], rowCount: 0 };
      found.read_at = found.read_at ?? nowIso;
      return { rows: [{ ...found }], rowCount: 1 };
    }

    if (sql.includes('FROM unimovil.notification_events')) {
      const [userId] = params as [string];
      const owned = events
        .filter((e) => e.user_id === userId && e.user_id === activeUserId)
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      return { rows: owned.map((e) => ({ ...e })), rowCount: owned.length };
    }

    throw new Error(`Unhandled SQL in fake notification DB: ${sql}`);
  }

  const database = {
    withRole: async (
      _role: string,
      userId: string | null,
      cb: (client: {
        query: (sql: string, params?: unknown[]) => Promise<unknown>;
      }) => Promise<unknown>,
    ) =>
      cb({
        query: (sql: string, params?: unknown[]) => executeQuery(userId, sql, params),
      }),
    withServerTransaction: async (
      cb: (client: {
        query: (sql: string, params?: unknown[]) => Promise<unknown>;
      }) => Promise<unknown>,
    ) =>
      cb({
        query: (sql: string, params?: unknown[]) => executeQuery(null, sql, params),
      }),
  } as unknown as DatabaseService;

  return { database, devices, events, favorites, prefs };
}

describe('Sprint 12 idempotent notification events and secure device registry (ADR-0023)', () => {
  it('evaluates daytime and overnight quiet hours and builds authorized deep links (HU-063.2, HU-064.2)', () => {
    // 23:30 UTC on Dec 5 = 00:30 Europe/Madrid (inside 22:00..08:00 overnight window)
    const lateNight = new Date('2026-12-05T23:30:00.000Z');
    assert.equal(isWithinQuietHours(lateNight, true, '22:00', '08:00'), true);
    assert.equal(isWithinQuietHours(lateNight, false, '22:00', '08:00'), false);

    // 11:00 UTC on Dec 5 = 12:00 Europe/Madrid (outside 22:00..08:00, inside 09:00..14:00)
    const midday = new Date('2026-12-05T11:00:00.000Z');
    assert.equal(isWithinQuietHours(midday, true, '22:00', '08:00'), false);
    assert.equal(isWithinQuietHours(midday, true, '09:00', '14:00'), true);

    assert.equal(
      resolveNotificationDeepLink('notice', 'aviso-obras-1'),
      '/notices?noticeId=aviso-obras-1',
    );
    assert.equal(
      resolveNotificationDeepLink('incident', '33333333-3333-4333-8333-333333333333'),
      '/incidents?incidentId=33333333-3333-4333-8333-333333333333',
    );
    assert.equal(
      resolveNotificationDeepLink('transit-stop', '4514'),
      '/?v=1&share=place&placeId=emt-stop-4514',
    );
  });

  it('hashes device tokens, enforces TTL/revocation, caps per-user devices and isolates owners (HU-007, HU-063.4, HU-090)', async () => {
    const { database, devices } = createFakeNotificationDatabase();
    const service = new NotificationEventsService(database);
    const refNow = new Date('2026-12-05T10:00:00.000Z');

    const rawSecret = 'synthetic-push-subscription-token-9876';
    const hashed = hashDeviceSubscriptionToken(rawSecret);
    assert.equal(hashed.tokenSha256.length, 64);
    assert.equal(hashed.tokenHint, '•••9876');
    assert.equal(hashed.tokenSha256.includes('9876'), false);

    const registered = await service.upsertDevice(
      USER_A.id,
      {
        installationId: 'inst-web-alpha001',
        platform: 'web',
        permissionStatus: 'granted',
        subscriptionToken: rawSecret,
        label: 'Firefox Escritorio',
      },
      refNow,
    );

    assert.equal(registered.active, true);
    assert.equal(registered.hasToken, true);
    assert.equal(registered.tokenHint, '•••9876');
    assert.equal('subscriptionToken' in registered, false);
    assert.equal(JSON.stringify(registered).includes(rawSecret), false);
    assert.equal(devices[0]?.token_sha256, hashed.tokenSha256);

    // Other user cannot see, revoke or delete USER_A's device
    assert.equal((await service.listDevices(USER_B.id, refNow)).length, 0);
    await assert.rejects(
      service.revokeDevice(USER_B.id, registered.id, refNow),
      NotFoundException,
    );
    await assert.rejects(
      service.deleteDevice(USER_B.id, registered.id),
      NotFoundException,
    );

    // Expired device becomes inactive automatically after 90 days
    const after91Days = new Date(refNow.getTime() + 91 * 86_400_000);
    const listedExpired = await service.listDevices(USER_A.id, after91Days);
    assert.equal(listedExpired[0]?.active, false);

    // Permission revocation clears token hash immediately
    const permissionRevoked = await service.upsertDevice(
      USER_A.id,
      {
        installationId: 'inst-web-alpha001',
        platform: 'web',
        permissionStatus: 'blocked',
      },
      refNow,
    );
    assert.equal(permissionRevoked.active, false);
    assert.equal(permissionRevoked.hasToken, false);
    assert.equal(permissionRevoked.tokenHint, null);
    assert.ok(permissionRevoked.revokedAt !== null);
    assert.equal(devices[0]?.token_sha256, null);

    // Enforce MAX_NOTIFICATION_DEVICES_PER_USER
    for (let idx = 1; idx < MAX_NOTIFICATION_DEVICES_PER_USER; idx += 1) {
      await service.upsertDevice(
        USER_A.id,
        {
          installationId: `inst-android-extra-${idx}`,
          platform: 'android',
          permissionStatus: 'undetermined',
        },
        refNow,
      );
    }
    await assert.rejects(
      service.upsertDevice(
        USER_A.id,
        {
          installationId: 'inst-overflow-11',
          platform: 'ios',
          permissionStatus: 'undetermined',
        },
        refNow,
      ),
      BadRequestException,
    );
  });

  it('deduplicates notice and own-incident events, respects disabled categories/quiet hours, and blocks unauthorized recipients (HU-063, HU-064)', async () => {
    const { database, favorites, prefs } = createFakeNotificationDatabase();
    const service = new NotificationEventsService(database);
    const midday = new Date('2026-12-05T11:00:00.000Z'); // 12:00 Europe/Madrid

    favorites.push({
      userId: USER_A.id,
      resourceType: 'place',
      resourceId: 'osm-way-15431483',
    });
    favorites.push({
      userId: USER_B.id,
      resourceType: 'place',
      resourceId: 'osm-way-15431483',
    });

    // USER_A has both favorites AND general alerts enabled -> must still get ONLY 1 event ('favorites')
    prefs.set(USER_A.id, {
      notifyFavorites: true,
      notifyOwnIncidents: true,
      notifyGeneralAlerts: true,
      quietHoursEnabled: false,
      quietHoursStart: '22:00',
      quietHoursEnd: '08:00',
    });

    // USER_B disabled favorites and general alerts -> must receive 0 events
    prefs.set(USER_B.id, {
      notifyFavorites: false,
      notifyOwnIncidents: false,
      notifyGeneralAlerts: false,
      quietHoursEnabled: false,
      quietHoursStart: '22:00',
      quietHoursEnd: '08:00',
    });

    await service.upsertDevice(
      USER_A.id,
      {
        installationId: 'inst-user-a-active',
        platform: 'web',
        permissionStatus: 'granted',
      },
      midday,
    );

    const noticePayload = {
      id: '44444444-4444-4444-8444-444444444444',
      publicId: 'notice-farmacia-1',
      title: 'Corte en acceso norte',
      summary: 'Obras junto a la entrada principal.',
      affectedZone: 'Facultad de Farmacia',
      placeId: 'osm-way-15431483',
      transitLine: null,
      startsAt: '2026-12-05T08:00:00.000Z',
      expiresAt: '2026-12-06T20:00:00.000Z',
      revision: 2,
    };

    const firstEmit = await service.emitNoticePublishedEvents(noticePayload, {
      referenceNow: midday,
    });
    assert.equal(firstEmit.emittedCount, 1);

    // Repeating the exact same notice revision produces 0 duplicates
    const duplicateEmit = await service.emitNoticePublishedEvents(noticePayload, {
      referenceNow: midday,
    });
    assert.equal(duplicateEmit.emittedCount, 0);

    // Scheduled future notices do not emit prematurely
    const futureEmit = await service.emitNoticePublishedEvents(
      {
        ...noticePayload,
        id: '55555555-5555-4555-8555-555555555555',
        startsAt: '2026-12-10T08:00:00.000Z',
        expiresAt: '2026-12-11T08:00:00.000Z',
      },
      { referenceNow: midday },
    );
    assert.equal(futureEmit.emittedCount, 0);

    const inboxA = await service.listNotifications(USER_A.id);
    assert.equal(inboxA.pushChannelStatus, 'push_provider_unavailable');
    assert.equal(inboxA.items.length, 1);
    assert.equal(inboxA.unreadCount, 1);
    assert.equal(inboxA.items[0]?.category, 'favorites');
    assert.equal(inboxA.items[0]?.deliveryStatus, 'in_app_only_provider_pending');
    assert.equal(inboxA.items[0]?.deepLinkPath, '/notices?noticeId=notice-farmacia-1');

    const inboxB = await service.listNotifications(USER_B.id);
    assert.equal(inboxB.items.length, 0);

    // Incident update during quiet hours for USER_A, and suppressed for USER_B (notifyOwnIncidents = false)
    prefs.set(USER_A.id, {
      ...prefs.get(USER_A.id)!,
      quietHoursEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: '08:00',
    });
    const nightTime = new Date('2026-12-05T23:15:00.000Z'); // 00:15 Europe/Madrid
    const incidentId = '66666666-6666-4666-8666-666666666666';

    const ownEmit = await service.emitIncidentUpdatedEvent(
      {
        incidentId,
        publicId: 'INC-2026-01',
        ownerId: USER_A.id,
        revision: 3,
        toStatus: 'in_progress',
        informantResponse: 'Equipo de mantenimiento asignado.',
      },
      { referenceNow: nightTime },
    );
    assert.equal(ownEmit.emittedCount, 1);

    // Duplicate incident revision is ignored
    assert.equal(
      (
        await service.emitIncidentUpdatedEvent(
          {
            incidentId,
            publicId: 'INC-2026-01',
            ownerId: USER_A.id,
            revision: 3,
            toStatus: 'in_progress',
          },
          { referenceNow: nightTime },
        )
      ).emittedCount,
      0,
    );

    // Disabled own_incidents on USER_B emits nothing
    assert.equal(
      (
        await service.emitIncidentUpdatedEvent(
          {
            incidentId: '77777777-7777-4777-8777-777777777777',
            publicId: 'INC-2026-02',
            ownerId: USER_B.id,
            revision: 2,
            toStatus: 'resolved',
          },
          { referenceNow: nightTime },
        )
      ).emittedCount,
      0,
    );

    const updatedInboxA = await service.listNotifications(USER_A.id);
    assert.equal(updatedInboxA.items.length, 2);
    assert.equal(updatedInboxA.items[0]?.category, 'own_incidents');
    assert.equal(updatedInboxA.items[0]?.deliveryStatus, 'suppressed_quiet_hours');
    assert.equal(
      updatedInboxA.items[0]?.deepLinkPath,
      `/incidents?incidentId=${incidentId}`,
    );

    // Controller validation & read state
    const controller = new NotificationsController(service);
    await assert.rejects(
      controller.upsertDevice(USER_A, {
        installationId: 'bad id with spaces!',
        platform: 'web',
        permissionStatus: 'granted',
      }),
      BadRequestException,
    );
    const readRes = await controller.markRead(USER_A, updatedInboxA.items[0]!.id);
    assert.ok(readRes.notification.readAt !== null);
    const readAllRes = await controller.markAllRead(USER_A);
    assert.equal(readAllRes.updatedCount, 1);
    assert.equal((await controller.listNotifications(USER_A)).unreadCount, 0);
  });
});
