import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  createManualTransitStopSchema,
  evaluateGtfsServiceValidity,
  setTransitLocalStatusSchema,
} from '@unimovil/contracts';
import type { AuthenticatedUser } from '../src/auth/auth.service';
import type { DatabaseService } from '../src/database/database.service';
import type { IncidentAuditService } from '../src/incidents/incident-audit.service';
import { validateAndStageGtfsArchive } from '../src/transit/gtfs-validator';
import { TransitImportService } from '../src/transit/transit-import.service';
import { TransitManagementService } from '../src/transit/transit-management.service';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const MANAGER_ID = '22222222-2222-4222-8222-222222222222';
const RUN_ID = '66666666-6666-4666-8666-666666666666';
const STOP_UUID = '77777777-7777-4777-8777-777777777777';
const LINE_UUID = '88888888-8888-4888-8888-888888888888';

const ADMIN: AuthenticatedUser = {
  id: ADMIN_ID,
  email: null,
  source: 'cookie',
  role: 'admin',
  accountStatus: 'active',
};

const MANAGER: AuthenticatedUser = {
  id: MANAGER_ID,
  email: null,
  source: 'cookie',
  role: 'manager',
  accountStatus: 'active',
};

function buildZip(
  files: Record<string, string>,
  options: { compress?: boolean } = {},
): Buffer {
  const localChunks: Buffer[] = [];
  const cdChunks: Buffer[] = [];
  let offset = 0;

  for (const [name, content] of Object.entries(files)) {
    const nameBuf = Buffer.from(name, 'utf8');
    const rawBuf = Buffer.from(content, 'utf8');
    const method = options.compress ? 8 : 0;
    const payload = options.compress ? deflateRawSync(rawBuf) : rawBuf;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt32LE(0, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, payload);

    const cdEntry = Buffer.alloc(46);
    cdEntry.writeUInt32LE(0x02014b50, 0);
    cdEntry.writeUInt16LE(20, 4);
    cdEntry.writeUInt16LE(20, 6);
    cdEntry.writeUInt16LE(0, 8);
    cdEntry.writeUInt16LE(method, 10);
    cdEntry.writeUInt32LE(0, 16);
    cdEntry.writeUInt32LE(payload.length, 20);
    cdEntry.writeUInt32LE(rawBuf.length, 24);
    cdEntry.writeUInt16LE(nameBuf.length, 28);
    cdEntry.writeUInt16LE(0, 30);
    cdEntry.writeUInt16LE(0, 32);
    cdEntry.writeUInt32LE(offset, 42);

    cdChunks.push(cdEntry, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const cdBuffer = Buffer.concat(cdChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Object.keys(files).length, 8);
  eocd.writeUInt16LE(Object.keys(files).length, 10);
  eocd.writeUInt32LE(cdBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, cdBuffer, eocd]);
}

function makeValidGtfsFiles(overrides: Partial<Record<string, string>> = {}) {
  const base: Record<string, string> = {
    'stops.txt': [
      'stop_id,stop_code,stop_name,stop_lat,stop_lon',
      '4514,4514,Ciudad Universitaria Enfermeria,40.4435,-3.7247',
      '1688,1688,Ciudad Universitaria,40.4445,-3.7269',
    ].join('\n'),
    'routes.txt': [
      'route_id,route_short_name,route_long_name,route_color,route_text_color',
      '044,44,Callao - Marques de Viana,0178BC,FFFFFF',
    ].join('\n'),
    'calendar.txt': [
      'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date',
      'LA,1,1,1,1,1,0,0,20261101,20271231',
    ].join('\n'),
    'trips.txt': [
      'route_id,service_id,trip_id,trip_headsign,direction_id',
      '044,LA,trip-1,Ciudad Universitaria,0',
    ].join('\n'),
    'stop_times.txt': [
      'trip_id,arrival_time,departure_time,stop_id,stop_sequence',
      'trip-1,08:00:00,08:00:00,4514,1',
      'trip-1,08:06:00,08:06:00,1688,2',
    ].join('\n'),
  };

  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) {
      delete base[key];
    } else {
      base[key] = value;
    }
  }
  return base;
}

