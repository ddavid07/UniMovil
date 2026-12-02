import {
  isValidIsoCalendarDate,
  isWithinCampusCoverage,
  parseGtfsTimeSeconds,
  type AdminTransitLine,
  type AdminTransitStop,
  type CreateManualTransitLineInput,
  type CreateManualTransitStopInput,
  type GtfsIssueCategory,
  type GtfsIssueSeverity,
  type ManualTransitQualityStatus,
  type TransitFeedValidityState,
  type TransitImportRunStatus,
  type TransitImportRunSummary,
  type TransitSourceHealthSummary,
  type TransitSourceKind,
  type UpdateManualTransitLineInput,
  type UpdateManualTransitStopInput,
} from '@unimovil/contracts';
import { formatLocalDateTime } from './incident-admin';

export const TRANSIT_SOURCE_LABELS: Readonly<Record<TransitSourceKind, string>> = {
  manual: 'Registro manual',
  gtfs_emt: 'GTFS EMT Madrid',
};

export const MANUAL_QUALITY_LABELS: Readonly<
  Record<ManualTransitQualityStatus, string>
> = {
  provisional: 'Provisional',
  confirmed: 'Confirmado',
};

export const TRANSIT_IMPORT_STATUS_LABELS: Readonly<
  Record<TransitImportRunStatus, string>
> = {
  preview_ready: 'Vista previa lista para confirmar',
  preview_blocked: 'Bloqueada por errores de validación',
  applied: 'Aplicada al snapshot activo',
  failed: 'Fallida durante la aplicación',
  superseded: 'Sustituida por versión posterior',
  noop_idempotent: 'Sin cambios (mismo SHA-256)',
};

export const GTFS_VALIDITY_LABELS: Readonly<Record<TransitFeedValidityState, string>> =
  {
    valid: 'Vigencia declarada activa',
    outdated: 'Periodo de servicio vencido',
    unknown: 'Vigencia no declarada / desconocida',
  };

export const GTFS_ISSUE_SEVERITY_LABELS: Readonly<Record<GtfsIssueSeverity, string>> = {
  blocking: 'Error bloqueante',
  warning: 'Advertencia no bloqueante',
};

export const GTFS_ISSUE_CATEGORY_LABELS: Readonly<Record<GtfsIssueCategory, string>> = {
  archive: 'Archivo ZIP',
  format: 'Formato CSV/valor',
  schema: 'Estructura obligatoria',
  relation: 'Integridad referencial',
  date_range: 'Fechas de servicio',
  bounds: 'Cobertura',
  duplicate_id: 'Clave duplicada',
  empty_campus_scope: 'Sin paradas en campus',
};

export interface TransitStopFormDraft {
  externalStopId: string;
  name: string;
  reference: string;
  latitude: string;
  longitude: string;
  sourceUrl: string;
  manualQualityStatus: ManualTransitQualityStatus;
}

export interface TransitLineFormDraft {
  externalLineId: string;
  reference: string;
  name: string;
  color: string;
  textColor: string;
  sourceUrl: string;
  manualQualityStatus: ManualTransitQualityStatus;
  patternId: string;
  directionId: string;
  headsign: string;
  stopIdsText: string;
  departuresText: string;
  serviceId: string;
  startDate: string;
  endDate: string;
  weekdays: [boolean, boolean, boolean, boolean, boolean, boolean, boolean];
}

export function isGtfsImmutableRecord(sourceKind: TransitSourceKind): boolean {
  return sourceKind === 'gtfs_emt';
}

export function evaluateGtfsConfirmControl(
  previewRun: TransitImportRunSummary | null,
  isBusy: boolean,
): { allowed: boolean; reason: string } {
  if (!previewRun) {
    return {
      allowed: false,
      reason: 'Selecciona y valida un ZIP GTFS oficial para habilitar la confirmación.',
    };
  }
  if (isBusy) {
    return {
      allowed: false,
      reason: 'Operación en curso sobre el paquete GTFS.',
    };
  }
  if (previewRun.status === 'preview_blocked' || previewRun.blockingCount > 0) {
    return {
      allowed: false,
      reason:
        'Publicación bloqueada: corrige los errores bloqueantes detallados y carga un nuevo archivo. El snapshot activo no se ha modificado.',
    };
  }
  if (
    previewRun.status === 'noop_idempotent' ||
    previewRun.isDuplicateOfActiveSnapshot
  ) {
    return {
      allowed: false,
      reason:
        'Este archivo tiene el mismo SHA-256 que el snapshot activo actual; no genera cambios ni duplicados.',
    };
  }
  if (previewRun.status === 'applied') {
    return {
      allowed: false,
      reason: 'Este snapshot ya fue aplicado al entorno activo.',
    };
  }
  if (previewRun.warningCount > 0) {
    return {
      allowed: true,
      reason:
        'Hay advertencias no bloqueantes (incluyendo vigencia o ausencia de trazados). Revisa el alcance antes de confirmar.',
    };
  }
  return {
    allowed: true,
    reason:
      'Validación superada sin errores bloqueantes. Al confirmar se reemplazará atómicamente el conjunto GTFS conservando las desactivaciones locales.',
  };
}

