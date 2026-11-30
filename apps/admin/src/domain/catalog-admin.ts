import {
  isWithinCampusCoverage,
  normalizeCategoryNameKey,
  type AccountStatus,
  type AdminCatalogCategory,
  type AdminCatalogPlace,
  type CatalogIconKey,
  type CatalogWorkflowStatus,
  type CreateCatalogCategoryInput,
  type CreateCatalogPlaceInput,
  type DataHealthDomain,
  type DataSourceSyncStatus,
  type ReviewHealthState,
  type UpdateCatalogCategoryInput,
  type UpdateCatalogPlaceInput,
} from '@unimovil/contracts';
import { resolveNoticeInstantIso, toLocalInputFromIso } from './notices-admin';

export const WORKFLOW_STATUS_LABELS: Readonly<Record<CatalogWorkflowStatus, string>> = {
  draft: 'Borrador privado',
  published: 'Publicado',
  deactivated: 'Desactivado',
};

export const ICON_KEY_LABELS: Readonly<Record<CatalogIconKey, string>> = {
  building: 'Edificio',
  transport: 'Transporte',
  parking: 'Aparcamiento',
  bicycle: 'Bicicletas',
  service: 'Servicio',
  entrance: 'Acceso',
  accessibility: 'Accesibilidad',
  library: 'Biblioteca',
  health: 'Salud',
  info: 'Información',
};

export const HEALTH_STATE_LABELS: Readonly<Record<ReviewHealthState, string>> = {
  current: 'Al día',
  due_soon: 'Próximo a vencer',
  overdue: 'Revisión vencida',
  error: 'Error registrado',
};

export const DATA_DOMAIN_LABELS: Readonly<Record<DataHealthDomain, string>> = {
  places: 'Lugares y edificios',
  accessibility: 'Accesibilidad',
  categories: 'Categorías',
};

export const DATA_SYNC_STATUS_LABELS: Readonly<Record<DataSourceSyncStatus, string>> = {
  ok: 'Correcto',
  warning: 'Con aviso',
  error: 'Error de actualización',
};

export const ACCOUNT_STATUS_LABELS: Readonly<Record<AccountStatus, string>> = {
  active: 'Activa',
  blocked: 'Bloqueada',
  deactivated: 'Desactivada',
};

export interface CategoryFormDraft {
  code: string;
  name: string;
  description: string;
  iconKey: CatalogIconKey | '';
  iconText: string;
  displayOrder: string;
}

export interface PlaceFormDraft {
  categoryId: string;
  name: string;
  description: string;
  aliasesText: string;
  accessNotes: string;
  latitude: string;
  longitude: string;
  sourceName: string;
  sourceReference: string;
  sourceLicense: string;
  checkedAtLocal: string;
  sourceExpiresAtLocal: string;
  originalCheckedAt?: string;
  originalCheckedAtLocal?: string;
  originalSourceExpiresAt?: string | null;
  originalSourceExpiresAtLocal?: string;
  syncErrorMessage: string;
}

export function canMutateSelectedCatalogRecord(state: {
  creatingNew: boolean;
  selectedId: string | null;
  loadedId: string | null;
  loadingDetail: boolean;
}): boolean {
  if (state.creatingNew) return true;
  if (state.loadingDetail) return false;
  return state.selectedId !== null && state.loadedId === state.selectedId;
}

export function createEmptyCategoryDraft(): CategoryFormDraft {
  return {
    code: '',
    name: '',
    description: '',
    iconKey: 'service',
    iconText: 'S',
    displayOrder: '100',
  };
}

export function categoryToFormDraft(category: AdminCatalogCategory): CategoryFormDraft {
  return {
    code: category.code,
    name: category.name,
    description: category.description ?? '',
    iconKey: category.iconKey ?? '',
    iconText: category.iconText,
    displayOrder: String(category.displayOrder),
  };
}

