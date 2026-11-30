import {
  validateAccessibilityCertaintyRules,
  type AccessibilityCertaintyStatus,
  type AccessibilityResourceType,
  type AdminAccessibilityResource,
  type CatalogSourceKind,
  type CreateAccessibilityResourceInput,
  type UpdateAccessibilityResourceInput,
} from '@unimovil/contracts';
import { parseCampusCoordinatePair } from './catalog-admin';
import { resolveNoticeInstantIso, toLocalInputFromIso } from './notices-admin';

export const ACCESSIBILITY_TYPE_LABELS: Readonly<
  Record<AccessibilityResourceType, string>
> = {
  ramp: 'Rampa',
  elevator: 'Ascensor',
  entrance: 'Acceso o puerta',
  obstacle: 'Obstáculo o barrera',
  tactile_paving: 'Pavimento táctil',
  restroom: 'Aseo adaptado',
  parking: 'Plaza PMR',
  pathway: 'Itinerario o acera',
};

export const CERTAINTY_STATUS_LABELS: Readonly<
  Record<AccessibilityCertaintyStatus, string>
> = {
  confirmed: 'Confirmado (confirmed)',
  unknown: 'Desconocido (unknown)',
  unavailable: 'No disponible (unavailable)',
  affected: 'Afectado temporalmente (affected)',
};

export const SOURCE_KIND_LABELS: Readonly<Record<CatalogSourceKind, string>> = {
  internal_review: 'Revisión autorizada UniMovil',
  institutional_doc: 'Documentación institucional',
  community_osm: 'Etiqueta comunitaria OpenStreetMap',
  field_observation: 'Observación de campo',
};

export interface AccessibilityFormDraft {
  placeId: string;
  resourceType: AccessibilityResourceType;
  title: string;
  affectedScope: string;
  operationalNote: string;
  latitude: string;
  longitude: string;
  certaintyStatus: AccessibilityCertaintyStatus;
  sourceName: string;
  sourceKind: CatalogSourceKind;
  evidenceReference: string;
  sourceReference: string;
  sourceLicense: string;
  checkedAtLocal: string;
  sourceExpiresAtLocal: string;
  restrictionSummary: string;
  restrictionStartsAtLocal: string;
  restrictionExpiresAtLocal: string;
  syncErrorMessage: string;
  originalCheckedAt?: string;
  originalCheckedAtLocal?: string;
  originalSourceExpiresAt?: string | null;
  originalSourceExpiresAtLocal?: string;
  originalRestrictionStartsAt?: string | null;
  originalRestrictionStartsAtLocal?: string;
  originalRestrictionExpiresAt?: string | null;
  originalRestrictionExpiresAtLocal?: string;
}

export function createEmptyAccessibilityDraft(): AccessibilityFormDraft {
  const checkedAtIso = new Date().toISOString();
  const checkedAtLocal = toLocalInputFromIso(checkedAtIso);
  return {
    placeId: '',
    resourceType: 'ramp',
    title: '',
    affectedScope: '',
    operationalNote: '',
    latitude: '',
    longitude: '',
    certaintyStatus: 'unknown',
    sourceName: 'Revisión interna UniMovil',
    sourceKind: 'internal_review',
    evidenceReference: '',
    sourceReference: '',
    sourceLicense: 'Revisión interna UniMovil',
    checkedAtLocal,
    sourceExpiresAtLocal: '',
    restrictionSummary: '',
    restrictionStartsAtLocal: '',
    restrictionExpiresAtLocal: '',
    syncErrorMessage: '',
    originalCheckedAt: checkedAtIso,
    originalCheckedAtLocal: checkedAtLocal,
  };
}

