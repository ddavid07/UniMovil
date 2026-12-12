import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../src/auth/auth.service';
import type { DatabaseService } from '../src/database/database.service';
import type { IncidentAuditService } from '../src/incidents/incident-audit.service';
import { NoticesService } from '../src/notices/notices.service';

const NOTICE_ID = '55555555-5555-4555-8555-555555555555';
const MANAGER_ID = '22222222-2222-4222-8222-222222222222';

const MANAGER_ACTOR: AuthenticatedUser = {
  id: MANAGER_ID,
  email: null,
  source: 'cookie',
  role: 'manager',
};

function makeAdminRow(overrides: Record<string, unknown> = {}) {
  return {
    id: NOTICE_ID,
    publicId: 'notice-demo123',
    title: 'Obras en acera de Farmacia',
    summary: 'Paso estrecho señalizado en el acceso sur.',
    body: 'Se habilita paso alternativo junto a la entrada lateral.',
    category: 'closure',
    priority: 'high',
    status: 'draft',
    affectedZone: 'Facultad de Farmacia',
    placeId: 'place-farmacia',
    transitLine: null,
    latitude: 40.4486,
    longitude: -3.7262,
    sourceName: 'Coordinación de Campus',
    sourceReference: 'ref-001',
    isRestriction: true,
    affectsRouting: false,
    routeImpactNote: null,
    startsAt: '2026-11-28T08:00:00.000Z',
    expiresAt: '2026-12-05T18:00:00.000Z',
    createdBy: MANAGER_ID,
    updatedBy: MANAGER_ID,
    publishedBy: null,
    publishedAt: null,
    withdrawnBy: null,
    withdrawnAt: null,
    withdrawalReason: null,
    revision: 1,
    createdAt: '2026-11-28T07:50:00.000Z',
    updatedAt: '2026-11-28T07:50:00.000Z',
    ...overrides,
  };
}

function makeService(handlers: {
  runtimeQuery?: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
  txQuery?: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
}) {
  const auditSuccess: unknown[] = [];
  const auditRejected: unknown[] = [];
  const recordedNotices: Array<{ client: unknown; notice: unknown }> = [];

  const database = {
    runtimeQuery: async (sql: string, params?: unknown[]) =>
      handlers.runtimeQuery ? handlers.runtimeQuery(sql, params) : { rows: [] },
    withServerTransaction: async (
      callback: (client: {
        query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
      }) => Promise<unknown>,
    ) =>
      callback({
        query: async (sql: string, params?: unknown[]) =>
          handlers.txQuery ? handlers.txQuery(sql, params) : { rows: [] },
      }),
  } as unknown as DatabaseService;

  const audit = {
    recordEvent: async (entry: unknown) => {
      auditSuccess.push(entry);
    },
    recordRejectedAttempt: async (entry: unknown) => {
      auditRejected.push(entry);
    },
  } as unknown as IncidentAuditService;

  return {
    service: new NoticesService(database, audit, {
      recordPublishedNotice: async (client: unknown, notice: unknown) => {
        recordedNotices.push({ client, notice });
      },
    } as never),
    auditSuccess,
    auditRejected,
    recordedNotices,
  };
}

