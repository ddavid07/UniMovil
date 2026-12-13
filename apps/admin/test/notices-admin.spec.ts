import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AdminNoticeSummary } from '@unimovil/contracts';
import { AdminApiError, adminApiClient } from '../src/api/admin-client';
import {
  buildNoticeCreatePayload,
  buildNoticeUpdatePayload,
  canMutateSelectedNotice,
  createEmptyNoticeDraft,
  createLatestNoticeLoader,
  noticeToFormDraft,
  validateNoticeFormDraft,
} from '../src/domain/notices-admin';

describe('notices admin domain helpers', () => {
  it('validates required fields, coordinates, validity window and routing notes', () => {
    const draft = createEmptyNoticeDraft(new Date('2026-11-28T10:00:00.000Z'));
    assert.ok(validateNoticeFormDraft(draft));

    draft.title = 'Cierre de rampa norte';
    draft.summary = 'Rampa cerrada por mantenimiento.';
    draft.body = 'Usar acceso adaptado alternativo en la fachada este.';
    draft.affectedZone = 'Facultad de Informática';
    draft.sourceName = 'Gerencia del Campus';
    draft.latitude = '40.4486';
    draft.longitude = '';
    assert.ok(validateNoticeFormDraft(draft)?.includes('latitud como la longitud'));

    draft.longitude = '-3.7262';
    draft.affectsRouting = true;
    assert.ok(validateNoticeFormDraft(draft)?.includes('nota explicativa'));

    draft.routeImpactNote = 'Corte confirmado en el tramo norte de la entrada.';
    assert.equal(validateNoticeFormDraft(draft), null);

    const payload = buildNoticeCreatePayload(draft);
    assert.equal(payload.isRestriction, true);
    assert.equal(payload.affectsRouting, true);
    assert.deepEqual(payload.coordinates, { latitude: 40.4486, longitude: -3.7262 });

    const updatePayload = buildNoticeUpdatePayload(4, draft);
    assert.equal(updatePayload.expectedRevision, 4);
  });

  it('converts an AdminNoticeSummary back to editable form draft cleanly', () => {
    const draft = noticeToFormDraft({
      id: 'n-1',
      publicId: 'notice-abc',
      title: 'Desvío línea 44',
      summary: 'Parada desplazada 40 metros.',
      body: 'Detalle del desvío.',
      category: 'transit',
      priority: 'medium',
      status: 'published',
      effectiveState: 'active',
      affectedZone: 'Avenida Complutense',
      placeId: null,
      transitLine: '44',
      coordinates: null,
      sourceName: 'EMT Madrid',
      sourceReference: 'aviso-44',
      isRestriction: false,
      affectsRouting: false,
      routeImpactNote: null,
      startsAt: '2026-11-28T09:00:00.000Z',
      expiresAt: '2026-11-30T18:00:00.000Z',
      createdBy: 'mgr-1',
      updatedBy: 'mgr-1',
      publishedBy: 'mgr-1',
      publishedAt: '2026-11-28T09:00:00.000Z',
      withdrawnBy: null,
      withdrawnAt: null,
      withdrawalReason: null,
      revision: 2,
      createdAt: '2026-11-28T08:50:00.000Z',
      updatedAt: '2026-11-28T09:00:00.000Z',
    });

    assert.equal(draft.transitLine, '44');
    assert.equal(draft.latitude, '');
    assert.equal(draft.isRestriction, false);
  });

  it('preserves original seconds on startsAt/expiresAt when only title is edited', () => {
    const draft = noticeToFormDraft({
      id: 'n-seconds',
      publicId: 'notice-sec',
      title: 'Título original',
      summary: 'Resumen.',
      body: 'Detalle.',
      category: 'closure',
      priority: 'high',
      status: 'published',
      effectiveState: 'active',
      affectedZone: 'Moncloa',
      placeId: null,
      transitLine: null,
      coordinates: null,
      sourceName: 'Gerencia',
      sourceReference: null,
      isRestriction: true,
      affectsRouting: false,
      routeImpactNote: null,
      startsAt: '2026-11-30T08:15:30.000Z',
      expiresAt: '2026-12-01T10:30:45.000Z',
      createdBy: 'mgr-1',
      updatedBy: 'mgr-1',
      publishedBy: 'mgr-1',
      publishedAt: '2026-11-30T08:15:30.000Z',
      withdrawnBy: null,
      withdrawnAt: null,
      withdrawalReason: null,
      revision: 3,
      createdAt: '2026-11-30T08:00:00.000Z',
      updatedAt: '2026-11-30T08:15:30.000Z',
    });

    draft.title = 'Título actualizado';
    const payload = buildNoticeUpdatePayload(3, draft);
    assert.equal(payload.startsAt, '2026-11-30T08:15:30.000Z');
    assert.equal(payload.expiresAt, '2026-12-01T10:30:45.000Z');
  });

  it('ignores out-of-order stale detail responses and disables actions during mismatch', async () => {
    const noticeA = {
      id: 'notice-a',
      publicId: 'pub-a',
      title: 'Aviso A',
      summary: 'Resumen A',
      body: 'Cuerpo A',
      category: 'closure',
      priority: 'high',
      status: 'draft',
      effectiveState: 'draft',
      affectedZone: 'Zona A',
      placeId: null,
      transitLine: null,
      coordinates: null,
      sourceName: 'Fuente A',
      sourceReference: null,
      isRestriction: true,
      affectsRouting: false,
      routeImpactNote: null,
      startsAt: '2026-11-30T08:00:00.000Z',
      expiresAt: null,
      createdBy: null,
      updatedBy: null,
      publishedBy: null,
      publishedAt: null,
      withdrawnBy: null,
      withdrawnAt: null,
      withdrawalReason: null,
      revision: 1,
      createdAt: '2026-11-30T08:00:00.000Z',
      updatedAt: '2026-11-30T08:00:00.000Z',
    } satisfies AdminNoticeSummary;

    const noticeB = { ...noticeA, id: 'notice-b', publicId: 'pub-b', title: 'Aviso B' };

    assert.equal(
      canMutateSelectedNotice({
        creatingNew: false,
        selectedNoticeId: 'notice-b',
        loadedNotice: noticeA,
        loadingDetail: false,
      }),
      false,
    );
    assert.equal(
      canMutateSelectedNotice({
        creatingNew: false,
        selectedNoticeId: 'notice-b',
        loadedNotice: noticeB,
        loadingDetail: true,
      }),
      false,
    );
    assert.equal(
      canMutateSelectedNotice({
        creatingNew: false,
        selectedNoticeId: 'notice-b',
        loadedNotice: noticeB,
        loadingDetail: false,
      }),
      true,
    );

    const pending: Record<string, (value: AdminNoticeSummary) => void> = {};
    const state: { loadedNotice: AdminNoticeSummary | null; loading: boolean } = {
      loadedNotice: null,
      loading: false,
    };

    const loader = createLatestNoticeLoader(
      (id) =>
        new Promise<AdminNoticeSummary>((resolve) => {
          pending[id] = resolve;
        }),
      {
        onLoadStart: () => {
          state.loading = true;
          state.loadedNotice = null;
        },
        onLoadSuccess: (notice) => {
          state.loadedNotice = notice;
        },
        onLoadError: () => {
          state.loadedNotice = null;
        },
        onLoadSettled: () => {
          state.loading = false;
        },
      },
    );

    const loadA = loader.load('notice-a');
    const loadB = loader.load('notice-b');
    pending['notice-b']!(noticeB);
    await loadB;
    pending['notice-a']!(noticeA);
    await loadA;

    assert.equal(state.loading, false);
    assert.equal(state.loadedNotice?.id, 'notice-b');
  });
});