export function validateCategoryFormDraft(
  draft: CategoryFormDraft,
  options: {
    creating: boolean;
    existingCategories: readonly AdminCatalogCategory[];
    editingCategoryId?: string | null;
  },
): string | null {
  if (
    options.creating &&
    !/^[a-z0-9][a-z0-9_-]{1,39}$/.test(draft.code.trim().toLowerCase())
  ) {
    return 'El código debe tener entre 2 y 40 caracteres en minúsculas, números, guiones o guiones bajos.';
  }
  const normalized = normalizeCategoryNameKey(draft.name);
  if (normalized.length < 2 || draft.name.trim().length > 60) {
    return 'El nombre visible de la categoría debe tener entre 2 y 60 caracteres.';
  }
  if (!draft.iconText.trim() || draft.iconText.trim().length > 3) {
    return 'Indica una abreviatura textual accesible de 1 a 3 caracteres.';
  }
  const orderNumber = Number(draft.displayOrder);
  if (!Number.isInteger(orderNumber) || orderNumber < 0 || orderNumber > 9999) {
    return 'El orden visible debe ser un número entero entre 0 y 9999.';
  }
  const duplicate = options.existingCategories.find(
    (item) =>
      item.status !== 'deactivated' &&
      item.id !== options.editingCategoryId &&
      normalizeCategoryNameKey(item.name) === normalized,
  );
  if (duplicate) {
    return `Ya existe una categoría («${duplicate.name}») con el mismo nombre visible.`;
  }
  return null;
}

export function buildCategoryCreatePayload(
  draft: CategoryFormDraft,
): CreateCatalogCategoryInput {
  return {
    code: draft.code.trim().toLowerCase(),
    name: draft.name.trim(),
    description: draft.description.trim() || null,
    iconKey: draft.iconKey || null,
    iconText: draft.iconText.trim(),
    displayOrder: Number(draft.displayOrder),
  };
}

export function buildCategoryUpdatePayload(
  draft: CategoryFormDraft,
  expectedRevision: number,
): UpdateCatalogCategoryInput {
  return {
    expectedRevision,
    name: draft.name.trim(),
    description: draft.description.trim() || null,
    iconKey: draft.iconKey || null,
    iconText: draft.iconText.trim(),
    displayOrder: Number(draft.displayOrder),
  };
}

export function createEmptyPlaceDraft(defaultCategoryId = ''): PlaceFormDraft {
  const checkedAtIso = new Date().toISOString();
  const checkedAtLocal = toLocalInputFromIso(checkedAtIso);
  return {
    categoryId: defaultCategoryId,
    name: '',
    description: '',
    aliasesText: '',
    accessNotes: '',
    latitude: '40.4486',
    longitude: '-3.7262',
    sourceName: 'Revisión interna UniMovil',
    sourceReference: '',
    sourceLicense: 'Revisión interna UniMovil',
    checkedAtLocal,
    sourceExpiresAtLocal: '',
    originalCheckedAt: checkedAtIso,
    originalCheckedAtLocal: checkedAtLocal,
    originalSourceExpiresAt: null,
    originalSourceExpiresAtLocal: '',
    syncErrorMessage: '',
  };
}

export function placeToFormDraft(place: AdminCatalogPlace): PlaceFormDraft {
  const checkedAtLocal = toLocalInputFromIso(place.checkedAt);
  const sourceExpiresAtLocal = toLocalInputFromIso(place.sourceExpiresAt);
  return {
    categoryId: place.categoryId,
    name: place.name,
    description: place.description ?? '',
    aliasesText: place.aliases.join(', '),
    accessNotes: place.accessNotes ?? '',
    latitude: String(place.coordinates.latitude),
    longitude: String(place.coordinates.longitude),
    sourceName: place.sourceName,
    sourceReference: place.sourceReference ?? '',
    sourceLicense: place.sourceLicense ?? '',
    checkedAtLocal,
    sourceExpiresAtLocal,
    originalCheckedAt: place.checkedAt,
    originalCheckedAtLocal: checkedAtLocal,
    originalSourceExpiresAt: place.sourceExpiresAt,
    originalSourceExpiresAtLocal: sourceExpiresAtLocal,
    syncErrorMessage: place.syncErrorMessage ?? '',
  };
}

