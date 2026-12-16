import {
  ALLOWED_INCIDENT_TRANSITIONS,
  validateIncidentTransition,
  type AccountRole,
  type AdminIncidentDetail,
  type AuditAction,
  type AuditEntityType,
  type AuditOutcome,
  type AuditReasonCode,
  type ClosureKind,
  type IncidentCategory,
  type IncidentPriority,
  type IncidentStatus,
  type IncidentVisibility,
} from '@unimovil/contracts';

export const CATEGORY_LABELS: Readonly<Record<IncidentCategory, string>> = {
  access_obstruction: 'Obstáculo en un acceso',
  lift_or_elevator: 'Ascensor o elevador',
  adapted_access_or_service: 'Acceso o servicio adaptado',
  parking: 'Aparcamiento',
  bicycle_resource: 'Recurso para bicicletas',
  other: 'Otro problema de movilidad',
};

export const STATUS_LABELS: Readonly<Record<IncidentStatus, string>> = {
  received: 'Recibida',
  under_review: 'En revisión',
  in_progress: 'En proceso',
  resolved: 'Resuelta',
  closed: 'Cerrada',
};

export const PRIORITY_LABELS: Readonly<Record<IncidentPriority, string>> = {
  low: 'Baja',
  normal: 'Normal',
  high: 'Alta',
};

export const VISIBILITY_LABELS: Readonly<Record<IncidentVisibility, string>> = {
  private: 'Privada',
  published: 'Publicada',
};

export const ROLE_LABELS: Readonly<Record<AccountRole, string>> = {
  user: 'Usuario registrado',
  manager: 'Gestor',
  admin: 'Administrador',
};

export const AUDIT_ACTION_LABELS: Readonly<Record<AuditAction, string>> = {
  update_incident: 'Clasificación o asignación',
  transition_incident: 'Cambio de estado',
  publish_incident: 'Publicación aprobada',
  unpublish_incident: 'Retirada de publicación',
  access_evidence: 'Acceso a evidencia privada',
  create_notice: 'Borrador de aviso creado',
  update_notice: 'Edición de aviso',
  publish_notice: 'Publicación o programación de aviso',
  withdraw_notice: 'Retirada de aviso',
  create_category: 'Borrador de categoría creado',
  update_category: 'Edición de categoría',
  publish_category: 'Publicación de categoría',
  deactivate_category: 'Desactivación de categoría',
  create_place: 'Borrador de lugar creado',
  update_place: 'Edición de lugar',
  publish_place: 'Publicación de lugar',
  deactivate_place: 'Desactivación de lugar',
  create_accessibility_resource: 'Recurso de accesibilidad creado',
  update_accessibility_resource: 'Edición de accesibilidad',
  publish_accessibility_resource: 'Publicación de accesibilidad',
  deactivate_accessibility_resource: 'Desactivación de accesibilidad',
  update_data_source_health: 'Actualización de estado de datos',
  create_transit_stop: 'Creación de parada manual',
  update_transit_stop: 'Edición de parada manual',
  create_transit_line: 'Creación de línea manual',
  update_transit_line: 'Edición de línea manual',
  set_transit_local_status: 'Desactivación/reactivación local de transporte',
  preview_gtfs_import: 'Vista previa de importación GTFS',
  apply_gtfs_import: 'Aplicación de snapshot GTFS',
  fail_gtfs_import: 'Fallo o rechazo de importación GTFS',
  check_transit_source_health: 'Comprobación de fuente GTFS',
  update_account_role: 'Cambio de rol de cuenta',
  update_account_status: 'Cambio de estado de cuenta',
  access_denied: 'Acceso denegado',
};

export const AUDIT_OUTCOME_LABELS: Readonly<Record<AuditOutcome, string>> = {
  success: 'Aceptada',
  rejected: 'Rechazada',
};

export const AUDIT_ENTITY_LABELS: Readonly<Record<AuditEntityType, string>> = {
  incident: 'Incidencia',
  incident_attachment: 'Evidencia privada',
  notice: 'Aviso o restricción',
  catalog_category: 'Categoría del catálogo',
  catalog_place: 'Lugar del campus',
  accessibility_resource: 'Recurso de accesibilidad',
  data_source: 'Conjunto de datos',
  transit_stop: 'Parada de transporte',
  transit_line: 'Línea de transporte',
  transit_import: 'Importación GTFS',
  account: 'Cuenta de usuario',
  audit_log: 'Auditoría',
};

