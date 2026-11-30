import {
  isWithinCampusCoverage,
  validateNoticeRoutingImpact,
  validateNoticeValidityWindow,
  type AdminNoticeSummary,
  type CreateAdminNoticeInput,
  type NoticeCategory,
  type NoticeCoordinates,
  type NoticeEffectiveState,
  type NoticePriority,
  type NoticeStatus,
  type UpdateAdminNoticeInput,
} from '@unimovil/contracts';

export const NOTICE_CATEGORY_LABELS: Readonly<Record<NoticeCategory, string>> = {
  closure: 'Cierre u obra',
  accessibility: 'Accesibilidad',
  transit: 'Transporte y paradas',
  event: 'Evento en el campus',
  maintenance: 'Mantenimiento',
  general: 'Aviso general',
};

export const NOTICE_PRIORITY_LABELS: Readonly<Record<NoticePriority, string>> = {
  high: 'Alta',
  medium: 'Media',
  low: 'Baja',
};

export const NOTICE_STATUS_LABELS: Readonly<Record<NoticeStatus, string>> = {
  draft: 'Borrador',
  published: 'Publicado',
  withdrawn: 'Retirado',
};

export const NOTICE_EFFECTIVE_STATE_LABELS: Readonly<
  Record<NoticeEffectiveState, string>
> = {
  draft: 'Borrador privado',
  scheduled: 'Programado',
  active: 'Activo en público',
  expired: 'Caducado',
  withdrawn: 'Retirado',
};

export interface NoticeFormDraft {
  title: string;
  summary: string;
  body: string;
  category: NoticeCategory;
  priority: NoticePriority;
  affectedZone: string;
  placeId: string;
  transitLine: string;
  latitude: string;
  longitude: string;
  sourceName: string;
  sourceReference: string;
  startsAtLocal: string;
  expiresAtLocal: string;
  originalStartsAt?: string | null;
  originalStartsAtLocal?: string;
  originalExpiresAt?: string | null;
  originalExpiresAtLocal?: string;
  isRestriction: boolean;
  affectsRouting: boolean;
  routeImpactNote: string;
}