export function parseCampusCoordinatePair(
  latitudeText: string,
  longitudeText: string,
  optional = false,
):
  | { ok: true; value: { latitude: number; longitude: number } | null }
  | { ok: false; message: string } {
  const latStr = latitudeText.trim();
  const lngStr = longitudeText.trim();
  if (!latStr && !lngStr) {
    return optional
      ? { ok: true, value: null }
      : { ok: false, message: 'Las coordenadas dentro del campus son obligatorias.' };
  }
  if (!latStr || !lngStr) {
    return { ok: false, message: 'Debes indicar latitud y longitud conjuntamente.' };
  }
  const latitude = Number(latStr);
  const longitude = Number(lngStr);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return { ok: false, message: 'Las coordenadas introducidas no son numéricas.' };
  }
  if (!isWithinCampusCoverage({ latitude, longitude })) {
    return {
      ok: false,
      message:
        'Las coordenadas deben situarse dentro de la cobertura del Campus de Moncloa.',
    };
  }
  return { ok: true, value: { latitude, longitude } };
}

export function validatePlaceFormDraft(draft: PlaceFormDraft): string | null {
  if (!draft.categoryId) {
    return 'Debes asignar una categoría activa al lugar.';
  }
  if (draft.name.trim().length < 2 || draft.name.trim().length > 140) {
    return 'El nombre público del lugar debe tener entre 2 y 140 caracteres.';
  }
  const coords = parseCampusCoordinatePair(draft.latitude, draft.longitude, false);
  if (!coords.ok) return coords.message;
  if (draft.sourceName.trim().length < 2) {
    return 'Debes indicar la fuente o método de comprobación.';
  }
  const checkedAtIso = resolveNoticeInstantIso(
    draft.checkedAtLocal,
    draft.originalCheckedAtLocal,
    draft.originalCheckedAt,
  );
  if (!checkedAtIso) {
    return 'La fecha de última comprobación es obligatoria y debe ser válida.';
  }
  if (Date.parse(checkedAtIso) > Date.now() + 5 * 60_000) {
    return 'La fecha de comprobación no puede situarse en el futuro.';
  }
  if (draft.sourceExpiresAtLocal.trim()) {
    const expiresIso = resolveNoticeInstantIso(
      draft.sourceExpiresAtLocal,
      draft.originalSourceExpiresAtLocal,
      draft.originalSourceExpiresAt,
    );
    if (!expiresIso || Date.parse(expiresIso) <= Date.parse(checkedAtIso)) {
      return 'La vigencia indicada por la fuente debe ser posterior a la comprobación.';
    }
  }
  return null;
}

function parseAliases(aliasesText: string): string[] {
  return aliasesText
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 12);
}

export function buildPlaceCreatePayload(
  draft: PlaceFormDraft,
): CreateCatalogPlaceInput {
  const coords = parseCampusCoordinatePair(draft.latitude, draft.longitude, false);
  if (!coords.ok || !coords.value) {
    throw new Error('Las coordenadas del lugar son inválidas.');
  }
  const checkedAt = resolveNoticeInstantIso(
    draft.checkedAtLocal,
    draft.originalCheckedAtLocal,
    draft.originalCheckedAt,
  );
  const sourceExpiresAt = draft.sourceExpiresAtLocal.trim()
    ? resolveNoticeInstantIso(
        draft.sourceExpiresAtLocal,
        draft.originalSourceExpiresAtLocal,
        draft.originalSourceExpiresAt,
      )
    : null;
  if (!checkedAt) throw new Error('La fecha de comprobación no es válida.');

  return {
    categoryId: draft.categoryId,
    name: draft.name.trim(),
    description: draft.description.trim() || null,
    aliases: parseAliases(draft.aliasesText),
    accessNotes: draft.accessNotes.trim() || null,
    coordinates: coords.value,
    sourceName: draft.sourceName.trim(),
    sourceReference: draft.sourceReference.trim() || null,
    sourceLicense: draft.sourceLicense.trim() || null,
    checkedAt,
    sourceExpiresAt,
  };
}

export function buildPlaceUpdatePayload(
  draft: PlaceFormDraft,
  expectedRevision: number,
): UpdateCatalogPlaceInput {
  const base = buildPlaceCreatePayload(draft);
  return {
    expectedRevision,
    ...base,
    syncErrorMessage: draft.syncErrorMessage.trim() || null,
  };
}
