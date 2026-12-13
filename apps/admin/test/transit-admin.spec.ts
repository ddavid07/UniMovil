import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  TransitImportRunSummary,
  TransitSourceHealthSummary,
} from '@unimovil/contracts';
import { AdminApiError, adminApiClient } from '../src/api/admin-client';
import {
  buildManualLineCreatePayload,
  buildManualStopCreatePayload,
  createEmptyLineDraft,
  createEmptyStopDraft,
  evaluateGtfsConfirmControl,
  formatTransitHealthDates,
  isGtfsImmutableRecord,
  validateManualLineDraft,
  validateManualStopDraft,
} from '../src/domain/transit-admin';

function makePreviewRun(
  overrides: Partial<TransitImportRunSummary> = {},
): TransitImportRunSummary {
  return {
    id: 'run-1',
    sourceName: 'EMT Madrid',
    sourceUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
    license: 'Open Data Commons Attribution License',
    fileName: 'gtfs_emt.zip',
    archiveSha256: 'a'.repeat(64),
    status: 'preview_ready',
    providerUpdatedAt: '2026-12-02T04:01:25.000Z',
    declaredServiceStart: '2026-11-24',
    declaredServiceEnd: '2027-12-31',
    validityState: 'valid',
    isDuplicateOfActiveSnapshot: false,
    activeSnapshotPreserved: true,
    blockingCount: 0,
    warningCount: 0,
    issues: [],
    diff: {
      stopsCreated: 2,
      stopsUpdated: 63,
      stopsDeactivated: 1,
      linesCreated: 0,
      linesUpdated: 25,
      linesDeactivated: 0,
      servicesCount: 5,
      exceptionsCount: 10,
      patternsCount: 40,
      tripsCount: 400,
      unchangedSkipped: 0,
    },
    createdBy: 'admin-1',
    appliedBy: null,
    createdAt: '2026-12-02T10:00:00.000Z',
    appliedAt: null,
    expiresAt: '2026-12-03T10:00:00.000Z',
    revision: 1,
    ...overrides,
  };
}

