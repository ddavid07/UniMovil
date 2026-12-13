import { useDraftGuard } from './useDraftGuard';
import { adminFailure } from '../api/admin-client';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  catalogIconKeys,
  catalogWorkflowStatuses,
  type AdminCatalogCategory,
  type AdminCatalogPlace,
  type CatalogWorkflowStatus,
} from '@unimovil/contracts';
import { AdminApiError, adminApiClient } from '../api/admin-client';
import { createLatestRequestLoader } from '../domain/async-loader';
import {
  ICON_KEY_LABELS,
  WORKFLOW_STATUS_LABELS,
  buildCategoryCreatePayload,
  buildCategoryUpdatePayload,
  buildPlaceCreatePayload,
  buildPlaceUpdatePayload,
  canMutateSelectedCatalogRecord,
  categoryToFormDraft,
  createEmptyCategoryDraft,
  createEmptyPlaceDraft,
  placeToFormDraft,
  validateCategoryFormDraft,
  validatePlaceFormDraft,
  type CategoryFormDraft,
  type PlaceFormDraft,
} from '../domain/catalog-admin';
import { formatLocalDateTime } from '../domain/incident-admin';

interface CatalogManagementViewProps {
  onStatusNotice: (message: string) => void;
  onSessionExpired: () => void;
}

type CatalogTab = 'places' | 'categories';