export function toLocalInputFromIso(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function toIsoFromLocalInput(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

/**
 * Preserves the original UTC instant (including seconds/milliseconds) when the
 * administrator did not modify the local minute-precision input value (RTF 05).
 */
export function resolveNoticeInstantIso(
  localValue: string,
  originalLocalValue?: string,
  originalIso?: string | null,
): string | null {
  const trimmed = localValue.trim();
  if (
    originalIso &&
    originalLocalValue !== undefined &&
    trimmed === originalLocalValue.trim()
  ) {
    return originalIso;
  }
  return toIsoFromLocalInput(trimmed);
}

export interface NoticeSelectionGuardState {
  creatingNew: boolean;
  selectedNoticeId: string | null;
  loadedNotice: Pick<AdminNoticeSummary, 'id'> | null;
  loadingDetail: boolean;
}

export function canMutateSelectedNotice(state: NoticeSelectionGuardState): boolean {
  if (state.creatingNew) return true;
  if (state.loadingDetail) return false;
  return (
    state.selectedNoticeId !== null &&
    state.loadedNotice !== null &&
    state.loadedNotice.id === state.selectedNoticeId
  );
}

/**
 * Coordinates asynchronous detail loads so stale responses from an earlier
 * selection cannot overwrite a newer selection in the form (RTF 01).
 */
export function createLatestNoticeLoader(
  fetchDetail: (noticeId: string, signal?: AbortSignal) => Promise<AdminNoticeSummary>,
  callbacks: {
    onLoadStart: (noticeId: string) => void;
    onLoadSuccess: (notice: AdminNoticeSummary) => void;
    onLoadError: (cause: unknown) => void;
    onLoadSettled: () => void;
  },
) {
  let latestToken = 0;
  let activeController: AbortController | null = null;

  return {
    cancel() {
      latestToken += 1;
      activeController?.abort();
      activeController = null;
    },
    async load(noticeId: string): Promise<void> {
      latestToken += 1;
      const token = latestToken;
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      callbacks.onLoadStart(noticeId);
      try {
        const notice = await fetchDetail(noticeId, controller.signal);
        if (token !== latestToken) return;
        callbacks.onLoadSuccess(notice);
      } catch (cause) {
        if (token !== latestToken || controller.signal.aborted) return;
        callbacks.onLoadError(cause);
      } finally {
        if (token === latestToken) {
          callbacks.onLoadSettled();
        }
      }
    },
  };
}

export function createEmptyNoticeDraft(now: Date = new Date()): NoticeFormDraft {
  return {
    title: '',
    summary: '',
    body: '',
    category: 'closure',
    priority: 'high',
    affectedZone: '',
    placeId: '',
    transitLine: '',
    latitude: '',
    longitude: '',
    sourceName: '',
    sourceReference: '',
    startsAtLocal: toLocalInputFromIso(now.toISOString()),
    expiresAtLocal: '',
    originalStartsAt: null,
    originalStartsAtLocal: '',
    originalExpiresAt: null,
    originalExpiresAtLocal: '',
    isRestriction: true,
    affectsRouting: false,
    routeImpactNote: '',
  };
}

export function noticeToFormDraft(notice: AdminNoticeSummary): NoticeFormDraft {
  const startsAtLocal = toLocalInputFromIso(notice.startsAt);
  const expiresAtLocal = toLocalInputFromIso(notice.expiresAt);
  return {
    title: notice.title,
    summary: notice.summary,
    body: notice.body,
    category: notice.category,
    priority: notice.priority,
    affectedZone: notice.affectedZone,
    placeId: notice.placeId ?? '',
    transitLine: notice.transitLine ?? '',
    latitude: notice.coordinates ? String(notice.coordinates.latitude) : '',
    longitude: notice.coordinates ? String(notice.coordinates.longitude) : '',
    sourceName: notice.sourceName,
    sourceReference: notice.sourceReference ?? '',
    startsAtLocal,
    expiresAtLocal,
    originalStartsAt: notice.startsAt,
    originalStartsAtLocal: startsAtLocal,
    originalExpiresAt: notice.expiresAt,
    originalExpiresAtLocal: expiresAtLocal,
    isRestriction: notice.isRestriction,
    affectsRouting: notice.affectsRouting,
    routeImpactNote: notice.routeImpactNote ?? '',
  };
}

function parseOptionalCoordinates(
  latitudeRaw: string,
  longitudeRaw: string,
):
  { ok: true; coordinates: NoticeCoordinates | null } | { ok: false; message: string } {
  const latTrimmed = latitudeRaw.trim();
  const lngTrimmed = longitudeRaw.trim();
  if (!latTrimmed && !lngTrimmed) {
    return { ok: true, coordinates: null };
  }
  if (!latTrimmed || !lngTrimmed) {
    return {
      ok: false,
      message: 'Debes indicar tanto la latitud como la longitud, o dejar ambas vacías.',
    };
  }
  const latitude = Number(latTrimmed);
  const longitude = Number(lngTrimmed);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return { ok: false, message: 'Las coordenadas indicadas no son numéricas.' };
  }
  const coordinates = { latitude, longitude };
  if (!isWithinCampusCoverage(coordinates)) {
    return {
      ok: false,
      message:
        'Las coordenadas del aviso deben estar dentro de la cobertura aproximada del campus.',
    };
  }
  return { ok: true, coordinates };
}

export function validateNoticeFormDraft(draft: NoticeFormDraft): string | null {
  if (!draft.title.trim()) return 'El título del aviso es obligatorio.';
  if (!draft.summary.trim()) return 'El resumen público del aviso es obligatorio.';
  if (!draft.body.trim()) return 'La descripción detallada del aviso es obligatoria.';
  if (!draft.affectedZone.trim()) return 'La zona afectada es obligatoria.';
  if (!draft.sourceName.trim()) {
    return 'La fuente u origen del aviso es obligatoria.';
  }

  const startsAt = resolveNoticeInstantIso(
    draft.startsAtLocal,
    draft.originalStartsAtLocal,
    draft.originalStartsAt,
  );
  if (!startsAt) return 'La fecha de inicio de vigencia es obligatoria y válida.';
  const expiresAt = draft.expiresAtLocal.trim()
    ? resolveNoticeInstantIso(
        draft.expiresAtLocal,
        draft.originalExpiresAtLocal,
        draft.originalExpiresAt,
      )
    : null;
  if (draft.expiresAtLocal.trim() && !expiresAt) {
    return 'La fecha de caducidad indicada no es válida.';
  }

  const windowCheck = validateNoticeValidityWindow(startsAt, expiresAt);
  if (!windowCheck.ok) return windowCheck.message;

  const coordsCheck = parseOptionalCoordinates(draft.latitude, draft.longitude);
  if (!coordsCheck.ok) return coordsCheck.message;

  const routingCheck = validateNoticeRoutingImpact({
    isRestriction: draft.isRestriction,
    affectsRouting: draft.affectsRouting,
    placeId: draft.placeId.trim() || null,
    coordinates: coordsCheck.coordinates,
    routeImpactNote: draft.routeImpactNote.trim() || null,
  });
  if (!routingCheck.ok) return routingCheck.message;

  return null;
}

export function buildNoticeCreatePayload(
  draft: NoticeFormDraft,
): CreateAdminNoticeInput {
  const coordsResult = parseOptionalCoordinates(draft.latitude, draft.longitude);
  const startsAt = resolveNoticeInstantIso(
    draft.startsAtLocal,
    draft.originalStartsAtLocal,
    draft.originalStartsAt,
  );
  const expiresAt = draft.expiresAtLocal.trim()
    ? resolveNoticeInstantIso(
        draft.expiresAtLocal,
        draft.originalExpiresAtLocal,
        draft.originalExpiresAt,
      )
    : null;

  if (!coordsResult.ok || !startsAt) {
    throw new Error('Formulario de aviso incompleto o inválido.');
  }

  return {
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    body: draft.body.trim(),
    category: draft.category,
    priority: draft.priority,
    affectedZone: draft.affectedZone.trim(),
    placeId: draft.placeId.trim() || null,
    transitLine: draft.transitLine.trim() || null,
    coordinates: coordsResult.coordinates,
    sourceName: draft.sourceName.trim(),
    sourceReference: draft.sourceReference.trim() || null,
    startsAt,
    expiresAt,
    isRestriction: draft.isRestriction,
    affectsRouting: draft.affectsRouting,
    routeImpactNote: draft.routeImpactNote.trim() || null,
  };
}

export function buildNoticeUpdatePayload(
  expectedRevision: number,
  draft: NoticeFormDraft,
): UpdateAdminNoticeInput {
  return {
    expectedRevision,
    ...buildNoticeCreatePayload(draft),
  };
}