describe('NoticesService lifecycle and public filtering (HU-016, HU-057..059)', () => {
  it('queries the active public view and sorts notices by priority then updatedAt', async () => {
    let executedSql = '';
    const { service } = makeService({
      runtimeQuery: async (sql) => {
        executedSql = sql;
        return {
          rows: [
            {
              publicId: 'n-low',
              title: 'Evento informativo',
              summary: 'Charla abierta.',
              body: 'Detalle',
              category: 'event',
              priority: 'low',
              affectedZone: 'Paraninfo',
              placeId: null,
              transitLine: null,
              latitude: null,
              longitude: null,
              startsAt: '2026-11-28T08:00:00.000Z',
              expiresAt: null,
              updatedAt: '2026-11-28T11:30:00.000Z',
              sourceName: 'UCM',
              isRestriction: false,
              affectsRouting: false,
              routeImpactNote: null,
            },
            {
              publicId: 'n-high',
              title: 'Cierre de ascensor',
              summary: 'Ascensor fuera de servicio.',
              body: 'Detalle',
              category: 'accessibility',
              priority: 'high',
              affectedZone: 'Aulario',
              placeId: 'place-aulario',
              transitLine: null,
              latitude: '40.44860',
              longitude: '-3.72620',
              startsAt: '2026-11-28T08:00:00.000Z',
              expiresAt: '2026-12-01T18:00:00.000Z',
              updatedAt: '2026-11-28T09:00:00.000Z',
              sourceName: 'Gerencia',
              isRestriction: true,
              affectsRouting: false,
              routeImpactNote: null,
            },
          ],
        };
      },
    });

    const result = await service.listPublic({ category: 'accessibility' });
    assert.ok(executedSql.includes('FROM unimovil.public_notices'));
    assert.deepEqual(
      result.items.map((item) => item.publicId),
      ['n-high', 'n-low'],
    );
    assert.deepEqual(result.items[1]?.coordinates, null);
    assert.deepEqual(result.items[0]?.coordinates, {
      latitude: 40.4486,
      longitude: -3.7262,
    });
  });

  it('rejects unknown or expired public notices cleanly', async () => {
    const { service } = makeService({
      runtimeQuery: async () => ({ rows: [] }),
    });
    await assert.rejects(service.getPublicById('notice-expired'), NotFoundException);
  });

  it('audits notice content, location, source reference, and routing note edits without storing their values', async () => {
    const { service, auditSuccess } = makeService({
      txQuery: async (sql) => {
        if (sql.includes('FOR UPDATE')) return { rows: [makeAdminRow()] };
        if (sql.startsWith('UPDATE unimovil.notices')) return { rows: [] };
        return { rows: [makeAdminRow({ revision: 2 })] };
      },
    });

    await service.updateNotice(MANAGER_ACTOR, NOTICE_ID, {
      expectedRevision: 1,
      title: 'Texto nuevo no almacenado en auditoría',
      placeId: 'place-new',
      sourceReference: 'reference-new',
      routeImpactNote: 'Instrucción privada del cambio',
    });

    const changes = (auditSuccess[0] as { changes: Record<string, unknown> }).changes;
    assert.deepEqual(changes.contentChanged, { before: false, after: true });
    assert.deepEqual(changes.locationChanged, { before: false, after: true });
    assert.deepEqual(changes.sourceReferenceChanged, { before: false, after: true });
    assert.deepEqual(changes.routeImpactChanged, { before: false, after: true });
    assert.equal(JSON.stringify(changes).includes('Texto nuevo'), false);
    assert.equal(JSON.stringify(changes).includes('reference-new'), false);
    assert.equal(JSON.stringify(changes).includes('Instrucción privada'), false);
  });

  it('creates a draft notice and records a create_notice audit event', async () => {
    const { service, auditSuccess } = makeService({
      txQuery: async (sql) => {
        if (sql.startsWith('INSERT INTO unimovil.notices')) {
          return { rows: [{ id: NOTICE_ID }] };
        }
        return { rows: [makeAdminRow()] };
      },
    });

    const created = await service.createNotice(MANAGER_ACTOR, {
      title: 'Obras en acera de Farmacia',
      summary: 'Paso estrecho señalizado en el acceso sur.',
      body: 'Se habilita paso alternativo junto a la entrada lateral.',
      category: 'closure',
      priority: 'high',
      affectedZone: 'Facultad de Farmacia',
      placeId: 'place-farmacia',
      coordinates: { latitude: 40.4486, longitude: -3.7262 },
      sourceName: 'Coordinación de Campus',
      sourceReference: 'ref-001',
      startsAt: '2026-11-28T08:00:00.000Z',
      expiresAt: '2026-12-05T18:00:00.000Z',
      isRestriction: true,
      affectsRouting: false,
      routeImpactNote: null,
    });

    assert.equal(created.status, 'draft');
    assert.equal(created.effectiveState, 'draft');
    assert.equal(auditSuccess.length, 1);
    assert.equal((auditSuccess[0] as { action: string }).action, 'create_notice');
  });

  it('detects optimistic concurrency conflict and records rejected audit', async () => {
    const { service, auditRejected } = makeService({
      txQuery: async () => ({ rows: [makeAdminRow({ revision: 3 })] }),
    });

    await assert.rejects(
      service.publishNotice(MANAGER_ACTOR, NOTICE_ID, { expectedRevision: 1 }),
      ConflictException,
    );
    assert.equal(auditRejected.length, 1);
    assert.equal(
      (auditRejected[0] as { reasonCode: string }).reasonCode,
      'CONFLICT_REVISION',
    );
  });

  it('records a relevant notification in the notice publication transaction', async () => {
    const transactionQueries: string[] = [];
    const { service, recordedNotices } = makeService({
      txQuery: async (sql) => {
        transactionQueries.push(sql);
        return { rows: [makeAdminRow()] };
      },
    });

    await service.publishNotice(MANAGER_ACTOR, NOTICE_ID, {
      expectedRevision: 1,
      startsAt: '2026-12-13T08:00:00.000Z',
      expiresAt: '2026-12-14T18:00:00.000Z',
    });

    assert.equal(recordedNotices.length, 1);
    assert.deepEqual(recordedNotices[0]?.notice, {
      id: NOTICE_ID,
      publicId: 'notice-demo123',
      placeId: 'place-farmacia',
      transitLine: null,
    });
    assert.equal(recordedNotices[0]?.client !== undefined, true);
    assert.ok(transactionQueries.some((sql) => sql.includes("status = 'published'")));
  });

  it('blocks modifications and republication once a notice is withdrawn', async () => {
    const { service, auditRejected } = makeService({
      txQuery: async () => ({
        rows: [
          makeAdminRow({
            status: 'withdrawn',
            withdrawnAt: '2026-11-28T10:00:00.000Z',
            withdrawalReason: 'Obra finalizada',
            revision: 2,
          }),
        ],
      }),
    });

    await assert.rejects(
      service.updateNotice(MANAGER_ACTOR, NOTICE_ID, {
        expectedRevision: 2,
        title: 'Intento tras retirada',
      }),
      ConflictException,
    );
    assert.equal(
      (auditRejected[0] as { reasonCode: string }).reasonCode,
      'ALREADY_WITHDRAWN',
    );
  });

  it('rejects merged updates that produce an invalid validity window', async () => {
    const { service, auditRejected } = makeService({
      txQuery: async () => ({
        rows: [
          makeAdminRow({
            startsAt: '2026-11-28T10:00:00.000Z',
            expiresAt: '2026-11-30T10:00:00.000Z',
            revision: 1,
          }),
        ],
      }),
    });

    await assert.rejects(
      service.updateNotice(MANAGER_ACTOR, NOTICE_ID, {
        expectedRevision: 1,
        expiresAt: '2026-11-28T09:00:00.000Z',
      }),
      BadRequestException,
    );
    assert.equal(
      (auditRejected[0] as { reasonCode: string }).reasonCode,
      'INVALID_VALIDITY_WINDOW',
    );
  });

  it('withdraws a published notice and logs withdraw_notice audit event', async () => {
    let callCount = 0;
    const { service, auditSuccess } = makeService({
      txQuery: async (sql) => {
        callCount += 1;
        if (sql.includes('FOR UPDATE')) {
          return { rows: [makeAdminRow({ status: 'published', revision: 2 })] };
        }
        if (sql.startsWith('UPDATE unimovil.notices')) {
          return { rows: [] };
        }
        return {
          rows: [
            makeAdminRow({
              status: 'withdrawn',
              withdrawnBy: MANAGER_ID,
              withdrawnAt: '2026-11-28T12:00:00.000Z',
              withdrawalReason: 'Obra finalizada antes de lo previsto',
              revision: 3,
            }),
          ],
        };
      },
    });

    const updated = await service.withdrawNotice(MANAGER_ACTOR, NOTICE_ID, {
      expectedRevision: 2,
      reason: 'Obra finalizada antes de lo previsto',
    });

    assert.ok(callCount >= 2);
    assert.equal(updated.status, 'withdrawn');
    assert.equal(updated.effectiveState, 'withdrawn');
    assert.equal(updated.revision, 3);
    assert.equal(auditSuccess.length, 1);
    assert.equal((auditSuccess[0] as { action: string }).action, 'withdraw_notice');
  });
});
