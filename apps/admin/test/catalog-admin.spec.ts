import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AdminCatalogCategory, AdminCatalogPlace } from '@unimovil/contracts';
import { AdminApiError, adminApiClient } from '../src/api/admin-client';
import {
  CERTAINTY_STATUS_LABELS,
  buildAccessibilityCreatePayload,
  createEmptyAccessibilityDraft,
  validateAccessibilityDraft,
} from '../src/domain/accessibility-admin';
import { createLatestRequestLoader } from '../src/domain/async-loader';
import {
  buildPlaceCreatePayload,
  canMutateSelectedCatalogRecord,
  createEmptyCategoryDraft,
  createEmptyPlaceDraft,
  placeToFormDraft,
  validateCategoryFormDraft,
  validatePlaceFormDraft,
} from '../src/domain/catalog-admin';

const CATEGORY_SAMPLE: AdminCatalogCategory = {
  id: '33333333-3333-4333-8333-333333333333',
  code: 'service',
  name: 'Servicios',
  description: null,
  iconKey: 'service',
  iconText: 'S',
  displayOrder: 50,
  status: 'published',
  hasPendingChanges: false,
  publishedSnapshot: null,
  reviewedBy: null,
  reviewedAt: null,
  publishedBy: null,
  publishedAt: null,
  deactivatedBy: null,
  deactivatedAt: null,
  deactivationReason: null,
  activePlaceCount: 2,
  revision: 1,
  publishedRevision: 1,
  createdAt: '2026-11-30T10:00:00.000Z',
  updatedAt: '2026-11-30T10:00:00.000Z',
};