describe('adminApiClient notices methods', () => {
  it('sends credentials include when listing and mutating notices', async () => {
    const calls: { url: string; method: string; credentials?: RequestCredentials }[] =
      [];
    const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({
        url: String(url),
        method: init?.method ?? 'GET',
        credentials: init?.credentials,
      });
      return new Response(
        JSON.stringify({ notices: [], page: 1, limit: 25, total: 0 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    const listed = await adminApiClient.listNotices(
      { effectiveState: 'active', page: 1, limit: 25 },
      mockFetch,
    );
    assert.equal(listed.total, 0);
    assert.equal(calls[0]?.credentials, 'include');
    assert.ok(calls[0]?.url.includes('effectiveState=active'));
  });

  it('throws AdminApiError with safe guidance on 409 conflict', async () => {
    const conflictFetch = (async () =>
      new Response(
        JSON.stringify({
          code: 'CONFLICT_REVISION',
          category: 'conflict',
          retryable: false,
          message: 'private SQL',
        }),
        {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        },
      )) as unknown as typeof fetch;

    await assert.rejects(
      adminApiClient.withdrawNotice(
        'n-1',
        { expectedRevision: 1, reason: 'Cierre' },
        conflictFetch,
      ),
      (error: unknown) =>
        error instanceof AdminApiError &&
        error.status === 409 &&
        error.code === 'CONFLICT_REVISION' &&
        error.message.includes('versión actual'),
    );
  });
});