export function formatTransitHealthDates(health: TransitSourceHealthSummary): {
  providerUpdatedLabel: string;
  importedLabel: string;
  checkedLabel: string;
  serviceWindowLabel: string;
} {
  const providerUpdatedLabel = health.providerUpdatedAt
    ? formatLocalDateTime(health.providerUpdatedAt)
    : 'No declarada por proveedor';
  const importedLabel = health.lastImportedAt
    ? formatLocalDateTime(health.lastImportedAt)
    : 'Sin importación aplicada';
  const checkedLabel = health.lastCheckedAt
    ? formatLocalDateTime(health.lastCheckedAt)
    : 'Sin comprobación registrada';
  const serviceWindowLabel =
    health.declaredServiceStart && health.declaredServiceEnd
      ? `${health.declaredServiceStart} → ${health.declaredServiceEnd}`
      : 'No declarado / desconocido';

  return {
    providerUpdatedLabel,
    importedLabel,
    checkedLabel,
    serviceWindowLabel,
  };
}

export function createEmptyStopDraft(): TransitStopFormDraft {
  return {
    externalStopId: '',
    name: '',
    reference: '',
    latitude: '40.4445',
    longitude: '-3.7269',
    sourceUrl: '',
    manualQualityStatus: 'provisional',
  };
}

export function stopToFormDraft(stop: AdminTransitStop): TransitStopFormDraft {
  return {
    externalStopId: stop.externalStopId,
    name: stop.name,
    reference: stop.reference,
    latitude: String(stop.coordinates.latitude),
    longitude: String(stop.coordinates.longitude),
    sourceUrl: stop.sourceUrl ?? '',
    manualQualityStatus: stop.manualQualityStatus ?? 'provisional',
  };
}

export function validateManualStopDraft(
  draft: TransitStopFormDraft,
  isCreating: boolean,
): string | null {
  if (
    isCreating &&
    !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/.test(draft.externalStopId.trim())
  ) {
    return 'El código de parada es obligatorio (letras, números y guiones/puntos).';
  }
  if (draft.name.trim().length < 2 || draft.name.trim().length > 140) {
    return 'El nombre de la parada debe tener entre 2 y 140 caracteres.';
  }
  if (draft.reference.trim().length < 1 || draft.reference.trim().length > 32) {
    return 'La referencia visible de la parada es obligatoria.';
  }
  const lat = Number(draft.latitude);
  const lng = Number(draft.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return 'Las coordenadas deben ser valores numéricos válidos.';
  }
  if (!isWithinCampusCoverage({ latitude: lat, longitude: lng })) {
    return 'Las coordenadas deben situarse dentro de la cobertura aproximada del Campus de Moncloa.';
  }
  return null;
}

export function buildManualStopCreatePayload(
  draft: TransitStopFormDraft,
): CreateManualTransitStopInput {
  return {
    externalStopId: draft.externalStopId.trim(),
    name: draft.name.trim(),
    reference: draft.reference.trim(),
    coordinates: {
      latitude: Number(draft.latitude),
      longitude: Number(draft.longitude),
    },
    sourceUrl: draft.sourceUrl.trim() || null,
    manualQualityStatus: draft.manualQualityStatus,
  };
}

export function buildManualStopUpdatePayload(
  draft: TransitStopFormDraft,
  expectedRevision: number,
): UpdateManualTransitStopInput {
  return {
    expectedRevision,
    name: draft.name.trim(),
    reference: draft.reference.trim(),
    coordinates: {
      latitude: Number(draft.latitude),
      longitude: Number(draft.longitude),
    },
    sourceUrl: draft.sourceUrl.trim() || null,
    manualQualityStatus: draft.manualQualityStatus,
  };
}

export function createEmptyLineDraft(): TransitLineFormDraft {
  return {
    externalLineId: '',
    reference: '',
    name: '',
    color: '#163C6B',
    textColor: '#FFFFFF',
    sourceUrl: '',
    manualQualityStatus: 'provisional',
    patternId: 'sentido-1',
    directionId: '0',
    headsign: '',
    stopIdsText: '',
    departuresText: '08:00:00, 08:30:00, 09:00:00',
    serviceId: 'manual-lab',
    startDate: '2026-12-01',
    endDate: '2027-06-30',
    weekdays: [true, true, true, true, true, false, false],
  };
}

