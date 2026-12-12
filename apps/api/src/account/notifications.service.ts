import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { PersonalNotification } from '@unimovil/contracts';
import { DatabaseService } from '../database/database.service';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_NOTIFICATION_INBOX_ENTRIES = 100;

interface NotificationRow {
  id: string;
  category: PersonalNotification['category'];
  eventType: PersonalNotification['eventType'];
  resourceType: PersonalNotification['resourceType'];
  resourceId: string;
  createdAt: Date | string;
  readAt: Date | string | null;
}

function mapNotification(row: NotificationRow): PersonalNotification {
  return {
    id: row.id,
    category: row.category,
    eventType: row.eventType,
    resourceType: row.resourceType,
    resourceId: row.resourceId,
    createdAt:
      row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    readAt:
      row.readAt instanceof Date ? row.readAt.toISOString() : (row.readAt ?? null),
  };
}

@Injectable()
export class NotificationsService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async listForUser(userId: string): Promise<PersonalNotification[]> {
    return this.database.withRole('authenticated', userId, async (client) => {
      const result = await client.query<NotificationRow>(
        `SELECT id,
                category,
                event_type AS "eventType",
                resource_type AS "resourceType",
                resource_id AS "resourceId",
                created_at AS "createdAt",
                read_at AS "readAt"
         FROM unimovil.personal_notifications
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT 100`,
        [userId],
      );
      return result.rows.map(mapNotification);
    });
  }

  async markRead(
    userId: string,
    notificationId: string,
  ): Promise<PersonalNotification> {
    this.assertUuid(notificationId);
    return this.database.withRole('authenticated', userId, async (client) => {
      const result = await client.query<NotificationRow>(
        `UPDATE unimovil.personal_notifications
         SET read_at = COALESCE(read_at, now())
         WHERE id = $1 AND user_id = $2
         RETURNING id,
                   category,
                   event_type AS "eventType",
                   resource_type AS "resourceType",
                   resource_id AS "resourceId",
                   created_at AS "createdAt",
                   read_at AS "readAt"`,
        [notificationId, userId],
      );
      const row = result.rows[0];
      if (!row) throw new NotFoundException('No se encontró el aviso personal.');
      return mapNotification(row);
    });
  }

  async deleteForUser(userId: string, notificationId: string): Promise<void> {
    this.assertUuid(notificationId);
    await this.database.withRole('authenticated', userId, async (client) => {
      const result = await client.query(
        `DELETE FROM unimovil.personal_notifications
         WHERE id = $1 AND user_id = $2`,
        [notificationId, userId],
      );
      if (result.rowCount !== 1) {
        throw new NotFoundException('No se encontró el aviso personal.');
      }
    });
  }

  async clearForUser(userId: string): Promise<void> {
    await this.database.withRole('authenticated', userId, async (client) => {
      await client.query(
        'DELETE FROM unimovil.personal_notifications WHERE user_id = $1',
        [userId],
      );
    });
  }

  async recordPublishedNotice(
    client: PoolClient,
    notice: {
      id: string;
      publicId: string;
      placeId: string | null;
      transitLine: string | null;
    },
  ): Promise<void> {
    const result = await client.query<{ user_id: string }>(
      `WITH eligible_users AS (
         SELECT preferences.user_id
         FROM unimovil.user_preferences preferences
         WHERE COALESCE(preferences.notify_general_alerts, false)
            OR (COALESCE(preferences.notify_favorites, true)
              AND EXISTS (
                SELECT 1
                FROM unimovil.favorites favorite
                WHERE favorite.user_id = preferences.user_id
                  AND (($2::text IS NOT NULL
                        AND favorite.resource_type = 'place'
                        AND favorite.resource_id = $2)
                    OR ($3::text IS NOT NULL
                        AND favorite.resource_type = 'transit-line'
                        AND favorite.resource_id = $3))
              ))
         UNION
         SELECT favorite.user_id
         FROM unimovil.favorites favorite
         LEFT JOIN unimovil.user_preferences preferences
           ON preferences.user_id = favorite.user_id
         WHERE COALESCE(preferences.notify_favorites, true)
           AND (($2::text IS NOT NULL
                 AND favorite.resource_type = 'place'
                 AND favorite.resource_id = $2)
             OR ($3::text IS NOT NULL
                 AND favorite.resource_type = 'transit-line'
                 AND favorite.resource_id = $3))
       )
       INSERT INTO unimovil.personal_notifications
         (user_id, event_key, category, event_type, resource_type, resource_id)
       SELECT eligible.user_id,
              'notice-published:' || $1::text,
              CASE
                WHEN COALESCE(preferences.notify_favorites, true)
                  AND EXISTS (
                    SELECT 1
                    FROM unimovil.favorites favorite
                    WHERE favorite.user_id = eligible.user_id
                      AND (($2::text IS NOT NULL
                            AND favorite.resource_type = 'place'
                            AND favorite.resource_id = $2)
                        OR ($3::text IS NOT NULL
                            AND favorite.resource_type = 'transit-line'
                            AND favorite.resource_id = $3))
                  )
                THEN 'favorites'
                ELSE 'general'
              END,
              'notice_published',
              'notice',
              $4
       FROM eligible_users eligible
       LEFT JOIN unimovil.user_preferences preferences
         ON preferences.user_id = eligible.user_id
       ON CONFLICT (user_id, event_key) DO NOTHING
       RETURNING user_id`,
      [notice.id, notice.placeId, notice.transitLine, notice.publicId],
    );
    await this.pruneInbox(
      client,
      result.rows.map((row) => row.user_id),
    );
  }

  async recordOwnIncidentStatusChange(
    client: PoolClient,
    incident: {
      id: string;
      ownerId: string | null;
      publicId: string;
      revision: number;
    },
  ): Promise<void> {
    if (!incident.ownerId) return;
    const result = await client.query<{ user_id: string }>(
      `INSERT INTO unimovil.personal_notifications
         (user_id, event_key, category, event_type, resource_type, resource_id)
       SELECT $1::uuid,
              'incident-status:' || $2::text || ':' || $3::text,
              'own_incidents',
              'incident_status_changed',
              'incident',
              $4
       WHERE COALESCE(
         (SELECT preferences.notify_own_incidents
          FROM unimovil.user_preferences preferences
          WHERE preferences.user_id = $1),
         true
       )
       ON CONFLICT (user_id, event_key) DO NOTHING
       RETURNING user_id`,
      [incident.ownerId, incident.id, incident.revision, incident.publicId],
    );
    await this.pruneInbox(
      client,
      result.rows.map((row) => row.user_id),
    );
  }

  private async pruneInbox(
    client: PoolClient,
    userIds: readonly string[],
  ): Promise<void> {
    const uniqueUserIds = [...new Set(userIds)];
    if (uniqueUserIds.length === 0) return;

    await client.query(
      `DELETE FROM unimovil.personal_notifications AS stale
       WHERE stale.user_id = ANY($1::uuid[])
         AND stale.id NOT IN (
           SELECT current.id
           FROM unimovil.personal_notifications AS current
           WHERE current.user_id = stale.user_id
           ORDER BY current.created_at DESC, current.id DESC
           LIMIT $2
         )`,
      [uniqueUserIds, MAX_NOTIFICATION_INBOX_ENTRIES],
    );
  }

  private assertUuid(value: string): void {
    if (!UUID_PATTERN.test(value)) {
      throw new NotFoundException('No se encontró el aviso personal.');
    }
  }
}
