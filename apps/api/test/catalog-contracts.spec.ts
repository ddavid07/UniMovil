import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACCESSIBILITY_MAX_REVIEW_AGE_DAYS,
  catalogCoordinatesSchema,
  computeEffectiveReviewDueAt,
  computeReviewHealth,
  createAccessibilityResourceSchema,
  formatAccountHint,
  normalizeCategoryNameKey,
  PLACE_MAX_REVIEW_AGE_DAYS,
  validateAccessibilityCertaintyRules,
} from '@unimovil/contracts';

describe('Sprint 10 catalog, accessibility, health and account contracts', () => {
  it('normalizes category names ignoring outer whitespace, repeated spaces and case', () => {
    assert.equal(
      normalizeCategoryNameKey('  Bibliotecas   Campus '),
      'bibliotecas campus',
    );
    assert.equal(
      normalizeCategoryNameKey('Edificios'),
      normalizeCategoryNameKey('  edificios  '),
    );
  });

  it('rejects coordinates outside the Moncloa campus coverage polygon', () => {
    assert.equal(
      catalogCoordinatesSchema.safeParse({
        latitude: 40.4486,
        longitude: -3.7262,
      }).success,
      true,
    );
    assert.equal(
      catalogCoordinatesSchema.safeParse({
        latitude: 40.4168,
        longitude: -3.7038,
      }).success,
      false,
    );
  });

  it('applies PO review windows (365d places, 90d accessibility) and shorter source expiries', () => {
    const checkedAt = '2026-10-01T10:00:00.000Z';
    const placeDefaultDue = computeEffectiveReviewDueAt({
      kind: 'place',
      checkedAt,
    });
    assert.equal(
      placeDefaultDue,
      new Date(
        Date.parse(checkedAt) + PLACE_MAX_REVIEW_AGE_DAYS * 86_400_000,
      ).toISOString(),
    );

    const shorterSourceExpiry = '2026-11-15T10:00:00.000Z';
    assert.equal(
      computeEffectiveReviewDueAt({
        kind: 'place',
        checkedAt,
        sourceExpiresAt: shorterSourceExpiry,
      }),
      shorterSourceExpiry,
    );

    const accessibilityDefaultDue = computeEffectiveReviewDueAt({
      kind: 'accessibility',
      checkedAt,
    });
    assert.equal(
      accessibilityDefaultDue,
      new Date(
        Date.parse(checkedAt) + ACCESSIBILITY_MAX_REVIEW_AGE_DAYS * 86_400_000,
      ).toISOString(),
    );

    const categoryHealth = computeReviewHealth({
      kind: 'category',
      checkedAt: '2020-01-01T00:00:00.000Z',
    });
    assert.equal(categoryHealth.reviewDueAt, null);
    assert.equal(categoryHealth.isOverdue, false);
  });

  it('degrades overdue or expired affected accessibility certainty to unknown (HU-073.3 & HU-075.3)', () => {
    const expiredConfirmed = computeReviewHealth({
      kind: 'accessibility',
      checkedAt: '2026-01-01T00:00:00.000Z',
      certaintyStatus: 'confirmed',
      now: new Date('2026-06-01T00:00:00.000Z'),
    });
    assert.equal(expiredConfirmed.isOverdue, true);
    assert.equal(expiredConfirmed.effectiveCertaintyStatus, 'unknown');
    assert.equal(expiredConfirmed.healthState, 'overdue');

    const expiredAffected = computeReviewHealth({
      kind: 'accessibility',
      checkedAt: '2026-11-01T00:00:00.000Z',
      certaintyStatus: 'affected',
      restrictionExpiresAt: '2026-11-10T00:00:00.000Z',
      now: new Date('2026-11-12T00:00:00.000Z'),
    });
    assert.equal(expiredAffected.isOverdue, true);
    assert.equal(expiredAffected.effectiveCertaintyStatus, 'unknown');
  });

  it('enforces ADR-0017 evidence rules on accessibility certainty transitions', () => {
    assert.equal(
      createAccessibilityResourceSchema.safeParse({
        resourceType: 'ramp',
        title: 'Rampa acceso norte',
        affectedScope: 'Facultad de Medicina',
        certaintyStatus: 'confirmed',
        sourceName: 'OSM',
        sourceKind: 'internal_review',
        checkedAt: '2026-11-30T10:00:00.000Z',
      }).success,
      false,
    );

    const osmConfirmed = validateAccessibilityCertaintyRules({
      certaintyStatus: 'confirmed',
      sourceKind: 'community_osm',
      evidenceReference: 'node/123',
    });
    assert.equal(osmConfirmed.ok, false);
    if (!osmConfirmed.ok) {
      assert.equal(osmConfirmed.reasonCode, 'OSM_INSUFFICIENT_FOR_CONFIRMED');
    }

    const noEvidence = validateAccessibilityCertaintyRules({
      certaintyStatus: 'confirmed',
      sourceKind: 'internal_review',
      evidenceReference: '   ',
    });
    assert.equal(noEvidence.ok, false);
    if (!noEvidence.ok) {
      assert.equal(noEvidence.reasonCode, 'MISSING_EVIDENCE_REFERENCE');
    }

    const validConfirmed = validateAccessibilityCertaintyRules({
      certaintyStatus: 'confirmed',
      sourceKind: 'internal_review',
      evidenceReference: 'ACTA-INSPECCION-04',
    });
    assert.equal(validConfirmed.ok, true);

    const missingRestrictionExpiry = validateAccessibilityCertaintyRules({
      certaintyStatus: 'affected',
      sourceKind: 'field_observation',
      restrictionSummary: 'Ascensor en reparación',
      restrictionExpiresAt: null,
    });
    assert.equal(missingRestrictionExpiry.ok, false);
  });

  it('masks account email addresses into minimal distinguishing hints', () => {
    const hint = formatAccountHint(
      'gestor.campus@ucm.example',
      '2d72bf36-8a74-4ef2-9eaf-2f389b33f9ba',
    );
    assert.equal(hint.includes('gestor.campus'), false);
    assert.equal(hint, 'ges***s@ucm.example (2d72bf36)');
  });
});
