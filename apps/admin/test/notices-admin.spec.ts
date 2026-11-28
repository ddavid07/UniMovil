import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AdminApiError, adminApiClient } from '../src/api/admin-client';
import {
  buildNoticeCreatePayload,
  buildNoticeUpdatePayload,
  createEmptyNoticeDraft,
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

  it('throws AdminApiError with server message on 409 conflict', async () => {
    const conflictFetch = (async () =>
      new Response(JSON.stringify({ message: 'Conflicto de revisión en el aviso.' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch;

    await assert.rejects(
      adminApiClient.withdrawNotice(
        'n-1',
        { expectedRevision: 1, reason: 'Cierre' },
        conflictFetch,
      ),
      (error: unknown) =>
        error instanceof AdminApiError &&
        error.status === 409 &&
        error.message === 'Conflicto de revisión en el aviso.',
    );
  });
});