export const AUDIT_REASON_LABELS: Readonly<Record<AuditReasonCode, string>> = {
  FORBIDDEN_ROLE: 'Rol insuficiente',
  INVALID_TRANSITION: 'Transición no permitida',
  MISSING_ASSIGNEE: 'Falta persona gestora asignada',
  MISSING_REASON: 'Falta motivo obligatorio',
  MISSING_RESPONSE: 'Falta respuesta al informante',
  MISSING_DUPLICATE_TARGET: 'Falta incidencia principal',
  SELF_DUPLICATE: 'Duplicado sobre sí misma',
  INVALID_CLOSURE_KIND: 'Tipo de cierre no válido',
  INVALID_ASSIGNEE_ROLE: 'La cuenta asignada no es gestora',
  UNASSIGNED_IN_PROGRESS: 'Caso en proceso sin responsable',
  INVALID_PUBLIC_PROJECTION: 'Proyección pública incompleta',
  INVALID_VALIDITY_WINDOW: 'Ventana de vigencia no válida',
  INVALID_ROUTING_IMPACT: 'Impacto en rutas incompleto o sin ubicación',
  INVALID_NOTICE_TRANSITION: 'Cambio de estado de aviso no permitido',
  ALREADY_WITHDRAWN: 'El aviso ya está retirado',
  DUPLICATE_CATEGORY_NAME: 'Nombre o código de categoría duplicado',
  CATEGORY_IN_USE: 'Categoría en uso por lugares activos',
  CATEGORY_INACTIVE: 'Categoría inactiva o no publicada',
  OUTSIDE_CAMPUS_COVERAGE: 'Coordenadas fuera de la cobertura del campus',
  OSM_INSUFFICIENT_FOR_CONFIRMED: 'OSM por sí solo no confirma accesibilidad',
  MISSING_EVIDENCE_REFERENCE: 'Falta referencia a evidencia verificable',
  MISSING_RESTRICTION_VALIDITY: 'Falta detalle o vigencia de restricción temporal',
  INVALID_CERTAINTY_STATE: 'Estado de certeza no válido',
  ALREADY_DEACTIVATED: 'El registro ya está desactivado',
  LAST_ADMIN_PROTECTED: 'Protección del último administrador activo',
  ACCOUNT_INACTIVE: 'Cuenta bloqueada o desactivada',
  GTFS_IMMUTABLE_SOURCE: 'Campos GTFS EMT no editables manualmente',
  INVALID_GTFS_ARCHIVE: 'Archivo ZIP GTFS inválido',
  GTFS_BLOCKING_ERRORS: 'Importación bloqueada por errores de validación',
  IMPORT_NOT_APPLICABLE: 'Importación no aplicable o caducada',
  CONFLICT_REVISION: 'Conflicto de revisión concurrente',
  NOT_FOUND: 'Elemento no encontrado',
  VALIDATION_ERROR: 'Validación rechazada',
};

export function formatLocalDateTime(value: string | null): string {
  if (!value) return 'No disponible';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'Fecha no disponible';
  return new Intl.DateTimeFormat('es-ES', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

export function formatUtcTimestamp(value: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function getAllowedTargetStatuses(
  currentStatus: IncidentStatus,
): readonly IncidentStatus[] {
  return ALLOWED_INCIDENT_TRANSITIONS[currentStatus];
}

export interface TransitionFormDraft {
  toStatus: IncidentStatus;
  closureKind: ClosureKind;
  duplicateOfIncidentId: string;
  reason: string;
  informantResponse: string;
}

export function validateTransitionDraft(
  incident: Pick<AdminIncidentDetail, 'id' | 'status' | 'assignedTo'>,
  draft: TransitionFormDraft,
): string | null {
  const result = validateIncidentTransition({
    incidentId: incident.id,
    currentStatus: incident.status,
    toStatus: draft.toStatus,
    assignedTo: incident.assignedTo,
    closureKind: draft.toStatus === 'closed' ? draft.closureKind : undefined,
    duplicateOfIncidentId:
      draft.toStatus === 'closed' && draft.closureKind === 'duplicate'
        ? draft.duplicateOfIncidentId.trim() || null
        : undefined,
    reason: draft.reason,
    informantResponse: draft.informantResponse,
  });
  return result.ok ? null : result.message;
}

export function validatePublicationDraft(
  visibility: IncidentVisibility,
  publicSummary: string,
  approximateZone: string,
): string | null {
  if (visibility !== 'published') return null;
  if (!publicSummary.trim()) {
    return 'Debes aprobar un resumen público seguro antes de publicar.';
  }
  if (!approximateZone.trim()) {
    return 'Debes indicar una zona aproximada segura antes de publicar.';
  }
  return null;
}

export function canAccessAuditLog(role: AccountRole): boolean {
  return role === 'admin';
}

export function canOperateManagementQueue(role: AccountRole): boolean {
  return role === 'manager' || role === 'admin';
}

export type AuditDateRangeResult =
  { ok: true; from?: string; to?: string } | { ok: false; error: string };

function parseIsoCalendarDate(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

export function buildAuditDateRange(
  fromDate: string,
  toDate: string,
): AuditDateRangeResult {
  const cleanFrom = fromDate.trim();
  const cleanTo = toDate.trim();
  const parsedFrom = cleanFrom ? parseIsoCalendarDate(cleanFrom) : null;
  const parsedTo = cleanTo ? parseIsoCalendarDate(cleanTo) : null;

  if (cleanFrom && !parsedFrom) {
    return { ok: false, error: 'La fecha inicial no es válida.' };
  }
  if (cleanTo && !parsedTo) {
    return { ok: false, error: 'La fecha final no es válida.' };
  }
  if (parsedFrom && parsedTo && parsedFrom > parsedTo) {
    return {
      ok: false,
      error: 'La fecha inicial no puede ser posterior a la fecha final.',
    };
  }

  return {
    ok: true,
    ...(parsedFrom ? { from: `${parsedFrom}T00:00:00.000Z` } : {}),
    ...(parsedTo ? { to: `${parsedTo}T23:59:59.999Z` } : {}),
  };
}