describe('Sprint 11 transit & GTFS import admin domain helpers', () => {
  it('explains blocking errors, idempotency and non-blocking warnings before confirming import (HU-074, HU-080)', () => {
    assert.equal(evaluateGtfsConfirmControl(null, false).allowed, false);

    const blocked = evaluateGtfsConfirmControl(
      makePreviewRun({ status: 'preview_blocked', blockingCount: 2 }),
      false,
    );
    assert.equal(blocked.allowed, false);
    assert.match(blocked.reason, /snapshot activo no se ha modificado/i);

    const duplicate = evaluateGtfsConfirmControl(
      makePreviewRun({
        status: 'noop_idempotent',
        isDuplicateOfActiveSnapshot: true,
      }),
      false,
    );
    assert.equal(duplicate.allowed, false);
    assert.match(duplicate.reason, /SHA-256/);

    const warningPreview = evaluateGtfsConfirmControl(
      makePreviewRun({ warningCount: 1, validityState: 'outdated' }),
      false,
    );
    assert.equal(warningPreview.allowed, true);
    assert.match(warningPreview.reason, /advertencias no bloqueantes/i);
  });

  it('keeps all four GTFS health dates distinct and communicates undeclared service windows honestly (HU-075)', () => {
    const undeclared: TransitSourceHealthSummary = {
      datasetKey: 'emt_gtfs',
      sourceName: 'EMT Madrid',
      sourceUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
      license: 'Open Data Commons Attribution License',
      licenseUrl: 'https://opendatacommons.org/licenses/by/1-0/',
      activeSnapshotId: 'run-1',
      activeSnapshotSha256: 'b'.repeat(64),
      activeSnapshotRevision: 2,
      providerUpdatedAt: '2026-11-25T04:01:25.000Z',
      lastImportedAt: '2026-12-01T09:00:00.000Z',
      lastCheckedAt: '2026-12-02T12:00:00.000Z',
      declaredServiceStart: null,
      declaredServiceEnd: null,
      validityState: 'unknown',
      hasPendingRetry: false,
      lastAttemptId: null,
      lastAttemptStatus: null,
      lastAttemptAt: null,
      lastBlockingIssues: [],
      counts: {
        manualStops: 1,
        gtfsStops: 65,
        manualLines: 0,
        gtfsLines: 25,
        locallyDeactivatedStops: 0,
        locallyDeactivatedLines: 0,
      },
    };

    const labels = formatTransitHealthDates(undeclared);
    assert.equal(labels.serviceWindowLabel, 'No declarado / desconocido');
    assert.notEqual(labels.providerUpdatedLabel, labels.importedLabel);
    assert.notEqual(labels.importedLabel, labels.checkedLabel);
  });

  it('validates manual stops/lines and identifies immutable GTFS records (HU-072)', () => {
    assert.equal(isGtfsImmutableRecord('gtfs_emt'), true);
    assert.equal(isGtfsImmutableRecord('manual'), false);

    const badStop = {
      ...createEmptyStopDraft(),
      externalStopId: 'M-1',
      name: 'Parada fuera',
      reference: 'M1',
      latitude: '40.30',
      longitude: '-3.50',
    };
    assert.ok(validateManualStopDraft(badStop, true));

    const goodStop = {
      ...badStop,
      latitude: '40.4445',
      longitude: '-3.7269',
    };
    assert.equal(validateManualStopDraft(goodStop, true), null);
    assert.equal(
      buildManualStopCreatePayload(goodStop).manualQualityStatus,
      'provisional',
    );

    const badLine = {
      ...createEmptyLineDraft(),
      externalLineId: 'L-M1',
      reference: 'M1',
      name: 'Lanzadera Campus',
      headsign: 'Rectorado',
      stopIdsText: '4514',
    };
    assert.ok(validateManualLineDraft(badLine, true));

    const goodLine = {
      ...badLine,
      stopIdsText: '4514, 1688',
      departuresText: '08:00:00, 08:30:00',
    };
    assert.equal(validateManualLineDraft(goodLine, true), null);
    const payload = buildManualLineCreatePayload(goodLine);
    assert.deepEqual(payload.patterns[0]?.stopIds, ['4514', '1688']);
  });
});

describe('adminApiClient Sprint 11 transit & GTFS methods', () => {
  it('uploads GTFS ZIP via multipart FormData with credentials without forcing JSON Content-Type', async () => {
    let seenUrl = '';
    let seenCredentials: RequestCredentials | undefined;
    let seenHeaders: Record<string, string> = {};
    let seenBody: unknown;

    const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seenUrl = String(input);
      seenCredentials = init?.credentials;
      seenHeaders = (init?.headers ?? {}) as Record<string, string>;
      seenBody = init?.body;
      return {
        ok: true,
        status: 201,
        json: async () => ({ importRun: makePreviewRun() }),
      } as Response;
    }) as typeof fetch;

    const file = new File([new Uint8Array([80, 75, 5, 6])], 'gtfs_emt.zip', {
      type: 'application/zip',
    });
    const res = await adminApiClient.previewGtfsImport(
      file,
      '2026-12-02T04:01:25.000Z',
      fakeFetch,
    );

    assert.equal(seenUrl, '/api/admin/transit/imports/preview');
    assert.equal(seenCredentials, 'include');
    assert.equal(seenHeaders['Content-Type'], undefined);
    assert.equal(seenBody instanceof FormData, true);
    assert.equal(res.importRun.id, 'run-1');
  });

  it('normalizes 409 immutable-source or blocking errors cleanly', async () => {
    const fakeFetch = (async () =>
      ({
        ok: false,
        status: 409,
        json: async () => ({
          code: 'GTFS_IMMUTABLE_SOURCE',
          category: 'conflict',
          retryable: false,
          message: 'private SQL',
        }),
      }) as Response) as typeof fetch;

    await assert.rejects(
      adminApiClient.updateManualTransitStop(
        'stop-gtfs-1',
        { expectedRevision: 1, name: 'Cambio' },
        fakeFetch,
      ),
      (err: unknown) =>
        err instanceof AdminApiError &&
        err.status === 409 &&
        err.message.includes('EMT GTFS'),
    );
  });
});
