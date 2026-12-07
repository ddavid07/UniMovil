import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import {
  isWithinQuietHours,
  MAX_NOTIFICATION_DEVICES_PER_USER,
  MAX_NOTIFICATION_EVENTS_PER_USER,
  NOTIFICATION_DEVICE_TTL_DAYS,
  resolveNotificationDeepLink,
  type DeviceNotificationPermission,
  type IncidentStatus,
  type NotificationCategory,
  type NotificationDeliveryStatus,
  type NotificationPlatform,
  type NotificationsInboxResponse,
  type NotificationTargetType,
  type RegisteredNotificationDevice,
  type UpsertNotificationDeviceInput,
  type UserNotificationEvent,
} from '@unimovil/contracts';
import { DatabaseService } from '../database/database.service';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const INCIDENT_STATUS_LABELS: Record<IncidentStatus, string> = {
  received: 'Recibida',
  under_review: 'En revisión',
  in_progress: 'En curso',
  resolved: 'Resuelta',
  closed: 'Cerrada',
};

function assertUuid(value: string, label: string): string {
  if (!UUID_PATTERN.test(value)) {
    throw new BadRequestException(`El identificador de ${label} no es válido.`);
  }
  return value;
}

function toIsoTimestamp(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toOptionalIsoTimestamp(value: Date | string | null): string | null {
  return value === null ? null : toIsoTimestamp(value);
}

/**
 * Hashes a device subscription token with SHA-256 and extracts a 4-char suffix hint.
 * Never returns or logs the raw token (ADR-0023).
 */
export function hashDeviceSubscriptionToken(rawToken: string): {
  tokenSha256: string;
  tokenHint: string;
} {
  const clean = rawToken.trim();
  const tokenSha256 = createHash('sha256').update(clean, 'utf8').digest('hex');
  const tokenHint = `•••${clean.slice(-4)}`;
  return { tokenSha256, tokenHint };
}

interface DeviceRow {
  id: string;
  installation_id: string;
  platform: NotificationPlatform;
  permission_status: DeviceNotificationPermission;
  token_sha256: string | null;
  token_hint: string | null;
  label: string | null;
  expires_at: Date | string;
  revoked_at: Date | string | null;
  last_seen_at: Date | string;
  updated_at: Date | string;
}

interface NotificationEventRow {
  id: string;
  event_key: string;
  category: NotificationCategory;
  reason_label: string;
  title: string;
  body: string;
  target_type: NotificationTargetType;
  target_id: string;
  delivery_status: NotificationDeliveryStatus;
  read_at: Date | string | null;
  created_at: Date | string;
}

function mapDeviceRow(
  row: DeviceRow,
  referenceNow: Date,
): RegisteredNotificationDevice {
  const expiresAt = toIsoTimestamp(row.expires_at);
  const revokedAt = toOptionalIsoTimestamp(row.revoked_at);
  const active =
    row.permission_status === 'granted' &&
    revokedAt === null &&
    Date.parse(expiresAt) > referenceNow.getTime();
  return {
    id: row.id,
    installationId: row.installation_id,
    platform: row.platform,
    permissionStatus: row.permission_status,
    hasToken: Boolean(row.token_sha256),
    tokenHint: row.token_hint,
    label: row.label,
    active,
    expiresAt,
    revokedAt,
    lastSeenAt: toIsoTimestamp(row.last_seen_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

function mapEventRow(row: NotificationEventRow): UserNotificationEvent {
  return {
    id: row.id,
    eventKey: row.event_key,
    category: row.category,
    reasonLabel: row.reason_label,
    title: row.title,
    body: row.body,
    targetType: row.target_type,
    targetId: row.target_id,
    deepLinkPath: resolveNotificationDeepLink(row.target_type, row.target_id),
    deliveryStatus: row.delivery_status,
    readAt: toOptionalIsoTimestamp(row.read_at),
    createdAt: toIsoTimestamp(row.created_at),
  };
}

function buildTransitLineCandidates(transitLine: string | null | undefined): string[] {
  const trimmed = transitLine?.trim();
  if (!trimmed) return [];
  const candidates = new Set<string>([trimmed]);
  if (trimmed.startsWith('gtfs-route-')) {
    const shortRef = trimmed.slice('gtfs-route-'.length).replace(/^0+/, '');
    if (shortRef) candidates.add(shortRef);
  } else {
    candidates.add(`gtfs-route-${trimmed}`);
    if (trimmed.length < 3 && /^\d+$/.test(trimmed)) {
      candidates.add(`gtfs-route-${trimmed.padStart(3, '0')}`);
    }
  }
  return [...candidates];
}

function computeDeliveryStatus(input: {
  referenceNow: Date;
  quietHoursEnabled: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  hasActiveDevice: boolean;
}): NotificationDeliveryStatus {
  if (
    isWithinQuietHours(
      input.referenceNow,
      input.quietHoursEnabled,
      input.quietHoursStart,
      input.quietHoursEnd,
      'Europe/Madrid',
    )
  ) {
    return 'suppressed_quiet_hours';
  }
  return input.hasActiveDevice
    ? 'in_app_only_provider_pending'
    : 'in_app_only_no_device';
}

export interface PublishedNoticeEventInput {
  id: string;
  publicId: string;
  title: string;
  summary: string;
  affectedZone: string;
  placeId?: string | null;
  transitLine?: string | null;
  startsAt: string;
  expiresAt?: string | null;
  revision: number;
}

export interface IncidentNotificationEventInput {
  incidentId: string;
  publicId: string;
  ownerId: string | null | undefined;
  revision: number;
  toStatus?: IncidentStatus;
  informantResponse?: string | null;
  visibilityChangedTo?: 'private' | 'published';
}

const DEVICE_COLUMNS = `
  id,
  installation_id,
  platform,
  permission_status,
  token_sha256,
  token_hint,
  label,
  expires_at,
  revoked_at,
  last_seen_at,
  updated_at
`;

const EVENT_COLUMNS = `
  id,
  event_key,
  category,
  reason_label,
  title,
  body,
  target_type,
  target_id,
  delivery_status,
  read_at,
  created_at
`;

@Injectable()
export class NotificationEventsService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async listDevices(
    userId: string,
    referenceNow: Date = new Date(),
  ): Promise<RegisteredNotificationDevice[]> {
    return this.database.withRole('authenticated', userId, async (client) => {
      const result = await client.query<DeviceRow>(
        `SELECT ${DEVICE_COLUMNS}
         FROM unimovil.notification_devices
         WHERE user_id = $1
         ORDER BY updated_at DESC, id DESC`,
        [userId],
      );
      return result.rows.map((row) => mapDeviceRow(row, referenceNow));
    });
  }

  async upsertDevice(
    userId: string,
    input: UpsertNotificationDeviceInput,
    referenceNow: Date = new Date(),
  ): Promise<RegisteredNotificationDevice> {
    return this.database.withRole('authenticated', userId, async (client) => {
      const existingResult = await client.query<DeviceRow>(
        `SELECT ${DEVICE_COLUMNS}
         FROM unimovil.notification_devices
         WHERE user_id = $1 AND installation_id = $2
         FOR UPDATE`,
        [userId, input.installationId],
      );
      const existing = existingResult.rows[0];

      if (!existing) {
        const countResult = await client.query<{ total: number }>(
          `SELECT count(*)::int AS total
           FROM unimovil.notification_devices
           WHERE user_id = $1`,
          [userId],
        );
        if ((countResult.rows[0]?.total ?? 0) >= MAX_NOTIFICATION_DEVICES_PER_USER) {
          throw new BadRequestException(
            `Solo puedes mantener hasta ${MAX_NOTIFICATION_DEVICES_PER_USER} dispositivos registrados.`,
          );
        }
      }

      const nowIso = referenceNow.toISOString();
      const expiresIso = new Date(
        referenceNow.getTime() + NOTIFICATION_DEVICE_TTL_DAYS * 86_400_000,
      ).toISOString();

      let nextTokenSha: string | null = null;
      let nextTokenHint: string | null = null;
      let nextRevokedAt: string | null;

      if (input.permissionStatus === 'granted') {
        if (typeof input.subscriptionToken === 'string') {
          const hashed = hashDeviceSubscriptionToken(input.subscriptionToken);
          nextTokenSha = hashed.tokenSha256;
          nextTokenHint = hashed.tokenHint;
        } else if (input.subscriptionToken === undefined && existing) {
          nextTokenSha = existing.token_sha256;
          nextTokenHint = existing.token_hint;
        }
        nextRevokedAt = null;
      } else {
        nextRevokedAt = existing?.revoked_at
          ? toIsoTimestamp(existing.revoked_at)
          : nowIso;
      }

      const nextLabel =
        input.label === undefined
          ? (existing?.label ?? null)
          : (input.label?.trim() ?? null);

      const upserted = await client.query<DeviceRow>(
        `INSERT INTO unimovil.notification_devices (
           user_id,
           installation_id,
           platform,
           permission_status,
           token_sha256,
           token_hint,
           label,
           expires_at,
           revoked_at,
           last_seen_at,
           updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $9::timestamptz, $10::timestamptz, $10::timestamptz)
         ON CONFLICT (user_id, installation_id) DO UPDATE
           SET platform = EXCLUDED.platform,
               permission_status = EXCLUDED.permission_status,
               token_sha256 = EXCLUDED.token_sha256,
               token_hint = EXCLUDED.token_hint,
               label = EXCLUDED.label,
               expires_at = EXCLUDED.expires_at,
               revoked_at = EXCLUDED.revoked_at,
               last_seen_at = EXCLUDED.last_seen_at,
               updated_at = EXCLUDED.updated_at
         RETURNING ${DEVICE_COLUMNS}`,
        [
          userId,
          input.installationId,
          input.platform,
          input.permissionStatus,
          nextTokenSha,
          nextTokenHint,
          nextLabel,
          expiresIso,
          nextRevokedAt,
          nowIso,
        ],
      );

      return mapDeviceRow(upserted.rows[0]!, referenceNow);
    });
  }

  async revokeDevice(
    userId: string,
    deviceId: string,
    referenceNow: Date = new Date(),
  ): Promise<RegisteredNotificationDevice> {
    assertUuid(deviceId, 'dispositivo');
    const nowIso = referenceNow.toISOString();
    return this.database.withRole('authenticated', userId, async (client) => {
      const updated = await client.query<DeviceRow>(
        `UPDATE unimovil.notification_devices
         SET permission_status = CASE
               WHEN permission_status = 'granted' THEN 'denied'
               ELSE permission_status
             END,
             token_sha256 = NULL,
             token_hint = NULL,
             revoked_at = COALESCE(revoked_at, $3::timestamptz),
             updated_at = $3::timestamptz
         WHERE id = $1 AND user_id = $2
         RETURNING ${DEVICE_COLUMNS}`,
        [deviceId, userId, nowIso],
      );
      const row = updated.rows[0];
      if (!row) {
        throw new NotFoundException('No se encontró el dispositivo indicado.');
      }
      return mapDeviceRow(row, referenceNow);
    });
  }

  async deleteDevice(userId: string, deviceId: string): Promise<void> {
    assertUuid(deviceId, 'dispositivo');
    await this.database.withRole('authenticated', userId, async (client) => {
      const deleted = await client.query(
        `DELETE FROM unimovil.notification_devices
         WHERE id = $1 AND user_id = $2`,
        [deviceId, userId],
      );
      if ((deleted.rowCount ?? 0) === 0) {
        throw new NotFoundException('No se encontró el dispositivo indicado.');
      }
    });
  }

  async listNotifications(userId: string): Promise<NotificationsInboxResponse> {
    return this.database.withRole('authenticated', userId, async (client) => {
      const result = await client.query<NotificationEventRow>(
        `SELECT ${EVENT_COLUMNS}
         FROM unimovil.notification_events
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT $2`,
        [userId, MAX_NOTIFICATION_EVENTS_PER_USER],
      );
      const items = result.rows.map(mapEventRow);
      const unreadCount = items.filter((item) => item.readAt === null).length;
      return {
        pushChannelStatus: 'push_provider_unavailable',
        unreadCount,
        items,
      };
    });
  }

  async markNotificationRead(
    userId: string,
    notificationId: string,
    referenceNow: Date = new Date(),
  ): Promise<UserNotificationEvent> {
    assertUuid(notificationId, 'notificación');
    const nowIso = referenceNow.toISOString();
    return this.database.withRole('authenticated', userId, async (client) => {
      const updated = await client.query<NotificationEventRow>(
        `UPDATE unimovil.notification_events
         SET read_at = COALESCE(read_at, $3::timestamptz)
         WHERE id = $1 AND user_id = $2
         RETURNING ${EVENT_COLUMNS}`,
        [notificationId, userId, nowIso],
      );
      const row = updated.rows[0];
      if (!row) {
        throw new NotFoundException('No se encontró la notificación solicitada.');
      }
      return mapEventRow(row);
    });
  }

  async markAllNotificationsRead(
    userId: string,
    referenceNow: Date = new Date(),
  ): Promise<{ updatedCount: number }> {
    const nowIso = referenceNow.toISOString();
    return this.database.withRole('authenticated', userId, async (client) => {
      const result = await client.query(
        `UPDATE unimovil.notification_events
         SET read_at = $2::timestamptz
         WHERE user_id = $1 AND read_at IS NULL`,
        [userId, nowIso],
      );
      return { updatedCount: result.rowCount ?? 0 };
    });
  }

  async deleteNotification(userId: string, notificationId: string): Promise<void> {
    assertUuid(notificationId, 'notificación');
    await this.database.withRole('authenticated', userId, async (client) => {
      const deleted = await client.query(
        `DELETE FROM unimovil.notification_events
         WHERE id = $1 AND user_id = $2`,
        [notificationId, userId],
      );
      if ((deleted.rowCount ?? 0) === 0) {
        throw new NotFoundException('No se encontró la notificación solicitada.');
      }
    });
  }

  /**
   * Emits idempotent notification events for a published notice inside the active DB transaction.
   * Deduplicates by (user_id, notice:<id>:rev:<revision>) and prioritizes 'favorites' over 'general_alerts'.
   */
  async emitNoticePublishedEvents(
    notice: PublishedNoticeEventInput,
    options: { client?: PoolClient; referenceNow?: Date } = {},
  ): Promise<{ emittedCount: number }> {
    const referenceNow = options.referenceNow ?? new Date();
    const startsAtMs = Date.parse(notice.startsAt);
    const expiresAtMs = notice.expiresAt ? Date.parse(notice.expiresAt) : null;
    if (
      Number.isNaN(startsAtMs) ||
      startsAtMs > referenceNow.getTime() + 60_000 ||
      (expiresAtMs !== null && expiresAtMs <= referenceNow.getTime())
    ) {
      return { emittedCount: 0 };
    }

    const runWithClient = async (
      client: PoolClient,
    ): Promise<{ emittedCount: number }> => {
      const placeId = notice.placeId?.trim() || null;
      const rawStopId =
        placeId && placeId.startsWith('emt-stop-')
          ? placeId.slice('emt-stop-'.length)
          : placeId;
      const lineCandidates = buildTransitLineCandidates(notice.transitLine);
      const nowIso = referenceNow.toISOString();

      const recipientsResult = await client.query<{
        userId: string;
        category: 'favorites' | 'general_alerts';
        quietHoursEnabled: boolean;
        quietHoursStart: string | null;
        quietHoursEnd: string | null;
        hasActiveDevice: boolean;
      }>(
        `WITH favorite_matches AS (
           SELECT DISTINCT fav.user_id
           FROM unimovil.favorites fav
           WHERE ($1::text IS NOT NULL AND fav.resource_type = 'place' AND fav.resource_id = $1)
              OR ($2::text IS NOT NULL AND fav.resource_type = 'transit-stop' AND fav.resource_id IN ($1, $2))
              OR (cardinality($3::text[]) > 0 AND fav.resource_type = 'transit-line' AND fav.resource_id = ANY($3::text[]))
         ),
         candidate_users AS (
           SELECT u.user_id,
                  CASE
                    WHEN fm.user_id IS NOT NULL AND COALESCE(pref.notify_favorites, true) = true THEN 'favorites'
                    WHEN COALESCE(pref.notify_general_alerts, false) = true THEN 'general_alerts'
                    ELSE NULL
                  END AS matched_category,
                  COALESCE(pref.quiet_hours_enabled, false) AS "quietHoursEnabled",
                  COALESCE(pref.quiet_hours_start, '22:00') AS "quietHoursStart",
                  COALESCE(pref.quiet_hours_end, '08:00') AS "quietHoursEnd",
                  EXISTS (
                    SELECT 1
                    FROM unimovil.notification_devices dev
                    WHERE dev.user_id = u.user_id
                      AND dev.permission_status = 'granted'
                      AND dev.revoked_at IS NULL
                      AND dev.expires_at > $4::timestamptz
                  ) AS "hasActiveDevice"
           FROM (
             SELECT user_id FROM favorite_matches
             UNION
             SELECT user_id FROM unimovil.user_preferences WHERE notify_general_alerts = true
           ) u
           LEFT JOIN favorite_matches fm ON fm.user_id = u.user_id
           LEFT JOIN unimovil.user_preferences pref ON pref.user_id = u.user_id
         )
         SELECT user_id AS "userId",
                matched_category AS category,
                "quietHoursEnabled",
                "quietHoursStart",
                "quietHoursEnd",
                "hasActiveDevice"
         FROM candidate_users
         WHERE matched_category IS NOT NULL`,
        [placeId, rawStopId, lineCandidates, nowIso],
      );

      const eventKey = `notice:${notice.id}:rev:${notice.revision}`;
      const title = notice.title.trim().slice(0, 200);
      const body = `${notice.affectedZone}: ${notice.summary}`.trim().slice(0, 600);
      let emittedCount = 0;

      for (const recipient of recipientsResult.rows) {
        const deliveryStatus = computeDeliveryStatus({
          referenceNow,
          quietHoursEnabled: recipient.quietHoursEnabled,
          quietHoursStart: recipient.quietHoursStart,
          quietHoursEnd: recipient.quietHoursEnd,
          hasActiveDevice: recipient.hasActiveDevice,
        });
        const reasonLabel =
          recipient.category === 'favorites'
            ? `Aviso en tus favoritos · ${notice.affectedZone}`.slice(0, 120)
            : `Alerta general del campus · ${notice.affectedZone}`.slice(0, 120);

        const inserted = await client.query(
          `INSERT INTO unimovil.notification_events (
             user_id,
             event_key,
             category,
             reason_label,
             title,
             body,
             target_type,
             target_id,
             delivery_status,
             created_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, 'notice', $7, $8, $9::timestamptz)
           ON CONFLICT (user_id, event_key) DO NOTHING`,
          [
            recipient.userId,
            eventKey,
            recipient.category,
            reasonLabel,
            title,
            body,
            notice.publicId,
            deliveryStatus,
            nowIso,
          ],
        );

        if ((inserted.rowCount ?? 0) > 0) {
          emittedCount += 1;
          await this.pruneExcessEvents(client, recipient.userId);
        }
      }

      return { emittedCount };
    };

    if (options.client) {
      return runWithClient(options.client);
    }
    return this.database.withServerTransaction(runWithClient);
  }

  /**
   * Emits an idempotent notification event exclusively to the authenticated owner of an incident
   * when its operational status, informant response or publication state changes (HU-064).
   */
  async emitIncidentUpdatedEvent(
    event: IncidentNotificationEventInput,
    options: { client?: PoolClient; referenceNow?: Date } = {},
  ): Promise<{ emittedCount: number }> {
    if (!event.ownerId || !UUID_PATTERN.test(event.ownerId)) {
      return { emittedCount: 0 };
    }
    const referenceNow = options.referenceNow ?? new Date();
    const nowIso = referenceNow.toISOString();

    const runWithClient = async (
      client: PoolClient,
    ): Promise<{ emittedCount: number }> => {
      const recipientResult = await client.query<{
        notifyOwnIncidents: boolean;
        quietHoursEnabled: boolean;
        quietHoursStart: string | null;
        quietHoursEnd: string | null;
        hasActiveDevice: boolean;
      }>(
        `SELECT COALESCE(pref.notify_own_incidents, true) AS "notifyOwnIncidents",
                COALESCE(pref.quiet_hours_enabled, false) AS "quietHoursEnabled",
                COALESCE(pref.quiet_hours_start, '22:00') AS "quietHoursStart",
                COALESCE(pref.quiet_hours_end, '08:00') AS "quietHoursEnd",
                EXISTS (
                  SELECT 1
                  FROM unimovil.notification_devices dev
                  WHERE dev.user_id = $1::uuid
                    AND dev.permission_status = 'granted'
                    AND dev.revoked_at IS NULL
                    AND dev.expires_at > $2::timestamptz
                ) AS "hasActiveDevice"
         FROM (SELECT $1::uuid AS user_id) owner_row
         LEFT JOIN unimovil.user_preferences pref ON pref.user_id = owner_row.user_id`,
        [event.ownerId, nowIso],
      );

      const recipient = recipientResult.rows[0];
      if (!recipient || !recipient.notifyOwnIncidents) {
        return { emittedCount: 0 };
      }

      const deliveryStatus = computeDeliveryStatus({
        referenceNow,
        quietHoursEnabled: recipient.quietHoursEnabled,
        quietHoursStart: recipient.quietHoursStart,
        quietHoursEnd: recipient.quietHoursEnd,
        hasActiveDevice: recipient.hasActiveDevice,
      });

      const eventKey = `incident:${event.incidentId}:rev:${event.revision}`;
      const reasonLabel = `Seguimiento de tu incidencia ${event.publicId}`.slice(
        0,
        120,
      );
      const statusText = event.toStatus ? INCIDENT_STATUS_LABELS[event.toStatus] : null;
      const title = statusText
        ? `Incidencia ${event.publicId}: ${statusText}`
        : event.visibilityChangedTo === 'published'
          ? `Incidencia ${event.publicId} publicada en el mapa`
          : `Incidencia ${event.publicId} retirada de la vista pública`;
      const responseNote = event.informantResponse?.trim();
      const body = (
        responseNote
          ? `${title}. Respuesta: ${responseNote}`
          : `${title}. Consulta el historial actualizado en tu cuenta.`
      ).slice(0, 600);

      const inserted = await client.query(
        `INSERT INTO unimovil.notification_events (
           user_id,
           event_key,
           category,
           reason_label,
           title,
           body,
           target_type,
           target_id,
           delivery_status,
           created_at
         )
         VALUES ($1, $2, 'own_incidents', $3, $4, $5, 'incident', $6, $7, $8::timestamptz)
         ON CONFLICT (user_id, event_key) DO NOTHING`,
        [
          event.ownerId,
          eventKey,
          reasonLabel,
          title.slice(0, 200),
          body,
          event.incidentId,
          deliveryStatus,
          nowIso,
        ],
      );

      if ((inserted.rowCount ?? 0) > 0) {
        await this.pruneExcessEvents(client, event.ownerId!);
        return { emittedCount: 1 };
      }
      return { emittedCount: 0 };
    };

    if (options.client) {
      return runWithClient(options.client);
    }
    return this.database.withServerTransaction(runWithClient);
  }

  private async pruneExcessEvents(client: PoolClient, userId: string): Promise<void> {
    await client.query(
      `DELETE FROM unimovil.notification_events
       WHERE id IN (
         SELECT id
         FROM unimovil.notification_events
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC
         OFFSET $2
       )`,
      [userId, MAX_NOTIFICATION_EVENTS_PER_USER],
    );
  }
}