describe('catalog & accessibility admin domain helpers', () => {
  it('detects duplicate normalized category names and rejects invalid category codes', () => {
    const draft = createEmptyCategoryDraft();
    draft.code = 'INVALID SPACE';
    draft.name = 'Servicios';
    assert.ok(
      validateCategoryFormDraft(draft, {
        creating: true,
        existingCategories: [CATEGORY_SAMPLE],
      }),
    );

    draft.code = 'servicios_campus';
    draft.name = '  servicios  ';
    const dupError = validateCategoryFormDraft(draft, {
      creating: true,
      existingCategories: [CATEGORY_SAMPLE],
    });
    assert.ok(dupError?.includes('Servicios'));

    draft.name = 'Bibliotecas nuevas';
    assert.equal(
      validateCategoryFormDraft(draft, {
        creating: true,
        existingCategories: [CATEGORY_SAMPLE],
      }),
      null,
    );
  });

  it('validates Moncloa coverage and preserves checkedAt precision when editing a place', () => {
    const draft = createEmptyPlaceDraft(CATEGORY_SAMPLE.id);
    draft.name = 'Aulario Sur';
    draft.latitude = '40.4168';
    draft.longitude = '-3.7038';
    assert.ok(validatePlaceFormDraft(draft));

    draft.latitude = '40.4486';
    draft.longitude = '-3.7262';
    assert.equal(validatePlaceFormDraft(draft), null);

    const place: AdminCatalogPlace = {
      id: '44444444-4444-4444-8444-444444444444',
      publicId: 'plc-demo',
      categoryId: CATEGORY_SAMPLE.id,
      categoryCode: 'service',
      categoryName: 'Servicios',
      name: 'Biblioteca',
      description: null,
      aliases: [],
      accessNotes: null,
      coordinates: { latitude: 40.4486, longitude: -3.7262 },
      sourceName: 'OpenStreetMap',
      sourceReference: null,
      sourceLicense: 'ODbL-1.0',
      checkedAt: '2026-11-23T12:34:56.789Z',
      sourceExpiresAt: null,
      status: 'published',
      hasPendingChanges: false,
      publishedSnapshot: null,
      reviewDueAt: '2027-11-23T12:34:56.789Z',
      isOverdue: false,
      healthState: 'current',
      syncErrorMessage: null,
      lastSyncErrorAt: null,
      publishedBy: null,
      publishedAt: null,
      deactivatedBy: null,
      deactivatedAt: null,
      deactivationReason: null,
      revision: 1,
      publishedRevision: 1,
      createdAt: '2026-11-23T12:34:56.789Z',
      updatedAt: '2026-11-23T12:34:56.789Z',
    };
    const editDraft = placeToFormDraft(place);
    editDraft.name = 'Biblioteca Renombrada';
    const payload = buildPlaceCreatePayload(editDraft);
    assert.equal(payload.checkedAt, '2026-11-23T12:34:56.789Z');
  });

  it('enforces ADR-0017 accessibility rules in client draft validation', () => {
    const draft = createEmptyAccessibilityDraft();
    draft.title = 'Rampa entrada';
    draft.affectedScope = 'Acceso principal';
    assert.equal(validateAccessibilityDraft(draft, true), null);

    const created = buildAccessibilityCreatePayload(draft);
    assert.equal(created.certaintyStatus, 'unknown');

    draft.certaintyStatus = 'confirmed';
    assert.ok(validateAccessibilityDraft(draft, true));

    draft.sourceKind = 'community_osm';
    draft.evidenceReference = 'osm-tag';
    assert.ok(validateAccessibilityDraft(draft, false)?.includes('OpenStreetMap'));

    draft.sourceKind = 'internal_review';
    assert.equal(validateAccessibilityDraft(draft, false), null);
  });

  it('ignores out-of-order stale detail responses and disables mutations mid-load', async () => {
    assert.equal(
      canMutateSelectedCatalogRecord({
        creatingNew: false,
        selectedId: 'a',
        loadedId: 'b',
        loadingDetail: false,
      }),
      false,
    );
    assert.equal(
      canMutateSelectedCatalogRecord({
        creatingNew: false,
        selectedId: 'a',
        loadedId: 'a',
        loadingDetail: true,
      }),
      false,
    );

    const resolvers = new Map<string, (value: string) => void>();
    const loader = createLatestRequestLoader(
      (_signal, id: string) =>
        new Promise<string>((resolve) => {
          resolvers.set(id, resolve);
        }),
    );

    const firstPromise = loader.load('first');
    const secondPromise = loader.load('second');

    resolvers.get('second')?.('ok-second');
    resolvers.get('first')?.('ok-first');

    const [firstResult, secondResult] = await Promise.all([
      firstPromise,
      secondPromise,
    ]);
    assert.deepEqual(firstResult, { stale: true });
    assert.deepEqual(secondResult, { stale: false, value: 'ok-second' });
  });

  it('sends BFF credentials and surfaces 409 server conflict messages', async () => {
    let seenUrl = '';
    let seenCredentials: RequestCredentials | undefined;
    const ok = await adminApiClient.listAdminAccounts(
      { query: 'gestor' },
      async (input, init) => {
        seenUrl = String(input);
        seenCredentials = init?.credentials;
        return new Response(
          JSON.stringify({ accounts: [], page: 1, limit: 25, total: 0 }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      },
    );
    assert.equal(ok.total, 0);
    assert.ok(seenUrl.includes('/admin/accounts?query=gestor'));
    assert.equal(seenCredentials, 'include');

    await assert.rejects(
      adminApiClient.deactivateCatalogCategory(
        'id-1',
        1,
        'Motivo',
        async () =>
          new Response(
            JSON.stringify({
              code: 'CATEGORY_IN_USE',
              category: 'conflict',
              retryable: false,
              message: 'private SQL',
            }),
            { status: 409, headers: { 'content-type': 'application/json' } },
          ),
      ),
      (cause: unknown) =>
        cause instanceof AdminApiError &&
        cause.status === 409 &&
        cause.message.includes('Categoría en uso'),
    );
  });

  it('serializes data-health filters, maps Spanish certainty labels and surfaces last-admin protection (HU-075, HU-076)', async () => {
    assert.equal(CERTAINTY_STATUS_LABELS.unknown, 'Desconocido (unknown)');
    assert.equal(CERTAINTY_STATUS_LABELS.confirmed, 'Confirmado (confirmed)');

    let healthUrl = '';
    const health = await adminApiClient.getCatalogDataHealth(
      {
        domain: 'accessibility',
        certaintyStatus: 'unknown',
        overdueOnly: 'true',
        hasError: 'true',
      },
      async (input) => {
        healthUrl = String(input);
        return new Response(
          JSON.stringify({ datasets: [], records: [], page: 1, limit: 25, total: 0 }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      },
    );
    assert.equal(health.total, 0);
    assert.ok(healthUrl.includes('domain=accessibility'));
    assert.ok(healthUrl.includes('overdueOnly=true'));
    assert.ok(healthUrl.includes('hasError=true'));

    await assert.rejects(
      adminApiClient.updateAdminAccountRole(
        'admin-1',
        { expectedRevision: 1, role: 'manager', displayLabel: null },
        async () =>
          new Response(
            JSON.stringify({
              code: 'LAST_ADMIN_PROTECTED',
              category: 'conflict',
              retryable: false,
              message: 'private SQL',
            }),
            { status: 409, headers: { 'content-type': 'application/json' } },
          ),
      ),
      (cause: unknown) =>
        cause instanceof AdminApiError &&
        cause.status === 409 &&
        cause.message.includes('último administrador activo'),
    );
  });
});