export function accessibilityToFormDraft(
  resource: AdminAccessibilityResource,
): AccessibilityFormDraft {
  const checkedAtLocal = toLocalInputFromIso(resource.checkedAt);
  const sourceExpiresAtLocal = toLocalInputFromIso(resource.sourceExpiresAt);
  const restrictionStartsAtLocal = toLocalInputFromIso(resource.restrictionStartsAt);
  const restrictionExpiresAtLocal = toLocalInputFromIso(resource.restrictionExpiresAt);

  return {
    placeId: resource.placeId ?? '',
    resourceType: resource.resourceType,
    title: resource.title,
    affectedScope: resource.affectedScope,
    operationalNote: resource.operationalNote ?? '',
    latitude: resource.coordinates ? String(resource.coordinates.latitude) : '',
    longitude: resource.coordinates ? String(resource.coordinates.longitude) : '',
    certaintyStatus: resource.certaintyStatus,
    sourceName: resource.sourceName,
    sourceKind: resource.sourceKind,
    evidenceReference: resource.evidenceReference ?? '',
    sourceReference: resource.sourceReference ?? '',
    sourceLicense: resource.sourceLicense ?? '',
    checkedAtLocal,
    sourceExpiresAtLocal,
    restrictionSummary: resource.restrictionSummary ?? '',
    restrictionStartsAtLocal,
    restrictionExpiresAtLocal,
    syncErrorMessage: resource.syncErrorMessage ?? '',
    originalCheckedAt: resource.checkedAt,
    originalCheckedAtLocal: checkedAtLocal,
    originalSourceExpiresAt: resource.sourceExpiresAt,
    originalSourceExpiresAtLocal: sourceExpiresAtLocal,
    originalRestrictionStartsAt: resource.restrictionStartsAt,
    originalRestrictionStartsAtLocal: restrictionStartsAtLocal,
    originalRestrictionExpiresAt: resource.restrictionExpiresAt,
    originalRestrictionExpiresAtLocal: restrictionExpiresAtLocal,
  };
}

export function validateAccessibilityDraft(
  draft: AccessibilityFormDraft,
  creating: boolean,
): string | null {
  if (creating && draft.certaintyStatus !== 'unknown') {
    return 'Todo recurso de accesibilidad nuevo debe registrarse inicialmente como «unknown».';
  }
  if (draft.title.trim().length < 2 || draft.title.trim().length > 140) {
    return 'El título del recurso debe tener entre 2 y 140 caracteres.';
  }
  if (draft.affectedScope.trim().length < 3) {
    return 'Debes indicar el acceso o ámbito afectado.';
  }
  const coords = parseCampusCoordinatePair(draft.latitude, draft.longitude, true);
  if (!coords.ok) return coords.message;
  if (draft.sourceName.trim().length < 2) {
    return 'Debes indicar la fuente del dato de accesibilidad.';
  }
  const checkedAtIso = resolveNoticeInstantIso(
    draft.checkedAtLocal,
    draft.originalCheckedAtLocal,
    draft.originalCheckedAt,
  );
  if (!checkedAtIso) {
    return 'La fecha de comprobación debe ser válida.';
  }
  if (Date.parse(checkedAtIso) > Date.now() + 5 * 60_000) {
    return 'La fecha de comprobación no puede estar en el futuro.';
  }

  const restrictionStartsAt = draft.restrictionStartsAtLocal.trim()
    ? resolveNoticeInstantIso(
        draft.restrictionStartsAtLocal,
        draft.originalRestrictionStartsAtLocal,
        draft.originalRestrictionStartsAt,
      )
    : null;
  const restrictionExpiresAt = draft.restrictionExpiresAtLocal.trim()
    ? resolveNoticeInstantIso(
        draft.restrictionExpiresAtLocal,
        draft.originalRestrictionExpiresAtLocal,
        draft.originalRestrictionExpiresAt,
      )
    : null;

  const certaintyCheck = validateAccessibilityCertaintyRules({
    certaintyStatus: draft.certaintyStatus,
    sourceKind: draft.sourceKind,
    evidenceReference: draft.evidenceReference.trim() || null,
    restrictionSummary: draft.restrictionSummary.trim() || null,
    restrictionStartsAt,
    restrictionExpiresAt,
  });
  return certaintyCheck.ok ? null : certaintyCheck.message;
}

