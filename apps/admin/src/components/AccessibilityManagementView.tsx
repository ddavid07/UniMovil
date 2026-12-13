import { useDraftGuard } from './useDraftGuard';
import { adminFailure } from '../api/admin-client';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  accessibilityCertaintyStatuses,
  accessibilityResourceTypes,
  catalogSourceKinds,
  catalogWorkflowStatuses,
  type AccessibilityCertaintyStatus,
  type AdminAccessibilityResource,
  type AdminCatalogPlace,
  type CatalogWorkflowStatus,
} from '@unimovil/contracts';
import { AdminApiError, adminApiClient } from '../api/admin-client';
import {
  ACCESSIBILITY_TYPE_LABELS,
  CERTAINTY_STATUS_LABELS,
  SOURCE_KIND_LABELS,
  accessibilityToFormDraft,
  buildAccessibilityCreatePayload,
  buildAccessibilityUpdatePayload,
  createEmptyAccessibilityDraft,
  validateAccessibilityDraft,
  type AccessibilityFormDraft,
} from '../domain/accessibility-admin';
import { createLatestRequestLoader } from '../domain/async-loader';
import {
  WORKFLOW_STATUS_LABELS,
  canMutateSelectedCatalogRecord,
} from '../domain/catalog-admin';
import { formatLocalDateTime } from '../domain/incident-admin';

interface AccessibilityManagementViewProps {
  onStatusNotice: (message: string) => void;
  onSessionExpired: () => void;
}

