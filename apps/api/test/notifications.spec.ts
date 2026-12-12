import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NotFoundException } from '@nestjs/common';
import type { DatabaseService } from '../src/database/database.service';
import { NotificationsService } from '../src/account/notifications.service';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const NOTIFICATION_ID = '22222222-2222-4222-8222-222222222222';

function makeService(handler: (sql: string, values: readonly unknown[]) => unknown) {
  const calls: Array<{ sql: string; values: readonly unknown[] }> = [];
  const database = {
    withRole: async (
      role: string,
      userId: string,
      operation: (client: {
        query: (sql: string, values?: readonly unknown[]) => unknown;
      }) => unknown,
    ) => {
      assert.equal(role, 'authenticated');
      assert.equal(userId, USER_ID);
      return operation({
        query: (sql, values = []) => {
          calls.push({ sql, values });
          return handler(sql, values);
        },
      });
    },
  } as unknown as DatabaseService;
  return { service: new NotificationsService(database), calls };
}

describe('NotificationsService privacy and event idempotency', () => {
  it('lists only the authenticated owner’s newest 100 inbox entries', async () => {
    const { service, calls } = makeService(async (sql) => ({
      rows: sql.includes('SELECT id')
        ? [
            {
              id: NOTIFICATION_ID,
              category: 'general',
              eventType: 'notice_published',
              resourceType: 'notice',
              resourceId: 'notice-campus-1',
              createdAt: new Date('2026-12-12T10:00:00.000Z'),
              readAt: null,
            },
          ]
        : [],
    }));

    const items = await service.listForUser(USER_ID);

    assert.equal(items.length, 1);
    assert.equal(items[0]?.resourceId, 'notice-campus-1');
    assert.equal(calls[0]?.values[0], USER_ID);
    assert.match(calls[0]?.sql ?? '', /WHERE user_id = \$1/);
    assert.match(calls[0]?.sql ?? '', /LIMIT 100/);
  });

  it('marks a notification read only for its owner and is idempotent', async () => {
    const { service, calls } = makeService(async (sql) => ({
      rows: sql.startsWith('UPDATE')
        ? [
            {
              id: NOTIFICATION_ID,
              category: 'own_incidents',
              eventType: 'incident_status_changed',
              resourceType: 'incident',
              resourceId: 'incident-public-1',
              createdAt: new Date('2026-12-12T10:00:00.000Z'),
              readAt: new Date('2026-12-12T10:01:00.000Z'),
            },
          ]
        : [],
    }));

    const item = await service.markRead(USER_ID, NOTIFICATION_ID);

    assert.equal(item.readAt, '2026-12-12T10:01:00.000Z');
    assert.match(calls[0]?.sql ?? '', /WHERE id = \$1 AND user_id = \$2/);
    assert.deepEqual(calls[0]?.values, [NOTIFICATION_ID, USER_ID]);
  });

  it('does not disclose a notification that belongs to another account', async () => {
    const { service } = makeService(async () => ({ rows: [] }));

    await assert.rejects(service.markRead(USER_ID, NOTIFICATION_ID), NotFoundException);
  });

  it('rejects malformed notification identifiers before querying the database', async () => {
    const { service, calls } = makeService(async () => ({ rows: [] }));

    await assert.rejects(service.markRead(USER_ID, 'not-a-uuid'), NotFoundException);
    assert.equal(calls.length, 0);
  });

  it('creates notice inbox entries for enabled general or matching favorite categories without duplicates', async () => {
    const calls: Array<{ sql: string; values: readonly unknown[] }> = [];
    const database = {} as DatabaseService;
    const service = new NotificationsService(database);
    const client = {
      query: async (sql: string, values: readonly unknown[] = []) => {
        calls.push({ sql, values });
        return {
          rowCount: 1,
          rows: sql.includes('INSERT INTO unimovil.personal_notifications')
            ? [{ user_id: USER_ID }]
            : [],
        };
      },
    } as never;

    await service.recordPublishedNotice(client, {
      id: 'notice-internal-id',
      publicId: 'notice-campus-1',
      placeId: 'place-library',
      transitLine: '44',
    });

    assert.match(calls[0]?.sql ?? '', /notify_general_alerts/);
    assert.match(calls[0]?.sql ?? '', /notify_favorites/);
    assert.match(calls[0]?.sql ?? '', /FROM unimovil\.favorites/);
    assert.match(calls[0]?.sql ?? '', /eligible_users/);
    assert.doesNotMatch(calls[0]?.sql ?? '', /auth\.users/);
    assert.match(calls[0]?.sql ?? '', /ON CONFLICT \(user_id, event_key\) DO NOTHING/);
    assert.match(calls[1]?.sql ?? '', /LIMIT \$2/);
    assert.deepEqual(calls[1]?.values, [[USER_ID], 100]);
    assert.deepEqual(calls[0]?.values, [
      'notice-internal-id',
      'place-library',
      '44',
      'notice-campus-1',
    ]);
  });

  it('stores own incident status changes only when the owner has not opted out', async () => {
    const calls: Array<{ sql: string; values: readonly unknown[] }> = [];
    const service = new NotificationsService({} as DatabaseService);
    const client = {
      query: async (sql: string, values: readonly unknown[] = []) => {
        calls.push({ sql, values });
        return {
          rowCount: 1,
          rows: sql.startsWith('INSERT') ? [{ user_id: USER_ID }] : [],
        };
      },
    } as never;

    await service.recordOwnIncidentStatusChange(client, {
      id: 'incident-internal-id',
      ownerId: USER_ID,
      publicId: 'incident-public-1',
      revision: 3,
    });
    await service.recordOwnIncidentStatusChange(client, {
      id: 'incident-anonymous',
      ownerId: null,
      publicId: 'incident-public-2',
      revision: 3,
    });

    assert.equal(calls.length, 2);
    assert.match(calls[0]?.sql ?? '', /notify_own_incidents/);
    assert.match(calls[0]?.sql ?? '', /FROM unimovil\.user_preferences/);
    assert.doesNotMatch(calls[0]?.sql ?? '', /auth\.users/);
    assert.match(calls[0]?.sql ?? '', /ON CONFLICT \(user_id, event_key\) DO NOTHING/);
    assert.deepEqual(calls[0]?.values, [
      USER_ID,
      'incident-internal-id',
      3,
      'incident-public-1',
    ]);
    assert.deepEqual(calls[1]?.values, [[USER_ID], 100]);
  });
});