export function buildAccessibilityCreatePayload(
  draft: AccessibilityFormDraft,
): CreateAccessibilityResourceInput {
  const coords = parseCampusCoordinatePair(draft.latitude, draft.longitude, true);
  if (!coords.ok) throw new Error(coords.message);
  const checkedAt = resolveNoticeInstantIso(
    draft.checkedAtLocal,
    draft.originalCheckedAtLocal,
    draft.originalCheckedAt,
  );
  if (!checkedAt) throw new Error('Fecha de comprobación inválida.');
  const sourceExpiresAt = draft.sourceExpiresAtLocal.trim()
    ? resolveNoticeInstantIso(
        draft.sourceExpiresAtLocal,
        draft.originalSourceExpiresAtLocal,
        draft.originalSourceExpiresAt,
      )
    : null;

  return {
    placeId: draft.placeId || null,
    resourceType: draft.resourceType,
    title: draft.title.trim(),
    affectedScope: draft.affectedScope.trim(),
    operationalNote: draft.operationalNote.trim() || null,
    coordinates: coords.value,
    certaintyStatus: 'unknown',
    sourceName: draft.sourceName.trim(),
    sourceKind: draft.sourceKind,
    sourceReference: draft.sourceReference.trim() || null,
    sourceLicense: draft.sourceLicense.trim() || null,
    checkedAt,
    sourceExpiresAt,
  };
}

export function buildAccessibilityUpdatePayload(
  draft: AccessibilityFormDraft,
  expectedRevision: number,
): UpdateAccessibilityResourceInput {
  const coords = parseCampusCoordinatePair(draft.latitude, draft.longitude, true);
  if (!coords.ok) throw new Error(coords.message);
  const checkedAt = resolveNoticeInstantIso(
    draft.checkedAtLocal,
    draft.originalCheckedAtLocal,
    draft.originalCheckedAt,
  );
  if (!checkedAt) throw new Error('Fecha de comprobación inválida.');
  const sourceExpiresAt = draft.sourceExpiresAtLocal.trim()
    ? resolveNoticeInstantIso(
        draft.sourceExpiresAtLocal,
        draft.originalSourceExpiresAtLocal,
        draft.originalSourceExpiresAt,
      )
    : null;
  const restrictionStartsAt = draft.restrictionStartsAtLocal.trim()
    ? resolveNoticeInstantIso(
        draft.restrictionStartsAtLocal,
        draft.originalRestrictionStartsAtLocal,
        draft.originalRestrictionStartsAt,
      )
    : null;
  const restrictionExpiresAt = draft.restrictionExpiresAtLocal.trim()
    ? resolveNoticeInstantIso(
        draft.restrictionExpiresAtLocal,
        draft.originalRestrictionExpiresAtLocal,
        draft.originalRestrictionExpiresAt,
      )
    : null;

  return {
    expectedRevision,
    placeId: draft.placeId || null,
    resourceType: draft.resourceType,
    title: draft.title.trim(),
    affectedScope: draft.affectedScope.trim(),
    operationalNote: draft.operationalNote.trim() || null,
    coordinates: coords.value,
    certaintyStatus: draft.certaintyStatus,
    sourceName: draft.sourceName.trim(),
    sourceKind: draft.sourceKind,
    evidenceReference: draft.evidenceReference.trim() || null,
    sourceReference: draft.sourceReference.trim() || null,
    sourceLicense: draft.sourceLicense.trim() || null,
    checkedAt,
    sourceExpiresAt,
    restrictionSummary: draft.restrictionSummary.trim() || null,
    restrictionStartsAt,
    restrictionExpiresAt,
    syncErrorMessage: draft.syncErrorMessage.trim() || null,
  };
}