export function AccessibilityManagementView({
  onStatusNotice,
  onSessionExpired,
}: AccessibilityManagementViewProps) {
  const [statusFilter, setStatusFilter] = useState<CatalogWorkflowStatus | ''>('');
  const [certaintyFilter, setCertaintyFilter] = useState<
    AccessibilityCertaintyStatus | ''
  >('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [resources, setResources] = useState<readonly AdminAccessibilityResource[]>([]);
  const [places, setPlaces] = useState<readonly AdminCatalogPlace[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState<ReturnType<typeof adminFailure> | null>(
    null,
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedResource, setSelectedResource] =
    useState<AdminAccessibilityResource | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const newGuard = useDraftGuard();
  const [creatingNew, setCreatingNew] = useState(false);
  const [draft, setDraft] = useState<AccessibilityFormDraft>(() =>
    createEmptyAccessibilityDraft(),
  );
  const [deactivateReason, setDeactivateReason] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyAction, setBusyAction] = useState('');

  const handleUnauthorized = useCallback(
    (cause: unknown) => {
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
    },
    [onSessionExpired],
  );

  const loadResources = useCallback(async () => {
    setLoading(true);
    setListError(null);
    try {
      const response = await adminApiClient.listAccessibilityResources({
        status: statusFilter || undefined,
        certaintyStatus: certaintyFilter || undefined,
        overdueOnly: overdueOnly ? 'true' : undefined,
        search: search.trim() || undefined,
        page,
        limit: 25,
      });
      setResources(response.resources);
      setTotal(response.total);
    } catch (cause) {
      handleUnauthorized(cause);
      setListError(adminFailure(cause));
      setResources([]);
    } finally {
      setLoading(false);
    }
  }, [certaintyFilter, handleUnauthorized, overdueOnly, page, search, statusFilter]);

  useEffect(() => {
    void loadResources();
  }, [loadResources]);

  useEffect(() => {
    void adminApiClient
      .listCatalogPlaces({ limit: 100 })
      .then((res) => setPlaces(res.places.filter((p) => p.status !== 'deactivated')))
      .catch(() => setPlaces([]));
  }, []);

  const detailLoader = useMemo(
    () =>
      createLatestRequestLoader((signal, resourceId: string) =>
        adminApiClient.getAccessibilityResourceDetail(resourceId, undefined, signal),
      ),
    [],
  );

  useEffect(() => {
    if (creatingNew || !selectedId) {
      detailLoader.invalidate();
      setLoadingDetail(false);
      if (!selectedId) setSelectedResource(null);
      return;
    }

    let cancelled = false;
    setLoadingDetail(true);
    setActionError('');
    void detailLoader
      .load(selectedId)
      .then((result) => {
        if (cancelled || result.stale) return;
        setSelectedResource(result.value.resource);
        setDraft(accessibilityToFormDraft(result.value.resource));
        setDeactivateReason('');
      })
      .catch((cause) => {
        if (
          cancelled ||
          (cause instanceof DOMException && cause.name === 'AbortError')
        ) {
          return;
        }
        handleUnauthorized(cause);
        setActionError(adminFailure(cause).message);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
      detailLoader.invalidate();
    };
  }, [creatingNew, detailLoader, handleUnauthorized, selectedId]);

  const canMutate = canMutateSelectedCatalogRecord({
    creatingNew,
    selectedId,
    loadedId: selectedResource?.id ?? null,
    loadingDetail,
  });
  const isReadOnly = !creatingNew && selectedResource?.status === 'deactivated';

  function startCreate() {
    if (!newGuard.replace()) return;
    setCreatingNew(true);
    setSelectedId(null);
    setSelectedResource(null);
    setActionError('');
    setDeactivateReason('');
    setDraft(createEmptyAccessibilityDraft());
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (creatingNew && !newGuard.canCreate()) return;
    if (!canMutate) return;
    setActionError('');
    const validationError = validateAccessibilityDraft(draft, creatingNew);
    if (validationError) {
      setActionError(validationError);
      return;
    }

    setBusyAction('save');
    try {
      if (creatingNew) {
        const response = await adminApiClient.createAccessibilityResource(
          buildAccessibilityCreatePayload(draft),
        );
        setCreatingNew(false);
        setSelectedId(response.resource.id);
        setSelectedResource(response.resource);
        newGuard.clear();
        setDraft(accessibilityToFormDraft(response.resource));
        onStatusNotice(
          'Recurso de accesibilidad registrado con certeza inicial «unknown» (ADR-0017).',
        );
      } else if (selectedResource) {
        const response = await adminApiClient.updateAccessibilityResource(
          selectedResource.id,
          buildAccessibilityUpdatePayload(draft, selectedResource.revision),
        );
        setSelectedResource(response.resource);
        newGuard.clear();
        setDraft(accessibilityToFormDraft(response.resource));
        onStatusNotice('Cambios de accesibilidad guardados en revisión pendiente.');
      }
      await loadResources();
    } catch (cause) {
      if (creatingNew) newGuard.failed(cause);
      handleUnauthorized(cause);
      setActionError(adminFailure(cause).message);
    } finally {
      setBusyAction('');
    }
  }

  async function handlePublish() {
    if (!selectedResource || !canMutate) return;
    setBusyAction('publish');
    setActionError('');
    try {
      const response = await adminApiClient.publishAccessibilityResource(
        selectedResource.id,
        selectedResource.revision,
      );
      setSelectedResource(response.resource);
      newGuard.clear();
      setDraft(accessibilityToFormDraft(response.resource));
      onStatusNotice('Recurso de accesibilidad publicado en la proyección pública.');
      await loadResources();
    } catch (cause) {
      handleUnauthorized(cause);
      setActionError(adminFailure(cause).message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleDeactivate() {
    if (!selectedResource || !canMutate) return;
    if (deactivateReason.trim().length < 3) {
      setActionError('Indica un motivo obligatorio para desactivar el recurso.');
      return;
    }
    setBusyAction('deactivate');
    setActionError('');
    try {
      const response = await adminApiClient.deactivateAccessibilityResource(
        selectedResource.id,
        selectedResource.revision,
        deactivateReason.trim(),
      );
      setSelectedResource(response.resource);
      newGuard.clear();
      setDraft(accessibilityToFormDraft(response.resource));
      setDeactivateReason('');
      onStatusNotice('Recurso desactivado lógicamente conservando su auditoría.');
      await loadResources();
    } catch (cause) {
      handleUnauthorized(cause);
      setActionError(adminFailure(cause).message);
    } finally {
      setBusyAction('');
    }
  }

  return (
    <section aria-labelledby="accessibility-title" className="queue-layout">
      <div className="card">
        <div
          className="pagination-bar"
          style={{ marginTop: 0, marginBottom: '0.75rem' }}
        >
          <div>
            <h2 id="accessibility-title" style={{ margin: 0 }}>
              Accesibilidad y obstáculos
            </h2>
            <p className="muted-text" style={{ margin: '0.2rem 0 0' }}>
              Certeza ADR-0017, caducidad automática a «unknown» (&gt;90 días) y
              revisión interna UniMovil (HU-073).
            </p>
          </div>
          <button type="button" className="button button-primary" onClick={startCreate}>
            Nuevo recurso
          </button>
        </div>

        <div className="filters-grid">
          <div className="field">
            <label htmlFor="acc-filter-status">Estado editorial</label>
            <select
              id="acc-filter-status"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as CatalogWorkflowStatus | '');
                setPage(1);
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
            <label htmlFor="acc-filter-certainty">Certeza</label>
            <select
              id="acc-filter-certainty"
              value={certaintyFilter}
              onChange={(event) => {
                setCertaintyFilter(
                  event.target.value as AccessibilityCertaintyStatus | '',
                );
                setPage(1);
              }}
            >
              <option value="">Todas</option>
              {accessibilityCertaintyStatuses.map((item) => (
                <option key={item} value={item}>
                  {CERTAINTY_STATUS_LABELS[item]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="acc-filter-search">Buscar</label>
            <input
              id="acc-filter-search"
              type="search"
              value={search}
              placeholder="Título o ámbito"
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>

          <label className="checkbox-field" htmlFor="acc-filter-overdue">
            <input
              id="acc-filter-overdue"
              type="checkbox"
              checked={overdueOnly}
              onChange={(event) => {
                setOverdueOnly(event.target.checked);
                setPage(1);
              }}
            />
            Solo revisión vencida (&gt;90 días)
          </label>
        </div>

        {listError ? (
          <div role="alert" className="alert-error">
            <p style={{ margin: '0 0 0.5rem' }}>{listError.message}</p>
            {listError.retryable ? (
              <button
                type="button"
                className="button button-secondary"
                onClick={() => void loadResources()}
              >
                Reintentar carga
              </button>
            ) : null}
          </div>
        ) : null}

        {loading ? (
          <p aria-live="polite" className="muted-text">
            Cargando recursos de accesibilidad...
          </p>
        ) : resources.length === 0 ? (
          <div className="alert-info">
            No hay recursos de accesibilidad para los filtros seleccionados.
          </div>
        ) : (
          <div className="queue-list">
            {resources.map((item) => (
              <button
                key={item.id}
                type="button"
                className="queue-item-button"
                aria-current={
                  !creatingNew && selectedId === item.id ? 'true' : undefined
                }
                onClick={() => {
                  if (!newGuard.replace()) return;
                  setCreatingNew(false);
                  setSelectedId(item.id);
                }}
              >
                <div className="badge-row" style={{ justifyContent: 'space-between' }}>
                  <strong>{item.title}</strong>
                  <span className="badge">{WORKFLOW_STATUS_LABELS[item.status]}</span>
                </div>
                <div className="badge-row">
                  <span className="badge">
                    {ACCESSIBILITY_TYPE_LABELS[item.resourceType]}
                  </span>
                  <span
                    className={`badge ${
                      item.effectiveCertaintyStatus === 'confirmed'
                        ? 'badge-success'
                        : item.isOverdue
                          ? 'badge-danger'
                          : ''
                    }`}
                  >
                    Certeza efectiva:{' '}
                    {CERTAINTY_STATUS_LABELS[item.effectiveCertaintyStatus]}
                  </span>
                </div>
                <div className="muted-text">
                  {item.affectedScope} · Comprobado:{' '}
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
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Anterior
          </button>
          <span className="muted-text">Página {page}</span>
          <button
            type="button"
            className="button button-secondary"
            disabled={page * 25 >= total || loading}
            onClick={() => setPage((current) => current + 1)}
          >
            Siguiente
          </button>
        </div>
      </div>

      <div className="card">
        {loadingDetail ? (
          <p aria-live="polite" className="muted-text">
            Cargando detalle de accesibilidad...
          </p>
        ) : !creatingNew && !selectedResource ? (
          <p className="muted-text">
            Selecciona un recurso para revisar su certeza, evidencia y vigencia, o pulsa
            «Nuevo recurso».
          </p>
        ) : (
          <form
            {...newGuard.fields}
            className="section-stack"
            onSubmit={(event) => void handleSave(event)}
          >
            <h3 style={{ margin: 0 }}>
              {creatingNew ? 'Nuevo recurso de accesibilidad' : selectedResource?.title}
            </h3>

            {selectedResource ? (
              <div className="alert-info">
                <strong>Estado efectivo público:</strong>{' '}
                {CERTAINTY_STATUS_LABELS[selectedResource.effectiveCertaintyStatus]}.{' '}
                {selectedResource.isOverdue
                  ? 'Al superar su vigencia o fecha de revisión (>90 días), el cliente público lo muestra como «unknown» sin darlo por accesible ni resuelto.'
                  : 'La revisión de gestión UniMovil no constituye certificación institucional UCM.'}
              </div>
            ) : (
              <div className="alert-info">
                Todo registro nuevo comienza en estado <strong>unknown</strong> hasta
                que un gestor o administrador aporte evidencia verificable (HU-073.1).
              </div>
            )}

            {actionError ? (
              <div role="alert" className="alert-error">
                {actionError}
              </div>
            ) : null}

            <div className="filters-grid">
              <div className="field">
                <label htmlFor="acc-form-title">Título *</label>
                <input
                  id="acc-form-title"
                  type="text"
                  disabled={isReadOnly}
                  value={draft.title}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, title: event.target.value }))
                  }
                />
              </div>

              <div className="field">
                <label htmlFor="acc-form-type">Tipo de recurso *</label>
                <select
                  id="acc-form-type"
                  disabled={isReadOnly}
                  value={draft.resourceType}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      resourceType: event.target
                        .value as AccessibilityFormDraft['resourceType'],
                    }))
                  }
                >
                  {accessibilityResourceTypes.map((type) => (
                    <option key={type} value={type}>
                      {ACCESSIBILITY_TYPE_LABELS[type]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="acc-form-place">Lugar asociado (opcional)</label>
                <select
                  id="acc-form-place"
                  disabled={isReadOnly}
                  value={draft.placeId}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, placeId: event.target.value }))
                  }
                >
                  <option value="">Sin lugar concreto</option>
                  {places.map((place) => (
                    <option key={place.id} value={place.id}>
                      {place.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="acc-form-certainty">Estado de certeza *</label>
                <select
                  id="acc-form-certainty"
                  disabled={creatingNew || isReadOnly}
                  value={draft.certaintyStatus}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      certaintyStatus: event.target
                        .value as AccessibilityCertaintyStatus,
                    }))
                  }
                >
                  {accessibilityCertaintyStatuses.map((status) => (
                    <option key={status} value={status}>
                      {CERTAINTY_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="acc-form-scope">Acceso o ámbito afectado *</label>
              <input
                id="acc-form-scope"
                type="text"
                disabled={isReadOnly}
                value={draft.affectedScope}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    affectedScope: event.target.value,
                  }))
                }
              />
            </div>

            <div className="filters-grid">
              <div className="field">
                <label htmlFor="acc-form-source-kind">Origen / tipo de fuente *</label>
                <select
                  id="acc-form-source-kind"
                  disabled={isReadOnly}
                  value={draft.sourceKind}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      sourceKind: event.target
                        .value as AccessibilityFormDraft['sourceKind'],
                    }))
                  }
                >
                  {catalogSourceKinds.map((kind) => (
                    <option key={kind} value={kind}>
                      {SOURCE_KIND_LABELS[kind]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="acc-form-source-name">Nombre de fuente *</label>
                <input
                  id="acc-form-source-name"
                  type="text"
                  disabled={isReadOnly}
                  value={draft.sourceName}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      sourceName: event.target.value,
                    }))
                  }
                />
              </div>

              <div className="field">
                <label htmlFor="acc-form-evidence">
                  Referencia de evidencia{' '}
                  {draft.certaintyStatus === 'confirmed' ? '*' : ''}
                </label>
                <input
                  id="acc-form-evidence"
                  type="text"
                  disabled={isReadOnly}
                  value={draft.evidenceReference}
                  placeholder="Acta, fotografía verificada o ficha técnica"
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      evidenceReference: event.target.value,
                    }))
                  }
                />
              </div>

              <div className="field">
                <label htmlFor="acc-form-checked">Fecha de comprobación *</label>
                <input
                  id="acc-form-checked"
                  type="datetime-local"
                  disabled={isReadOnly}
                  value={draft.checkedAtLocal}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      checkedAtLocal: event.target.value,
                    }))
                  }
                />
              </div>
            </div>

            {draft.certaintyStatus === 'affected' ? (
              <div className="alert-info">
                <div className="filters-grid">
                  <div className="field">
                    <label htmlFor="acc-form-restriction-summary">
                      Descripción de la restricción temporal *
                    </label>
                    <input
                      id="acc-form-restriction-summary"
                      type="text"
                      disabled={isReadOnly}
                      value={draft.restrictionSummary}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          restrictionSummary: event.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="acc-form-restriction-end">
                      Fin o vigencia comprobable *
                    </label>
                    <input
                      id="acc-form-restriction-end"
                      type="datetime-local"
                      disabled={isReadOnly}
                      value={draft.restrictionExpiresAtLocal}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          restrictionExpiresAtLocal: event.target.value,
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            ) : null}

            <div className="button-row">
              <button
                type="submit"
                className="button button-primary"
                disabled={isReadOnly || busyAction !== '' || !canMutate}
              >
                {creatingNew ? 'Registrar como unknown' : 'Guardar cambios'}
              </button>
              {!creatingNew &&
              selectedResource &&
              selectedResource.status !== 'deactivated' ? (
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={busyAction !== '' || !canMutate}
                  onClick={() => void handlePublish()}
                >
                  Publicar recurso
                </button>
              ) : null}
            </div>

            {!creatingNew &&
            selectedResource &&
            selectedResource.status !== 'deactivated' ? (
              <div className="alert-info">
                <div className="field">
                  <label htmlFor="acc-deactivate-reason">
                    Motivo de desactivación *
                  </label>
                  <input
                    id="acc-deactivate-reason"
                    type="text"
                    value={deactivateReason}
                    onChange={(event) => setDeactivateReason(event.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="button button-danger"
                  style={{ marginTop: '0.5rem' }}
                  disabled={busyAction !== '' || !canMutate}
                  onClick={() => void handleDeactivate()}
                >
                  Desactivar recurso
                </button>
              </div>
            ) : null}
          </form>
        )}
      </div>
    </section>
  );
}