function makeMocks(handlers: {
  runtimeQuery?: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
  txQuery?: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
}) {
  const auditSuccess: Array<Record<string, unknown>> = [];
  const auditRejected: Array<Record<string, unknown>> = [];
  const txQueries: Array<{ sql: string; params?: unknown[] }> = [];

  const database = {
    runtimeQuery: async (sql: string, params?: unknown[]) =>
      handlers.runtimeQuery ? handlers.runtimeQuery(sql, params) : { rows: [] },
    withServerTransaction: async (
      callback: (client: {
        query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
      }) => Promise<unknown>,
    ) =>
      callback({
        query: async (sql: string, params?: unknown[]) => {
          txQueries.push({ sql, params });
          return handlers.txQuery ? handlers.txQuery(sql, params) : { rows: [] };
        },
      }),
  } as unknown as DatabaseService;

  const audit = {
    recordEvent: async (entry: Record<string, unknown>) => {
      auditSuccess.push(entry);
    },
    recordRejectedAttempt: async (entry: Record<string, unknown>) => {
      auditRejected.push(entry);
    },
  } as unknown as IncidentAuditService;

  return { database, audit, auditSuccess, auditRejected, txQueries };
}

describe('Sprint 11 transit contracts, GTFS staging validator and management', () => {
  it('evaluates GTFS service dates cleanly and enforces campus/reason contracts (HU-072, HU-075)', () => {
    const refNow = new Date('2026-12-02T12:00:00Z');
    assert.equal(evaluateGtfsServiceValidity(null, null, refNow), 'unknown');
    assert.equal(evaluateGtfsServiceValidity('2026-11-01', null, refNow), 'unknown');
    assert.equal(
      evaluateGtfsServiceValidity('2026-01-01', '2026-12-01', refNow),
      'outdated',
    );
    assert.equal(
      evaluateGtfsServiceValidity('2026-11-01', '2026-12-02', refNow),
      'valid',
    );

    const outsideStop = createManualTransitStopSchema.safeParse({
      externalStopId: 'M-999',
      name: 'Parada lejana',
      reference: 'M999',
      coordinates: { latitude: 40.3, longitude: -3.5 },
    });
    assert.equal(outsideStop.success, false);

    const deactivateWithoutReason = setTransitLocalStatusSchema.safeParse({
      expectedRevision: 1,
      deactivated: true,
      reason: ' ',
    });
    assert.equal(deactivateWithoutReason.success, false);
  });

  it('rejects corrupt archives, path traversal, broken relations and out-of-campus feeds (HU-074, HU-080)', () => {
    const corrupt = validateAndStageGtfsArchive(Buffer.from('not-a-zip', 'utf8'));
    assert.equal(corrupt.blockingCount, 1);
    assert.equal(corrupt.issues[0]?.category, 'archive');
    assert.equal(corrupt.staged, null);

    const traversalZip = buildZip({ '../evil.txt': 'x' });
    const traversal = validateAndStageGtfsArchive(traversalZip);
    assert.equal(traversal.blockingCount, 1);
    assert.equal(traversal.issues[0]?.code, 'UNSAFE_ARCHIVE_PATH');

    const missingColumn = validateAndStageGtfsArchive(
      buildZip(
        makeValidGtfsFiles({
          'stops.txt': 'stop_id,stop_name,stop_lat\n4514,Cristo Rey,40.4408',
        }),
      ),
    );
    assert.ok(missingColumn.blockingCount >= 1);
    assert.ok(
      missingColumn.issues.some(
        (issue) => issue.file === 'stops.txt' && issue.field === 'stop_lon',
      ),
    );

    const duplicateStop = validateAndStageGtfsArchive(
      buildZip(
        makeValidGtfsFiles({
          'stops.txt': [
            'stop_id,stop_name,stop_lat,stop_lon',
            '4514,Cristo Rey,40.4408,-3.7179',
            '4514,Cristo Rey Duplicado,40.4409,-3.7178',
          ].join('\n'),
        }),
      ),
    );
    assert.ok(
      duplicateStop.issues.some(
        (issue) =>
          issue.category === 'duplicate_id' &&
          issue.file === 'stops.txt' &&
          issue.row === 3,
      ),
    );

    const brokenRelation = validateAndStageGtfsArchive(
      buildZip(
        makeValidGtfsFiles({
          'stop_times.txt': [
            'trip_id,arrival_time,departure_time,stop_id,stop_sequence',
            'trip-1,08:00:00,08:00:00,UNKNOWN_STOP,1',
          ].join('\n'),
        }),
      ),
    );
    assert.ok(
      brokenRelation.issues.some(
        (issue) =>
          issue.category === 'relation' &&
          issue.file === 'stop_times.txt' &&
          issue.row === 2 &&
          issue.field === 'stop_id',
      ),
    );

    const outsideCampusFeed = validateAndStageGtfsArchive(
      buildZip(
        makeValidGtfsFiles({
          'stops.txt': [
            'stop_id,stop_name,stop_lat,stop_lon',
            '9999,Centro Sol,40.4169,-3.7038',
          ].join('\n'),
          'stop_times.txt': [
            'trip_id,arrival_time,departure_time,stop_id,stop_sequence',
            'trip-1,08:00:00,08:00:00,9999,1',
          ].join('\n'),
        }),
      ),
    );
    assert.ok(
      outsideCampusFeed.issues.some((issue) => issue.category === 'empty_campus_scope'),
    );
  });

  it('stages compressed valid GTFS feeds and flags expired or undeclared service dates as explicit warnings (HU-074, HU-075, HU-080)', () => {
    const refNow = new Date('2026-12-02T12:00:00Z');
    const compressedValid = validateAndStageGtfsArchive(
      buildZip(makeValidGtfsFiles(), { compress: true }),
      refNow,
    );
    assert.equal(compressedValid.blockingCount, 0);
    assert.equal(compressedValid.validityState, 'valid');
    assert.equal(compressedValid.declaredServiceStart, '2026-11-01');
    assert.equal(compressedValid.declaredServiceEnd, '2027-12-31');
    assert.equal(compressedValid.staged?.stops.length, 2);
    assert.equal(compressedValid.staged?.lines.length, 1);

    const expiredFeed = validateAndStageGtfsArchive(
      buildZip(
        makeValidGtfsFiles({
          'calendar.txt': [
            'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date',
            'LA,1,1,1,1,1,0,0,20260101,20261130',
          ].join('\n'),
        }),
      ),
      refNow,
    );
    assert.equal(expiredFeed.blockingCount, 0);
    assert.equal(expiredFeed.validityState, 'outdated');
    assert.ok(
      expiredFeed.issues.some(
        (issue) =>
          issue.severity === 'warning' && issue.code === 'EXPIRED_SERVICE_PERIOD',
      ),
    );

    const filesWithoutCalendar = makeValidGtfsFiles({
      'calendar_dates.txt': 'service_id,date,exception_type\nLA,20261202,1',
    });
    delete filesWithoutCalendar['calendar.txt'];
    const undeclaredDates = validateAndStageGtfsArchive(
      buildZip(filesWithoutCalendar),
      refNow,
    );
    assert.equal(undeclaredDates.blockingCount, 0);
    assert.equal(undeclaredDates.validityState, 'unknown');
    assert.ok(
      undeclaredDates.issues.some(
        (issue) =>
          issue.severity === 'warning' && issue.code === 'UNDECLARED_SERVICE_PERIOD',
      ),
    );
  });

  it('keeps active snapshot untouched on blocking preview, enforces idempotency and preserves local deactivations on atomic apply (HU-074, HU-080)', async () => {
    const blockedMocks = makeMocks({
      runtimeQuery: async (sql) => {
        if (sql.includes('FROM unimovil.transit_active_snapshot')) {
          return { rows: [{ archiveSha256: 'a'.repeat(64) }] };
        }
        return { rows: [] };
      },
      txQuery: async (sql) => {
        if (sql.includes('INSERT INTO unimovil.transit_import_runs')) {
          return {
            rows: [
              {
                id: RUN_ID,
                sourceName: 'EMT Madrid',
                sourceUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
                license: 'Open Data Commons Attribution License',
                fileName: 'corrupt.zip',
                archiveSha256: 'b'.repeat(64),
                status: 'preview_blocked',
                providerUpdatedAt: null,
                declaredServiceStart: null,
                declaredServiceEnd: null,
                validityState: 'unknown',
                blockingCount: 1,
                warningCount: 0,
                issues: [
                  {
                    severity: 'blocking',
                    category: 'archive',
                    file: 'archivo.zip',
                    row: null,
                    field: null,
                    code: 'CORRUPT_ZIP',
                    message: 'El archivo ZIP está vacío o truncado.',
                  },
                ],
                diffSummary: {},
                createdBy: ADMIN_ID,
                appliedBy: null,
                createdAt: new Date().toISOString(),
                appliedAt: null,
                expiresAt: null,
                revision: 1,
              },
            ],
          };
        }
        if (sql.includes('FROM unimovil.transit_active_snapshot')) {
          return { rows: [{ archiveSha256: 'a'.repeat(64), revision: 2 }] };
        }
        if (sql.includes('FROM unimovil.transit_import_runs')) {
          return {
            rows: [
              {
                id: RUN_ID,
                sourceName: 'EMT Madrid',
                sourceUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
                license: 'Open Data Commons Attribution License',
                fileName: 'corrupt.zip',
                archiveSha256: 'b'.repeat(64),
                status: 'preview_blocked',
                blockingCount: 1,
                warningCount: 0,
                issues: [],
                diffSummary: {},
                stagedPayload: null,
                createdAt: new Date().toISOString(),
                revision: 1,
              },
            ],
          };
        }
        return { rows: [] };
      },
    });

    const importService = new TransitImportService(
      blockedMocks.database,
      blockedMocks.audit,
    );
    const preview = await importService.previewGtfsImport(ADMIN, {
      buffer: Buffer.from('corrupt', 'utf8'),
      originalname: 'corrupt.zip',
    });
    assert.equal(preview.status, 'preview_blocked');
    assert.equal(preview.activeSnapshotPreserved, true);
    assert.equal(blockedMocks.auditSuccess[0]?.action, 'fail_gtfs_import');

    await assert.rejects(
      importService.applyGtfsImport(ADMIN, RUN_ID, {}),
      ConflictException,
    );
    assert.equal(blockedMocks.auditRejected[0]?.reasonCode, 'GTFS_BLOCKING_ERRORS');

    const applyMocks = makeMocks({
      txQuery: async (sql) => {
        if (sql.includes('FROM unimovil.transit_active_snapshot')) {
          return { rows: [{ archiveSha256: 'c'.repeat(64), revision: 1 }] };
        }
        if (
          sql.includes('FROM unimovil.transit_import_runs') &&
          sql.includes('FOR UPDATE')
        ) {
          return {
            rows: [
              {
                id: RUN_ID,
                sourceName: 'EMT Madrid',
                sourceUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
                license: 'Open Data Commons Attribution License',
                fileName: 'valid.zip',
                archiveSha256: 'd'.repeat(64),
                status: 'preview_ready',
                providerUpdatedAt: '2026-12-02T04:00:00.000Z',
                declaredServiceStart: '2026-11-01',
                declaredServiceEnd: '2027-12-31',
                validityState: 'valid',
                blockingCount: 0,
                warningCount: 0,
                issues: [],
                diffSummary: {
                  stopsCreated: 1,
                  stopsUpdated: 1,
                  stopsDeactivated: 1,
                  linesCreated: 0,
                  linesUpdated: 1,
                  linesDeactivated: 0,
                },
                stagedPayload: {
                  declaredServiceStart: '2026-11-01',
                  declaredServiceEnd: '2027-12-31',
                  validityState: 'valid',
                  services: [
                    {
                      id: 'LA',
                      startDate: '20261101',
                      endDate: '20271231',
                      weekdays: [true, true, true, true, true, false, false],
                    },
                  ],
                  serviceExceptions: [],
                  stops: [
                    {
                      externalStopId: '4514',
                      name: 'Cristo Rey',
                      reference: '4514',
                      coordinates: { latitude: 40.4408, longitude: -3.7179 },
                      sourceUrl: null,
                    },
                  ],
                  lines: [
                    {
                      externalLineId: '044',
                      reference: '44',
                      name: 'Callao',
                      color: '#0178BC',
                      textColor: '#FFFFFF',
                      sourceUrl: null,
                      stopIds: ['4514'],
                      patterns: [],
                    },
                  ],
                  patternsCount: 0,
                  tripsCount: 0,
                },
                createdAt: new Date().toISOString(),
                revision: 1,
              },
            ],
          };
        }
        if (sql.includes("SET status = 'applied'")) {
          return {
            rows: [
              {
                id: RUN_ID,
                sourceName: 'EMT Madrid',
                sourceUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
                license: 'Open Data Commons Attribution License',
                fileName: 'valid.zip',
                archiveSha256: 'd'.repeat(64),
                status: 'applied',
                providerUpdatedAt: '2026-12-02T04:00:00.000Z',
                declaredServiceStart: '2026-11-01',
                declaredServiceEnd: '2027-12-31',
                validityState: 'valid',
                blockingCount: 0,
                warningCount: 0,
                issues: [],
                diffSummary: { stopsCreated: 1, stopsUpdated: 1, stopsDeactivated: 1 },
                createdAt: new Date().toISOString(),
                appliedAt: new Date().toISOString(),
                revision: 2,
              },
            ],
          };
        }
        return { rows: [] };
      },
    });

    const applied = await new TransitImportService(
      applyMocks.database,
      applyMocks.audit,
    ).applyGtfsImport(ADMIN, RUN_ID, { expectedActiveSnapshotRevision: 1 });

    assert.equal(applied.status, 'applied');
    const stopUpsertSql = applyMocks.txQueries.find((q) =>
      q.sql.includes('INSERT INTO unimovil.transit_stops'),
    )?.sql;
    assert.ok(stopUpsertSql);
    assert.equal(stopUpsertSql.includes('local_deactivated'), false);

    const missingDeactivationSql = applyMocks.txQueries.find(
      (q) =>
        q.sql.includes('UPDATE unimovil.transit_stops') &&
        q.sql.includes('source_missing_in_latest_snapshot = true'),
    )?.sql;
    assert.ok(missingDeactivationSql?.includes("source_kind = 'gtfs_emt'"));
  });

  it('blocks manual edits to GTFS records, allows local deactivation and validates manual stop references (HU-072)', async () => {
    const gtfsMocks = makeMocks({
      txQuery: async (sql) => {
        if (sql.includes('FROM unimovil.transit_stops')) {
          return {
            rows: [
              {
                id: STOP_UUID,
                externalStopId: '4514',
                sourceKind: 'gtfs_emt',
                name: 'Cristo Rey',
                reference: '4514',
                latitude: 40.4408,
                longitude: -3.7179,
                manualQualityStatus: null,
                localDeactivated: false,
                revision: 1,
              },
            ],
          };
        }
        return { rows: [] };
      },
    });

    const management = new TransitManagementService(
      gtfsMocks.database,
      gtfsMocks.audit,
    );

    await assert.rejects(
      management.updateManualStop(MANAGER, STOP_UUID, {
        expectedRevision: 1,
        name: 'Editado manualmente',
      }),
      ConflictException,
    );
    assert.equal(gtfsMocks.auditRejected[0]?.reasonCode, 'GTFS_IMMUTABLE_SOURCE');

    const lineMissingStopMocks = makeMocks({
      txQuery: async (sql) => {
        if (sql.includes('FROM unimovil.transit_stops')) {
          return { rows: [{ externalStopId: 'M-1' }] };
        }
        return { rows: [] };
      },
    });
    const lineService = new TransitManagementService(
      lineMissingStopMocks.database,
      lineMissingStopMocks.audit,
    );
    await assert.rejects(
      lineService.createManualLine(MANAGER, {
        externalLineId: 'L-MANUAL',
        reference: 'M1',
        name: 'Lanzadera provisional',
        color: '#163C6B',
        textColor: '#FFFFFF',
        manualQualityStatus: 'provisional',
        patterns: [
          {
            id: 'p1',
            directionId: '0',
            headsign: 'Rectorado',
            stopIds: ['M-1', 'M-MISSING'],
            departures: ['08:30:00'],
            serviceId: 'manual-default',
            startDate: '2026-12-01',
            endDate: '2026-12-31',
            weekdays: [true, true, true, true, true, false, false],
          },
        ],
      }),
      BadRequestException,
    );

    const localStatusMocks = makeMocks({
      txQuery: async (sql) => {
        if (sql.includes('FROM unimovil.transit_lines') && sql.includes('FOR UPDATE')) {
          return {
            rows: [
              {
                id: LINE_UUID,
                externalLineId: '044',
                sourceKind: 'gtfs_emt',
                localDeactivated: false,
                revision: 2,
              },
            ],
          };
        }
        if (sql.includes('UPDATE unimovil.transit_lines')) {
          return {
            rows: [
              {
                id: LINE_UUID,
                externalLineId: '044',
                sourceKind: 'gtfs_emt',
                reference: '44',
                name: 'Callao',
                color: '#0178BC',
                textColor: '#FFFFFF',
                sourceUrl: null,
                patterns: [],
                services: [],
                manualQualityStatus: null,
                localDeactivated: true,
                localDeactivationReason: 'Desvío temporal por obras',
                localDeactivatedAt: new Date().toISOString(),
                sourceMissingInLatestSnapshot: false,
                revision: 3,
                updatedAt: new Date().toISOString(),
              },
            ],
          };
        }
        return { rows: [] };
      },
    });

    const deactivated = await new TransitManagementService(
      localStatusMocks.database,
      localStatusMocks.audit,
    ).setLineLocalStatus(MANAGER, LINE_UUID, {
      expectedRevision: 2,
      deactivated: true,
      reason: 'Desvío temporal por obras',
    });
    assert.equal(deactivated.localDeactivated, true);
    assert.equal(deactivated.isEffectivelyActive, false);
    assert.equal(localStatusMocks.auditSuccess[0]?.action, 'set_transit_local_status');
  });

  it('handles duplicate snapshot idempotency, rollback on apply failure and separated health dates (HU-074, HU-075, HU-080)', async () => {
    const validBuffer = buildZip(makeValidGtfsFiles());
    const { createHash } = await import('node:crypto');
    const sha = createHash('sha256').update(validBuffer).digest('hex');

    const idempotentMocks = makeMocks({
      runtimeQuery: async (sql) => {
        if (sql.includes('FROM unimovil.transit_active_snapshot')) {
          return { rows: [{ archiveSha256: sha }] };
        }
        return { rows: [] };
      },
      txQuery: async (sql) => {
        if (sql.includes('INSERT INTO unimovil.transit_import_runs')) {
          return {
            rows: [
              {
                id: RUN_ID,
                sourceName: 'EMT Madrid',
                sourceUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
                license: 'Open Data Commons Attribution License',
                fileName: 'same.zip',
                archiveSha256: sha,
                status: 'noop_idempotent',
                providerUpdatedAt: null,
                declaredServiceStart: '2026-11-01',
                declaredServiceEnd: '2027-12-31',
                validityState: 'valid',
                blockingCount: 0,
                warningCount: 1,
                issues: [],
                diffSummary: {
                  stopsCreated: 0,
                  stopsUpdated: 0,
                  stopsDeactivated: 0,
                  unchangedSkipped: 3,
                },
                createdAt: new Date().toISOString(),
                revision: 1,
              },
            ],
          };
        }
        return { rows: [] };
      },
    });
    const idemPreview = await new TransitImportService(
      idempotentMocks.database,
      idempotentMocks.audit,
    ).previewGtfsImport(ADMIN, { buffer: validBuffer, originalname: 'same.zip' });
    assert.equal(idemPreview.status, 'noop_idempotent');
    assert.equal(idemPreview.isDuplicateOfActiveSnapshot, true);

    const failureMocks = makeMocks({
      txQuery: async (sql) => {
        if (sql.includes('FROM unimovil.transit_active_snapshot')) {
          return { rows: [{ archiveSha256: 'a'.repeat(64), revision: 1 }] };
        }
        if (
          sql.includes('FROM unimovil.transit_import_runs') &&
          sql.includes('FOR UPDATE')
        ) {
          return {
            rows: [
              {
                id: RUN_ID,
                sourceName: 'EMT Madrid',
                sourceUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
                license: 'Open Data Commons Attribution License',
                fileName: 'broken-tx.zip',
                archiveSha256: 'e'.repeat(64),
                status: 'preview_ready',
                blockingCount: 0,
                warningCount: 0,
                issues: [],
                diffSummary: {},
                stagedPayload: {
                  declaredServiceStart: '2026-11-01',
                  declaredServiceEnd: '2027-12-31',
                  validityState: 'valid',
                  services: [],
                  serviceExceptions: [],
                  stops: [
                    {
                      externalStopId: '4514',
                      name: 'Cristo Rey',
                      reference: '4514',
                      coordinates: { latitude: 40.4408, longitude: -3.7179 },
                      sourceUrl: null,
                    },
                  ],
                  lines: [],
                  patternsCount: 0,
                  tripsCount: 0,
                },
                createdAt: new Date().toISOString(),
                revision: 1,
              },
            ],
          };
        }
        if (sql.includes('INSERT INTO unimovil.transit_stops')) {
          throw new Error('Simulated DB constraint abort');
        }
        return { rows: [] };
      },
    });

    await assert.rejects(
      new TransitImportService(
        failureMocks.database,
        failureMocks.audit,
      ).applyGtfsImport(ADMIN, RUN_ID, {}),
      ConflictException,
    );
    assert.equal(failureMocks.auditSuccess[0]?.action, 'fail_gtfs_import');

    const healthService = new TransitManagementService(
      makeMocks({
        runtimeQuery: async (sql) => {
          if (sql.includes('FROM unimovil.transit_active_snapshot')) {
            return {
              rows: [
                {
                  singletonKey: 'emt_gtfs',
                  activeImportRunId: RUN_ID,
                  archiveSha256: sha,
                  sourceName: 'EMT Madrid',
                  sourceUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
                  license: 'Open Data Commons Attribution License',
                  licenseUrl: 'https://opendatacommons.org/licenses/by/1-0/',
                  providerUpdatedAt: '2026-11-25T04:01:25.000Z',
                  lastImportedAt: '2026-12-02T10:00:00.000Z',
                  lastCheckedAt: '2026-12-02T12:00:00.000Z',
                  declaredServiceStart: '2026-11-01',
                  declaredServiceEnd: '2027-12-31',
                  revision: 3,
                },
              ],
            };
          }
          if (sql.includes('FROM unimovil.transit_import_runs')) {
            return {
              rows: [
                {
                  id: '99999999-9999-4999-8999-999999999999',
                  status: 'preview_blocked',
                  createdAt: '2026-12-02T13:00:00.000Z',
                  issues: [
                    {
                      severity: 'blocking',
                      category: 'archive',
                      file: 'archivo.zip',
                      row: null,
                      field: null,
                      code: 'CORRUPT_ZIP',
                      message: 'ZIP inválido',
                    },
                  ],
                },
              ],
            };
          }
          return {
            rows: [
              {
                manualStops: 1,
                gtfsStops: 65,
                manualLines: 0,
                gtfsLines: 25,
                locallyDeactivatedStops: 2,
                locallyDeactivatedLines: 0,
              },
            ],
          };
        },
      }).database,
      makeMocks({}).audit,
    );

    const health = await healthService.getSourceHealth();
    assert.equal(health.providerUpdatedAt, '2026-11-25T04:01:25.000Z');
    assert.equal(health.lastImportedAt, '2026-12-02T10:00:00.000Z');
    assert.equal(health.lastCheckedAt, '2026-12-02T12:00:00.000Z');
    assert.equal(health.declaredServiceStart, '2026-11-01');
    assert.equal(health.declaredServiceEnd, '2027-12-31');
    assert.equal(health.validityState, 'valid');
    assert.equal(health.hasPendingRetry, true);
    assert.equal(health.lastBlockingIssues.length, 1);
  });

  it('aligns public pattern shapeDistances and trip stop times when stops are locally deactivated (HU-072.5)', async () => {
    const publicService = new TransitManagementService(
      makeMocks({
        runtimeQuery: async (sql) => {
          if (sql.includes('FROM unimovil.transit_active_snapshot')) {
            return {
              rows: [
                {
                  singletonKey: 'emt_gtfs',
                  activeImportRunId: RUN_ID,
                  archiveSha256: 'a'.repeat(64),
                  sourceName: 'EMT Madrid',
                  sourceUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
                  license: 'Open Data Commons Attribution License',
                  licenseUrl: 'https://opendatacommons.org/licenses/by/1-0/',
                  providerUpdatedAt: '2026-11-25T04:01:25.000Z',
                  lastImportedAt: '2026-12-02T10:00:00.000Z',
                  lastCheckedAt: '2026-12-02T12:00:00.000Z',
                  declaredServiceStart: '2026-11-01',
                  declaredServiceEnd: '2027-12-31',
                  revision: 2,
                },
              ],
            };
          }
          if (sql.includes('FROM unimovil.public_transit_stops')) {
            return {
              rows: [
                {
                  id: '4514',
                  sourceKind: 'gtfs_emt',
                  name: 'Cristo Rey',
                  reference: '4514',
                  latitude: 40.4408,
                  longitude: -3.7179,
                  sourceUrl: '',
                  manualQualityStatus: null,
                },
                {
                  id: '1689',
                  sourceKind: 'gtfs_emt',
                  name: 'Paraninfo',
                  reference: '1689',
                  latitude: 40.448,
                  longitude: -3.729,
                  sourceUrl: '',
                  manualQualityStatus: null,
                },
              ],
            };
          }
          if (sql.includes('FROM unimovil.public_transit_lines')) {
            return {
              rows: [
                {
                  id: 'gtfs-route-082',
                  sourceKind: 'gtfs_emt',
                  reference: '82',
                  name: 'Moncloa - Pitis',
                  sourceUrl: 'https://www.emtmadrid.es',
                  color: '#0178BC',
                  textColor: '#FFFFFF',
                  manualQualityStatus: null,
                  patterns: [
                    {
                      id: '082-1',
                      directionId: '0',
                      headsign: 'Pitis',
                      stopIds: ['4514', 'DEACTIVATED_STOP', '1689'],
                      shapeDistances: [0, 450, 920],
                      shapes: [],
                      trips: [
                        {
                          serviceId: 'LA',
                          arrivals: [28800, 29100, 29460],
                          departures: [28800, 29130, 29460],
                        },
                      ],
                    },
                  ],
                  services: [
                    {
                      id: 'LA',
                      startDate: '20261101',
                      endDate: '20271231',
                      weekdays: [true, true, true, true, true, false, false],
                    },
                  ],
                  serviceExceptions: [],
                },
                {
                  id: 'manual-line-empty',
                  sourceKind: 'manual',
                  reference: 'M0',
                  name: 'Línea con paradas desactivadas',
                  sourceUrl: null,
                  color: '#D52B1E',
                  textColor: '#FFFFFF',
                  manualQualityStatus: 'provisional',
                  patterns: [
                    {
                      id: 'm0-1',
                      directionId: '0',
                      headsign: 'Norte',
                      stopIds: ['DEACTIVATED_STOP'],
                      shapeDistances: [null],
                      shapes: [],
                      trips: [],
                    },
                  ],
                  services: [],
                  serviceExceptions: [],
                },
              ],
            };
          }
          return { rows: [] };
        },
      }).database,
      makeMocks({}).audit,
    );

    const dataset = await publicService.getPublicTransitDataset();
    assert.equal(dataset.lines.length, 1);
    assert.equal(dataset.lines[0]?.id, 'gtfs-route-082');
    assert.deepEqual(dataset.lines[0]?.stopIds, ['4514', '1689']);
    const pattern = dataset.lines[0]?.patterns[0];
    assert.deepEqual(pattern?.stopIds, ['4514', '1689']);
    assert.deepEqual(pattern?.shapeDistances, [0, 920]);
    assert.deepEqual(pattern?.trips[0]?.arrivals, [28800, 29460]);
    assert.deepEqual(pattern?.trips[0]?.departures, [28800, 29460]);
  });
});
