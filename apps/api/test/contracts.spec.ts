import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  adminIncidentPublicationSchema,
  adminIncidentTransitionSchema,
  adminIncidentUpdateSchema,
  auditQuerySchema,
  createAdminNoticeSchema,
  createIncidentSchema,
  favoriteSchema,
  getNoticeEffectiveState,
  incidentConfirmationSchema,
  isNoticeActive,
  profilePatchSchema,
  publishAdminNoticeSchema,
  publicNoticeQuerySchema,
  sortPublicNotices,
  withdrawAdminNoticeSchema,
} from '@unimovil/contracts';

describe('shared API contracts', () => {
  it('accepts only an incident with required category, text and campus coordinates', () => {
    const valid = createIncidentSchema.safeParse({
      category: 'access_obstruction',
      description: 'Incidencia sintética para validación.',
      coordinates: { latitude: 40.4486, longitude: -3.7262 },
    });
    const outside = createIncidentSchema.safeParse({
      category: 'access_obstruction',
      description: 'Incidencia sintética para validación.',
      coordinates: { latitude: 40.4, longitude: -3.8 },
    });
    const invalidCategory = createIncidentSchema.safeParse({
      category: 'security',
      description: 'Incidencia sintética para validación.',
      coordinates: { latitude: 40.4486, longitude: -3.7262 },
    });

    assert.equal(valid.success, true);
    assert.equal(outside.success, false);
    assert.equal(invalidCategory.success, false);
  });

  it('accepts catalog resource types and rejects empty favorite identifiers', () => {
    assert.equal(
      favoriteSchema.safeParse({ resourceType: 'transit-stop', resourceId: 'emt-123' })
        .success,
      true,
    );
    assert.equal(
      favoriteSchema.safeParse({ resourceType: 'place', resourceId: ' ' }).success,
      false,
    );
    assert.equal(
      favoriteSchema.safeParse({ resourceType: 'administrator', resourceId: 'x' })
        .success,
      false,
    );
  });

  it('limits profile updates to the optional university relationship', () => {
    assert.equal(
      profilePatchSchema.safeParse({ relationship: 'student' }).success,
      true,
    );
    assert.equal(profilePatchSchema.safeParse({ relationship: null }).success, true);
    assert.equal(
      profilePatchSchema.safeParse({ relationship: 'student', role: 'admin' }).success,
      false,
    );
  });

  it('validates Sprint 8 management, publication, confirmation and audit schemas', () => {
    assert.equal(
      adminIncidentUpdateSchema.safeParse({
        expectedRevision: 1,
        managementPriority: 'high',
      }).success,
      true,
    );
    assert.equal(
      adminIncidentUpdateSchema.safeParse({ expectedRevision: 1 }).success,
      false,
    );
    assert.equal(
      adminIncidentPublicationSchema.safeParse({
        expectedRevision: 1,
        visibility: 'published',
      }).success,
      false,
    );
    assert.equal(
      adminIncidentPublicationSchema.safeParse({
        expectedRevision: 1,
        visibility: 'published',
        publicSummary: 'Acceso lateral cerrado temporalmente.',
        approximateZone: 'Facultad de Informática',
      }).success,
      true,
    );
    assert.equal(
      adminIncidentTransitionSchema.safeParse({
        expectedRevision: 1,
        toStatus: 'under_review',
      }).success,
      true,
    );
    assert.equal(
      incidentConfirmationSchema.safeParse({ outcome: 'still_active' }).success,
      true,
    );
    assert.equal(
      auditQuerySchema.safeParse({ action: 'update_incident', page: 1, limit: 25 })
        .success,
      true,
    );
  });

  it('validates Sprint 9 notice contracts, validity windows, routing bounds and sorting', () => {
    const now = new Date('2026-11-28T12:00:00.000Z');
    const validNotice = createAdminNoticeSchema.safeParse({
      title: 'Corte peatonal temporal',
      summary: 'Paso cortado por obras frente a Farmacia.',
      body: 'Se restringe el paso entre las 08:00 y las 18:00.',
      category: 'closure',
      priority: 'high',
      affectedZone: 'Plaza de Ramón y Cajal',
      coordinates: { latitude: 40.4486, longitude: -3.7262 },
      sourceName: 'Gerencia del Campus',
      startsAt: '2026-11-28T08:00:00.000Z',
      expiresAt: '2026-11-28T18:00:00.000Z',
      isRestriction: true,
      affectsRouting: true,
      routeImpactNote: 'Afecta únicamente al tramo frontal confirmado.',
    });
    assert.equal(validNotice.success, true);

    const invalidWindow = createAdminNoticeSchema.safeParse({
      title: 'Aviso inválido',
      summary: 'Resumen',
      body: 'Detalle',
      category: 'general',
      priority: 'low',
      affectedZone: 'Moncloa',
      sourceName: 'UCM',
      startsAt: '2026-11-28T18:00:00.000Z',
      expiresAt: '2026-11-28T12:00:00.000Z',
    });
    assert.equal(invalidWindow.success, false);

    const outsideCampus = createAdminNoticeSchema.safeParse({
      title: 'Fuera de campus',
      summary: 'Resumen',
      body: 'Detalle',
      category: 'closure',
      priority: 'high',
      affectedZone: 'Otra zona',
      coordinates: { latitude: 40.35, longitude: -3.85 },
      sourceName: 'UCM',
      startsAt: '2026-11-28T08:00:00.000Z',
      isRestriction: true,
    });
    assert.equal(outsideCampus.success, false);

    const unsafeRouting = createAdminNoticeSchema.safeParse({
      title: 'Impacto sin ubicación',
      summary: 'Resumen',
      body: 'Detalle',
      category: 'closure',
      priority: 'high',
      affectedZone: 'Zona general',
      sourceName: 'UCM',
      startsAt: '2026-11-28T08:00:00.000Z',
      isRestriction: true,
      affectsRouting: true,
    });
    assert.equal(unsafeRouting.success, false);

    assert.equal(
      publishAdminNoticeSchema.safeParse({ expectedRevision: 1 }).success,
      true,
    );
    assert.equal(
      withdrawAdminNoticeSchema.safeParse({ expectedRevision: 1, reason: '  ' })
        .success,
      false,
    );
    assert.equal(
      publicNoticeQuerySchema.safeParse({ category: 'closure', isRestriction: 'true' })
        .success,
      true,
    );

    assert.equal(
      isNoticeActive(
        { startsAt: '2026-11-28T10:00:00.000Z', expiresAt: '2026-11-28T11:00:00.000Z' },
        now,
      ),
      false,
    );
    assert.equal(
      getNoticeEffectiveState(
        {
          status: 'published',
          startsAt: '2026-11-28T13:00:00.000Z',
          expiresAt: null,
        },
        now,
      ),
      'scheduled',
    );
    assert.equal(
      getNoticeEffectiveState(
        {
          status: 'published',
          startsAt: '2026-11-28T10:00:00.000Z',
          expiresAt: null,
        },
        now,
      ),
      'active',
    );

    const sorted = sortPublicNotices([
      { priority: 'low', updatedAt: '2026-11-28T11:50:00.000Z', id: 'low' },
      { priority: 'high', updatedAt: '2026-11-28T10:00:00.000Z', id: 'high-old' },
      { priority: 'high', updatedAt: '2026-11-28T11:00:00.000Z', id: 'high-new' },
    ]);
    assert.deepEqual(
      sorted.map((item) => item.id),
      ['high-new', 'high-old', 'low'],
    );
  });
});