export function CatalogManagementView({
  onStatusNotice,
  onSessionExpired,
}: CatalogManagementViewProps) {
  const [activeTab, setActiveTab] = useState<CatalogTab>('places');

  // Shared categories catalog (needed both by Categories tab and Place category selector)
  const [categories, setCategories] = useState<readonly AdminCatalogCategory[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [categoriesError, setCategoriesError] = useState<ReturnType<
    typeof adminFailure
  > | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const categoryGuard = useDraftGuard();
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [categoryDraft, setCategoryDraft] = useState<CategoryFormDraft>(() =>
    createEmptyCategoryDraft(),
  );
  const [categoryDeactivateReason, setCategoryDeactivateReason] = useState('');
  const [categoryActionError, setCategoryActionError] = useState('');

  // Places management state
  const [placeStatusFilter, setPlaceStatusFilter] = useState<
    CatalogWorkflowStatus | ''
  >('');
  const [placeCategoryFilter, setPlaceCategoryFilter] = useState('');
  const [placeOverdueOnly, setPlaceOverdueOnly] = useState(false);
  const [placeSearch, setPlaceSearch] = useState('');
  const [placePage, setPlacePage] = useState(1);

  const [places, setPlaces] = useState<readonly AdminCatalogPlace[]>([]);
  const [totalPlaces, setTotalPlaces] = useState(0);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [placesError, setPlacesError] = useState<ReturnType<
    typeof adminFailure
  > | null>(null);

  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [selectedPlace, setSelectedPlace] = useState<AdminCatalogPlace | null>(null);
  const [loadingPlaceDetail, setLoadingPlaceDetail] = useState(false);
  const placeGuard = useDraftGuard();
  const [creatingPlace, setCreatingPlace] = useState(false);
  const [placeDraft, setPlaceDraft] = useState<PlaceFormDraft>(() =>
    createEmptyPlaceDraft(),
  );
  const [placeDeactivateReason, setPlaceDeactivateReason] = useState('');
  const [placeActionError, setPlaceActionError] = useState('');
  const [showPublicPreview, setShowPublicPreview] = useState(true);
  const [busyAction, setBusyAction] = useState('');

  const handleUnauthorized = useCallback(
    (cause: unknown) => {
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
    },
    [onSessionExpired],
  );

  const loadCategories = useCallback(async () => {
    setLoadingCategories(true);
    setCategoriesError(null);
    try {
      const response = await adminApiClient.listCatalogCategories({ limit: 100 });
      setCategories(response.categories);
    } catch (cause) {
      handleUnauthorized(cause);
      setCategoriesError(adminFailure(cause));
      setCategories([]);
    } finally {
      setLoadingCategories(false);
    }
  }, [handleUnauthorized]);

  const loadPlaces = useCallback(async () => {
    setLoadingPlaces(true);
    setPlacesError(null);
    try {
      const response = await adminApiClient.listCatalogPlaces({
        status: placeStatusFilter || undefined,
        categoryId: placeCategoryFilter || undefined,
        overdueOnly: placeOverdueOnly ? 'true' : undefined,
        search: placeSearch.trim() || undefined,
        page: placePage,
        limit: 25,
      });
      setPlaces(response.places);
      setTotalPlaces(response.total);
    } catch (cause) {
      handleUnauthorized(cause);
      setPlacesError(adminFailure(cause));
      setPlaces([]);
    } finally {
      setLoadingPlaces(false);
    }
  }, [
    handleUnauthorized,
    placeCategoryFilter,
    placeOverdueOnly,
    placePage,
    placeSearch,
    placeStatusFilter,
  ]);

  const placeDetailLoader = useMemo(
    () =>
      createLatestRequestLoader((signal, placeId: string) =>
        adminApiClient.getCatalogPlaceDetail(placeId, undefined, signal),
      ),
    [],
  );

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    void loadPlaces();
  }, [loadPlaces]);

  useEffect(() => {
    if (creatingPlace || !selectedPlaceId) {
      placeDetailLoader.invalidate();
      setLoadingPlaceDetail(false);
      if (!selectedPlaceId) setSelectedPlace(null);
      return;
    }

    let cancelled = false;
    setLoadingPlaceDetail(true);
    setPlaceActionError('');
    void placeDetailLoader
      .load(selectedPlaceId)
      .then((result) => {
        if (cancelled || result.stale) return;
        setSelectedPlace(result.value.place);
        setPlaceDraft(placeToFormDraft(result.value.place));
        setPlaceDeactivateReason('');
      })
      .catch((cause) => {
        if (
          cancelled ||
          (cause instanceof DOMException && cause.name === 'AbortError')
        ) {
          return;
        }
        handleUnauthorized(cause);
        setPlaceActionError(adminFailure(cause).message);
      })
      .finally(() => {
        if (!cancelled) setLoadingPlaceDetail(false);
      });

    return () => {
      cancelled = true;
      placeDetailLoader.invalidate();
    };
  }, [creatingPlace, handleUnauthorized, placeDetailLoader, selectedPlaceId]);

  const selectedCategory = useMemo(
    () => categories.find((item) => item.id === selectedCategoryId) ?? null,
    [categories, selectedCategoryId],
  );

  const selectableCategories = useMemo(
    () => categories.filter((item) => item.status !== 'deactivated'),
    [categories],
  );

  const canMutatePlace = canMutateSelectedCatalogRecord({
    creatingNew: creatingPlace,
    selectedId: selectedPlaceId,
    loadedId: selectedPlace?.id ?? null,
    loadingDetail: loadingPlaceDetail,
  });

  function startNewPlace() {
    if (!placeGuard.replace()) return;
    setCreatingPlace(true);
    setSelectedPlaceId(null);
    setSelectedPlace(null);
    setPlaceActionError('');
    setPlaceDeactivateReason('');
    const firstActiveCategory = selectableCategories.find(
      (item) => item.status === 'published',
    );
    setPlaceDraft(
      createEmptyPlaceDraft(
        firstActiveCategory?.id ?? selectableCategories[0]?.id ?? '',
      ),
    );
  }

  function startNewCategory() {
    if (!categoryGuard.replace()) return;
    setCreatingCategory(true);
    setSelectedCategoryId(null);
    setCategoryActionError('');
    setCategoryDeactivateReason('');
    setCategoryDraft(createEmptyCategoryDraft());
  }

  async function handleSavePlace(event: FormEvent) {
    event.preventDefault();
    if (creatingPlace && !placeGuard.canCreate()) return;
    if (!canMutatePlace) return;
    setPlaceActionError('');
    const validationError = validatePlaceFormDraft(placeDraft);
    if (validationError) {
      setPlaceActionError(validationError);
      return;
    }
    setBusyAction('save-place');
    try {
      if (creatingPlace) {
        const response = await adminApiClient.createCatalogPlace(
          buildPlaceCreatePayload(placeDraft),
        );
        setCreatingPlace(false);
        setSelectedPlaceId(response.place.id);
        setSelectedPlace(response.place);
        placeGuard.clear();
        setPlaceDraft(placeToFormDraft(response.place));
        onStatusNotice('Borrador de lugar creado. Todavía no es visible públicamente.');
      } else if (selectedPlace) {
        const response = await adminApiClient.updateCatalogPlace(
          selectedPlace.id,
          buildPlaceUpdatePayload(placeDraft, selectedPlace.revision),
        );
        setSelectedPlace(response.place);
        placeGuard.clear();
        setPlaceDraft(placeToFormDraft(response.place));
        onStatusNotice(
          response.place.status === 'published'
            ? 'Nueva revisión preparada en borrador sin alterar la información pública vigente hasta publicar.'
            : 'Borrador de lugar actualizado.',
        );
      }
      await loadPlaces();
    } catch (cause) {
      if (creatingPlace) placeGuard.failed(cause);
      handleUnauthorized(cause);
      setPlaceActionError(adminFailure(cause).message);
    } finally {
      setBusyAction('');
    }
  }

  async function handlePublishPlace() {
    if (!selectedPlace || !canMutatePlace) return;
    setBusyAction('publish-place');
    setPlaceActionError('');
    try {
      const response = await adminApiClient.publishCatalogPlace(
        selectedPlace.id,
        selectedPlace.revision,
      );
      setSelectedPlace(response.place);
      placeGuard.clear();
      setPlaceDraft(placeToFormDraft(response.place));
      onStatusNotice('Lugar publicado en la proyección pública del campus.');
      await loadPlaces();
    } catch (cause) {
      handleUnauthorized(cause);
      setPlaceActionError(adminFailure(cause).message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleDeactivatePlace() {
    if (!selectedPlace || !canMutatePlace) return;
    if (placeDeactivateReason.trim().length < 3) {
      setPlaceActionError('Indica un motivo obligatorio para desactivar el lugar.');
      return;
    }
    setBusyAction('deactivate-place');
    setPlaceActionError('');
    try {
      const response = await adminApiClient.deactivateCatalogPlace(
        selectedPlace.id,
        selectedPlace.revision,
        placeDeactivateReason.trim(),
      );
      setSelectedPlace(response.place);
      placeGuard.clear();
      setPlaceDraft(placeToFormDraft(response.place));
      setPlaceDeactivateReason('');
      onStatusNotice(
        'Lugar desactivado lógicamente. Se conservan su historial y referencias guardadas.',
      );
      await loadPlaces();
    } catch (cause) {
      handleUnauthorized(cause);
      setPlaceActionError(adminFailure(cause).message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleSaveCategory(event: FormEvent) {
    event.preventDefault();
    if (creatingCategory && !categoryGuard.canCreate()) return;
    setCategoryActionError('');
    const validationError = validateCategoryFormDraft(categoryDraft, {
      creating: creatingCategory,
      existingCategories: categories,
      editingCategoryId: selectedCategory?.id ?? null,
    });
    if (validationError) {
      setCategoryActionError(validationError);
      return;
    }
    setBusyAction('save-category');
    try {
      if (creatingCategory) {
        const response = await adminApiClient.createCatalogCategory(
          buildCategoryCreatePayload(categoryDraft),
        );
        setCreatingCategory(false);
        setSelectedCategoryId(response.category.id);
        categoryGuard.clear();
        setCategoryDraft(categoryToFormDraft(response.category));
        onStatusNotice(
          'Categoría creada como borrador. Publícala para hacerla visible.',
        );
      } else if (selectedCategory) {
        const response = await adminApiClient.updateCatalogCategory(
          selectedCategory.id,
          buildCategoryUpdatePayload(categoryDraft, selectedCategory.revision),
        );
        categoryGuard.clear();
        setCategoryDraft(categoryToFormDraft(response.category));
        onStatusNotice(
          response.category.status === 'published'
            ? 'Cambio de categoría guardado como borrador pendiente de publicación.'
            : 'Borrador de categoría actualizado.',
        );
      }
      await loadCategories();
    } catch (cause) {
      if (creatingCategory) categoryGuard.failed(cause);
      handleUnauthorized(cause);
      setCategoryActionError(adminFailure(cause).message);
    } finally {
      setBusyAction('');
    }
  }

  async function handlePublishCategory() {
    if (!selectedCategory) return;
    setBusyAction('publish-category');
    setCategoryActionError('');
    try {
      const response = await adminApiClient.publishCatalogCategory(
        selectedCategory.id,
        selectedCategory.revision,
      );
      categoryGuard.clear();
      setCategoryDraft(categoryToFormDraft(response.category));
      onStatusNotice('Categoría publicada y visible en la leyenda del catálogo.');
      await Promise.all([loadCategories(), loadPlaces()]);
    } catch (cause) {
      handleUnauthorized(cause);
      setCategoryActionError(adminFailure(cause).message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleDeactivateCategory() {
    if (!selectedCategory) return;
    if (categoryDeactivateReason.trim().length < 3) {
      setCategoryActionError(
        'Debes indicar un motivo obligatorio para desactivar la categoría.',
      );
      return;
    }
    setBusyAction('deactivate-category');
    setCategoryActionError('');
    try {
      const response = await adminApiClient.deactivateCatalogCategory(
        selectedCategory.id,
        selectedCategory.revision,
        categoryDeactivateReason.trim(),
      );
      categoryGuard.clear();
      setCategoryDraft(categoryToFormDraft(response.category));
      setCategoryDeactivateReason('');
      onStatusNotice('Categoría desactivada lógicamente sin eliminar su historial.');
      await loadCategories();
    } catch (cause) {
      handleUnauthorized(cause);
      setCategoryActionError(adminFailure(cause).message);
    } finally {
      setBusyAction('');
    }
  }

  const placeReadOnly = !creatingPlace && selectedPlace?.status === 'deactivated';
  const categoryReadOnly =
    !creatingCategory && selectedCategory?.status === 'deactivated';

  return (
    <section aria-labelledby="catalog-management-title" className="section-stack">
      <div className="card">
        <div className="pagination-bar" style={{ marginTop: 0 }}>
          <div>
            <h2 id="catalog-management-title" style={{ margin: 0 }}>
              Catálogo de lugares y categorías
            </h2>
            <p className="muted-text" style={{ margin: '0.25rem 0 0' }}>
              Los borradores y ediciones pendientes no alteran los datos públicos hasta
              su publicación explícita (HU-070, HU-071).
            </p>
          </div>
          <div className="button-row">
            <button
              type="button"
              className="button button-secondary"
              aria-pressed={activeTab === 'places'}
              onClick={() => setActiveTab('places')}
            >
              Edificios y lugares ({totalPlaces})
            </button>
            <button
              type="button"
              className="button button-secondary"
              aria-pressed={activeTab === 'categories'}
              onClick={() => setActiveTab('categories')}
            >
              Categorías ({categories.length})
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'places' ? (
        <div className="queue-layout">
          <div className="card">
            <div
              className="pagination-bar"
              style={{ marginTop: 0, marginBottom: '0.75rem' }}
            >
              <h3 style={{ margin: 0 }}>Lugares registrados</h3>
              <button
                type="button"
                className="button button-primary"
                onClick={startNewPlace}
              >
                Nuevo lugar
              </button>
            </div>

            <div className="filters-grid">
              <div className="field">
                <label htmlFor="place-filter-status">Estado editorial</label>
                <select
                  id="place-filter-status"
                  value={placeStatusFilter}
                  onChange={(event) => {
                    setPlaceStatusFilter(
                      event.target.value as CatalogWorkflowStatus | '',
                    );
                    setPlacePage(1);
                  }}
                >
                  <option value="">Todos</option>
                  {catalogWorkflowStatuses.map((status) => (
                    <option key={status} value={status}>
                      {WORKFLOW_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="place-filter-category">Categoría</label>
                <select
                  id="place-filter-category"
                  value={placeCategoryFilter}
                  onChange={(event) => {
                    setPlaceCategoryFilter(event.target.value);
                    setPlacePage(1);
                  }}
                >
                  <option value="">Todas</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="place-filter-search">Buscar</label>
                <input
                  id="place-filter-search"
                  type="search"
                  value={placeSearch}
                  placeholder="Nombre o código público"
                  onChange={(event) => {
                    setPlaceSearch(event.target.value);
                    setPlacePage(1);
                  }}
                />
              </div>

              <label className="checkbox-field" htmlFor="place-filter-overdue">
                <input
                  id="place-filter-overdue"
                  type="checkbox"
                  checked={placeOverdueOnly}
                  onChange={(event) => {
                    setPlaceOverdueOnly(event.target.checked);
                    setPlacePage(1);
                  }}
                />
                Solo revisión vencida (&gt;365 días)
              </label>
            </div>

            {placesError ? (
              <div role="alert" className="alert-error">
                <p style={{ margin: '0 0 0.5rem' }}>{placesError.message}</p>
                {placesError.retryable ? (
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => void loadPlaces()}
                  >
                    Reintentar carga
                  </button>
                ) : null}
              </div>
            ) : null}

            {loadingPlaces ? (
              <p aria-live="polite" className="muted-text">
                Cargando lugares del catálogo...
              </p>
            ) : places.length === 0 ? (
              <div className="alert-info">
                No hay lugares que coincidan con los filtros seleccionados.
              </div>
            ) : (
              <div className="queue-list">
                {places.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="queue-item-button"
                    aria-current={
                      !creatingPlace && selectedPlaceId === item.id ? 'true' : undefined
                    }
                    onClick={() => {
                      if (!placeGuard.replace()) return;
                      setCreatingPlace(false);
                      setSelectedPlaceId(item.id);
                    }}
                  >
                    <div
                      className="badge-row"
                      style={{ justifyContent: 'space-between' }}
                    >
                      <strong>{item.name}</strong>
                      <span
                        className={`badge ${item.isOverdue ? 'badge-warning' : ''}`}
                      >
                        {WORKFLOW_STATUS_LABELS[item.status]}
                      </span>
                    </div>
                    <div className="badge-row">
                      <span className="badge">{item.categoryName}</span>
                      {item.hasPendingChanges && item.status === 'published' ? (
                        <span className="badge">Cambios sin publicar</span>
                      ) : null}
                      {item.isOverdue ? (
                        <span className="badge badge-danger">Revisión vencida</span>
                      ) : null}
                    </div>
                    <div className="muted-text">
                      Código: {item.publicId} · Comprobado:{' '}
                      {formatLocalDateTime(item.checkedAt)}
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="pagination-bar">
              <button
                type="button"
                className="button button-secondary"
                disabled={placePage <= 1 || loadingPlaces}
                onClick={() => setPlacePage((current) => Math.max(1, current - 1))}
              >
                Anterior
              </button>
              <span className="muted-text">Página {placePage}</span>
              <button
                type="button"
                className="button button-secondary"
                disabled={placePage * 25 >= totalPlaces || loadingPlaces}
                onClick={() => setPlacePage((current) => current + 1)}
              >
                Siguiente
              </button>
            </div>
          </div>

          <div className="card">
            {loadingPlaceDetail ? (
              <p aria-live="polite" className="muted-text">
                Cargando ficha del lugar...
              </p>
            ) : !creatingPlace && !selectedPlace ? (
              <p className="muted-text">
                Selecciona un lugar del listado para editar, previsualizar, publicar o
                desactivar, o pulsa «Nuevo lugar» para crear un borrador.
              </p>
            ) : (
              <form
                {...placeGuard.fields}
                className="section-stack"
                onSubmit={(event) => void handleSavePlace(event)}
              >
                <div className="pagination-bar" style={{ marginTop: 0 }}>
                  <div>
                    <h3 style={{ margin: 0 }}>
                      {creatingPlace ? 'Nuevo borrador de lugar' : selectedPlace?.name}
                    </h3>
                    {selectedPlace ? (
                      <p className="muted-text" style={{ margin: '0.2rem 0 0' }}>
                        {selectedPlace.publicId} · Rev. {selectedPlace.revision} ·{' '}
                        {WORKFLOW_STATUS_LABELS[selectedPlace.status]}
                        {selectedPlace.hasPendingChanges &&
                        selectedPlace.status === 'published'
                          ? ' (con revisión sin publicar)'
                          : ''}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="button button-secondary"
                    aria-expanded={showPublicPreview}
                    onClick={() => setShowPublicPreview((current) => !current)}
                  >
                    {showPublicPreview
                      ? 'Ocultar vista previa'
                      : 'Vista previa pública'}
                  </button>
                </div>

                {showPublicPreview ? (
                  <aside
                    className="notice-preview-card"
                    aria-label="Vista previa pública"
                  >
                    <strong>Proyección pública vigente</strong>
                    {creatingPlace ? (
                      <p className="muted-text" style={{ margin: '0.35rem 0 0' }}>
                        Un borrador nuevo no aparece en web ni móvil hasta publicarse
                        expresamente.
                      </p>
                    ) : selectedPlace?.status === 'deactivated' ? (
                      <p className="muted-text" style={{ margin: '0.35rem 0 0' }}>
                        Desactivado ({selectedPlace.deactivationReason}). Excluido de
                        búsquedas activas y rutas nuevas; conserva historial.
                      </p>
                    ) : selectedPlace?.publishedSnapshot ? (
                      <div style={{ marginTop: '0.4rem' }}>
                        <div>
                          <strong>{selectedPlace.publishedSnapshot.name}</strong> (
                          {selectedPlace.publishedSnapshot.categoryName})
                        </div>
                        <div className="muted-text">
                          Fuente: {selectedPlace.publishedSnapshot.sourceName} ·
                          Comprobado el{' '}
                          {formatLocalDateTime(
                            selectedPlace.publishedSnapshot.checkedAt,
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="muted-text" style={{ margin: '0.35rem 0 0' }}>
                        Sin versión publicada actualmente (solo borrador).
                      </p>
                    )}
                  </aside>
                ) : null}

                {placeActionError ? (
                  <div role="alert" className="alert-error">
                    {placeActionError}
                  </div>
                ) : null}

                <div className="filters-grid">
                  <div className="field">
                    <label htmlFor="place-form-name">Nombre público *</label>
                    <input
                      id="place-form-name"
                      type="text"
                      disabled={placeReadOnly}
                      value={placeDraft.name}
                      onChange={(event) =>
                        setPlaceDraft((current) => ({
                          ...current,
                          name: event.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="place-form-category">Categoría *</label>
                    <select
                      id="place-form-category"
                      disabled={placeReadOnly}
                      value={placeDraft.categoryId}
                      onChange={(event) =>
                        setPlaceDraft((current) => ({
                          ...current,
                          categoryId: event.target.value,
                        }))
                      }
                    >
                      <option value="">Selecciona categoría</option>
                      {selectableCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name} ({WORKFLOW_STATUS_LABELS[cat.status]})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="place-form-lat">Latitud (Moncloa) *</label>
                    <input
                      id="place-form-lat"
                      type="text"
                      disabled={placeReadOnly}
                      value={placeDraft.latitude}
                      onChange={(event) =>
                        setPlaceDraft((current) => ({
                          ...current,
                          latitude: event.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="place-form-lng">Longitud (Moncloa) *</label>
                    <input
                      id="place-form-lng"
                      type="text"
                      disabled={placeReadOnly}
                      value={placeDraft.longitude}
                      onChange={(event) =>
                        setPlaceDraft((current) => ({
                          ...current,
                          longitude: event.target.value,
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="place-form-desc">Descripción pública opcional</label>
                  <textarea
                    id="place-form-desc"
                    rows={2}
                    disabled={placeReadOnly}
                    value={placeDraft.description}
                    onChange={(event) =>
                      setPlaceDraft((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                  />
                </div>

                <div className="filters-grid">
                  <div className="field">
                    <label htmlFor="place-form-aliases">Alias o códigos (coma)</label>
                    <input
                      id="place-form-aliases"
                      type="text"
                      disabled={placeReadOnly}
                      value={placeDraft.aliasesText}
                      onChange={(event) =>
                        setPlaceDraft((current) => ({
                          ...current,
                          aliasesText: event.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="place-form-access">Notas de acceso</label>
                    <input
                      id="place-form-access"
                      type="text"
                      disabled={placeReadOnly}
                      value={placeDraft.accessNotes}
                      onChange={(event) =>
                        setPlaceDraft((current) => ({
                          ...current,
                          accessNotes: event.target.value,
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="filters-grid">
                  <div className="field">
                    <label htmlFor="place-form-source">Fuente o método *</label>
                    <input
                      id="place-form-source"
                      type="text"
                      disabled={placeReadOnly}
                      value={placeDraft.sourceName}
                      onChange={(event) =>
                        setPlaceDraft((current) => ({
                          ...current,
                          sourceName: event.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="place-form-ref">Referencia de fuente</label>
                    <input
                      id="place-form-ref"
                      type="text"
                      disabled={placeReadOnly}
                      value={placeDraft.sourceReference}
                      onChange={(event) =>
                        setPlaceDraft((current) => ({
                          ...current,
                          sourceReference: event.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="place-form-checked">Última comprobación *</label>
                    <input
                      id="place-form-checked"
                      type="datetime-local"
                      disabled={placeReadOnly}
                      value={placeDraft.checkedAtLocal}
                      onChange={(event) =>
                        setPlaceDraft((current) => ({
                          ...current,
                          checkedAtLocal: event.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="place-form-expires">
                      Caducidad de origen (si &lt;365d)
                    </label>
                    <input
                      id="place-form-expires"
                      type="datetime-local"
                      disabled={placeReadOnly}
                      value={placeDraft.sourceExpiresAtLocal}
                      onChange={(event) =>
                        setPlaceDraft((current) => ({
                          ...current,
                          sourceExpiresAtLocal: event.target.value,
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="button-row">
                  <button
                    type="submit"
                    className="button button-primary"
                    disabled={placeReadOnly || busyAction !== '' || !canMutatePlace}
                  >
                    {creatingPlace ? 'Crear borrador' : 'Guardar borrador / revisión'}
                  </button>
                  {!creatingPlace &&
                  selectedPlace &&
                  selectedPlace.status !== 'deactivated' ? (
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={busyAction !== '' || !canMutatePlace}
                      onClick={() => void handlePublishPlace()}
                    >
                      Publicar cambios
                    </button>
                  ) : null}
                </div>

                {!creatingPlace &&
                selectedPlace &&
                selectedPlace.status !== 'deactivated' ? (
                  <div className="alert-info">
                    <div className="field">
                      <label htmlFor="place-deactivate-reason">
                        Motivo obligatorio para desactivar el lugar
                      </label>
                      <input
                        id="place-deactivate-reason"
                        type="text"
                        value={placeDeactivateReason}
                        placeholder="Ej.: Edificio cerrado o sustituido por otro registro"
                        onChange={(event) =>
                          setPlaceDeactivateReason(event.target.value)
                        }
                      />
                    </div>
                    <button
                      type="button"
                      className="button button-danger"
                      style={{ marginTop: '0.5rem' }}
                      disabled={busyAction !== '' || !canMutatePlace}
                      onClick={() => void handleDeactivatePlace()}
                    >
                      Desactivar lugar
                    </button>
                  </div>
                ) : null}
              </form>
            )}
          </div>
        </div>
      ) : (
        <div className="queue-layout">
          <div className="card">
            <div
              className="pagination-bar"
              style={{ marginTop: 0, marginBottom: '0.75rem' }}
            >
              <h3 style={{ margin: 0 }}>Categorías del catálogo</h3>
              <button
                type="button"
                className="button button-primary"
                onClick={startNewCategory}
              >
                Nueva categoría
              </button>
            </div>

            {categoriesError ? (
              <div role="alert" className="alert-error">
                <p style={{ margin: '0 0 0.5rem' }}>{categoriesError.message}</p>
                {categoriesError.retryable ? (
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => void loadCategories()}
                  >
                    Reintentar carga
                  </button>
                ) : null}
              </div>
            ) : loadingCategories ? (
              <p aria-live="polite" className="muted-text">
                Cargando categorías...
              </p>
            ) : categories.length === 0 ? (
              <div className="alert-info">No hay categorías registradas todavía.</div>
            ) : (
              <div className="queue-list">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className="queue-item-button"
                    aria-current={
                      !creatingCategory && selectedCategoryId === cat.id
                        ? 'true'
                        : undefined
                    }
                    onClick={() => {
                      if (!categoryGuard.replace()) return;
                      setCreatingCategory(false);
                      setSelectedCategoryId(cat.id);
                      setCategoryDraft(categoryToFormDraft(cat));
                      setCategoryActionError('');
                      setCategoryDeactivateReason('');
                    }}
                  >
                    <div
                      className="badge-row"
                      style={{ justifyContent: 'space-between' }}
                    >
                      <strong>
                        [{cat.iconText}] {cat.name}
                      </strong>
                      <span className="badge">
                        {WORKFLOW_STATUS_LABELS[cat.status]}
                      </span>
                    </div>
                    <div className="muted-text">
                      Orden: {cat.displayOrder} · Código: {cat.code} · Lugares activos:{' '}
                      {cat.activePlaceCount}
                    </div>
                    {cat.hasPendingChanges && cat.status === 'published' ? (
                      <span className="badge">
                        Orden o nombre pendiente de publicar
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            {!creatingCategory && !selectedCategory ? (
              <p className="muted-text">
                Selecciona una categoría para editar su nombre, descripción, icono
                accesible o orden visible, o pulsa «Nueva categoría».
              </p>
            ) : (
              <form
                {...categoryGuard.fields}
                className="section-stack"
                onSubmit={(event) => void handleSaveCategory(event)}
              >
                <h3 style={{ margin: 0 }}>
                  {creatingCategory ? 'Nueva categoría' : selectedCategory?.name}
                </h3>

                {categoryActionError ? (
                  <div role="alert" className="alert-error">
                    {categoryActionError}
                  </div>
                ) : null}

                <div className="filters-grid">
                  <div className="field">
                    <label htmlFor="cat-form-code">Código estable *</label>
                    <input
                      id="cat-form-code"
                      type="text"
                      disabled={!creatingCategory}
                      value={categoryDraft.code}
                      placeholder="ej.: bibliotecas"
                      onChange={(event) =>
                        setCategoryDraft((current) => ({
                          ...current,
                          code: event.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="cat-form-name">Nombre visible *</label>
                    <input
                      id="cat-form-name"
                      type="text"
                      disabled={categoryReadOnly}
                      value={categoryDraft.name}
                      onChange={(event) =>
                        setCategoryDraft((current) => ({
                          ...current,
                          name: event.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="cat-form-icon-key">Icono accesible</label>
                    <select
                      id="cat-form-icon-key"
                      disabled={categoryReadOnly}
                      value={categoryDraft.iconKey}
                      onChange={(event) =>
                        setCategoryDraft((current) => ({
                          ...current,
                          iconKey: event.target.value as CategoryFormDraft['iconKey'],
                        }))
                      }
                    >
                      <option value="">Sin icono</option>
                      {catalogIconKeys.map((key) => (
                        <option key={key} value={key}>
                          {ICON_KEY_LABELS[key]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="cat-form-icon-text">Distintivo textual *</label>
                    <input
                      id="cat-form-icon-text"
                      type="text"
                      maxLength={3}
                      disabled={categoryReadOnly}
                      value={categoryDraft.iconText}
                      onChange={(event) =>
                        setCategoryDraft((current) => ({
                          ...current,
                          iconText: event.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="cat-form-order">Orden visible (0-9999) *</label>
                    <input
                      id="cat-form-order"
                      type="number"
                      min={0}
                      max={9999}
                      disabled={categoryReadOnly}
                      value={categoryDraft.displayOrder}
                      onChange={(event) =>
                        setCategoryDraft((current) => ({
                          ...current,
                          displayOrder: event.target.value,
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="cat-form-desc">Descripción opcional</label>
                  <textarea
                    id="cat-form-desc"
                    rows={2}
                    disabled={categoryReadOnly}
                    value={categoryDraft.description}
                    onChange={(event) =>
                      setCategoryDraft((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                  />
                </div>

                <div className="button-row">
                  <button
                    type="submit"
                    className="button button-primary"
                    disabled={categoryReadOnly || busyAction !== ''}
                  >
                    {creatingCategory ? 'Crear borrador' : 'Guardar borrador / orden'}
                  </button>
                  {!creatingCategory &&
                  selectedCategory &&
                  selectedCategory.status !== 'deactivated' ? (
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={busyAction !== ''}
                      onClick={() => void handlePublishCategory()}
                    >
                      Publicar categoría
                    </button>
                  ) : null}
                </div>

                {!creatingCategory &&
                selectedCategory &&
                selectedCategory.status !== 'deactivated' ? (
                  <div className="alert-info">
                    <p className="muted-text" style={{ marginTop: 0 }}>
                      Lugares activos o en borrador asignados:{' '}
                      <strong>{selectedCategory.activePlaceCount}</strong>. Si hay
                      alguno, reasígnalo o desactívalo antes de retirar la categoría.
                    </p>
                    <div className="field">
                      <label htmlFor="cat-deactivate-reason">
                        Motivo para desactivar categoría
                      </label>
                      <input
                        id="cat-deactivate-reason"
                        type="text"
                        value={categoryDeactivateReason}
                        placeholder="Ej.: Reorganización de taxonomía"
                        onChange={(event) =>
                          setCategoryDeactivateReason(event.target.value)
                        }
                      />
                    </div>
                    <button
                      type="button"
                      className="button button-danger"
                      style={{ marginTop: '0.5rem' }}
                      disabled={busyAction !== ''}
                      onClick={() => void handleDeactivateCategory()}
                    >
                      Desactivar categoría
                    </button>
                  </div>
                ) : null}
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