export function lineToFormDraft(line: AdminTransitLine): TransitLineFormDraft {
  const firstPattern = line.patterns[0];
  return {
    externalLineId: line.externalLineId,
    reference: line.reference,
    name: line.name,
    color: line.color,
    textColor: line.textColor,
    sourceUrl: line.sourceUrl ?? '',
    manualQualityStatus: line.manualQualityStatus ?? 'provisional',
    patternId: firstPattern?.id ?? 'sentido-1',
    directionId: firstPattern?.directionId ?? '0',
    headsign: firstPattern?.headsign ?? line.name,
    stopIdsText: (firstPattern?.stopIds ?? line.stopIds).join(', '),
    departuresText: (firstPattern?.departures ?? []).slice(0, 40).join(', '),
    serviceId: firstPattern?.serviceId ?? 'manual-lab',
    startDate: firstPattern?.startDate ?? '2026-12-01',
    endDate: firstPattern?.endDate ?? '2027-06-30',
    weekdays: firstPattern
      ? ([...firstPattern.weekdays] as TransitLineFormDraft['weekdays'])
      : [true, true, true, true, true, false, false],
  };
}

export function parseCsvTokenList(text: string): string[] {
  return text
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function validateManualLineDraft(
  draft: TransitLineFormDraft,
  isCreating: boolean,
): string | null {
  if (
    isCreating &&
    !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/.test(draft.externalLineId.trim())
  ) {
    return 'El identificador de línea es obligatorio.';
  }
  if (draft.reference.trim().length < 1 || draft.reference.trim().length > 32) {
    return 'La referencia visible de la línea es obligatoria.';
  }
  if (draft.name.trim().length < 2 || draft.name.trim().length > 140) {
    return 'El nombre de la línea debe tener entre 2 y 140 caracteres.';
  }
  if (draft.headsign.trim().length < 2) {
    return 'El destino o cabecera del recorrido debe tener al menos 2 caracteres.';
  }
  const stopIds = parseCsvTokenList(draft.stopIdsText);
  if (stopIds.length < 2) {
    return 'Indica al menos 2 códigos de parada ordenados separados por comas.';
  }
  const departures = parseCsvTokenList(draft.departuresText);
  if (departures.length < 1) {
    return 'Indica al menos una hora de salida con formato HH:MM:SS.';
  }
  for (const dep of departures) {
    if (parseGtfsTimeSeconds(dep) === null) {
      return `La salida «${dep}» no tiene formato HH:MM:SS válido.`;
    }
  }
  if (
    !isValidIsoCalendarDate(draft.startDate.trim()) ||
    !isValidIsoCalendarDate(draft.endDate.trim()) ||
    draft.startDate.trim() > draft.endDate.trim()
  ) {
    return 'El rango de calendario (AAAA-MM-DD) no es válido.';
  }
  if (!draft.weekdays.some(Boolean)) {
    return 'Selecciona al menos un día de la semana para el servicio.';
  }
  return null;
}

export function buildManualLineCreatePayload(
  draft: TransitLineFormDraft,
): CreateManualTransitLineInput {
  return {
    externalLineId: draft.externalLineId.trim(),
    reference: draft.reference.trim(),
    name: draft.name.trim(),
    color: draft.color.trim(),
    textColor: draft.textColor.trim(),
    sourceUrl: draft.sourceUrl.trim() || null,
    manualQualityStatus: draft.manualQualityStatus,
    patterns: [
      {
        id: draft.patternId.trim() || 'sentido-1',
        directionId: draft.directionId.trim() || '0',
        headsign: draft.headsign.trim(),
        stopIds: parseCsvTokenList(draft.stopIdsText),
        departures: parseCsvTokenList(draft.departuresText),
        serviceId: draft.serviceId.trim() || 'manual-lab',
        startDate: draft.startDate.trim(),
        endDate: draft.endDate.trim(),
        weekdays: draft.weekdays,
      },
    ],
  };
}

export function buildManualLineUpdatePayload(
  draft: TransitLineFormDraft,
  expectedRevision: number,
): UpdateManualTransitLineInput {
  return {
    expectedRevision,
    reference: draft.reference.trim(),
    name: draft.name.trim(),
    color: draft.color.trim(),
    textColor: draft.textColor.trim(),
    sourceUrl: draft.sourceUrl.trim() || null,
    manualQualityStatus: draft.manualQualityStatus,
    patterns: [
      {
        id: draft.patternId.trim() || 'sentido-1',
        directionId: draft.directionId.trim() || '0',
        headsign: draft.headsign.trim(),
        stopIds: parseCsvTokenList(draft.stopIdsText),
        departures: parseCsvTokenList(draft.departuresText),
        serviceId: draft.serviceId.trim() || 'manual-lab',
        startDate: draft.startDate.trim(),
        endDate: draft.endDate.trim(),
        weekdays: draft.weekdays,
      },
    ],
  };
}
