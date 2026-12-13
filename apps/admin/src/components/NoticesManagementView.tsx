import { useDraftGuard } from './useDraftGuard';
import { adminFailure } from '../api/admin-client';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  noticeCategories,
  noticeEffectiveStates,
  noticePriorities,
  type AdminNoticeSummary,
  type NoticeCategory,
  type NoticeEffectiveState,
  type NoticePriority,
} from '@unimovil/contracts';
import { AdminApiError, adminApiClient } from '../api/admin-client';
import { formatLocalDateTime } from '../domain/incident-admin';
import {
  NOTICE_CATEGORY_LABELS,
  NOTICE_EFFECTIVE_STATE_LABELS,
  NOTICE_PRIORITY_LABELS,
  NOTICE_STATUS_LABELS,
  buildNoticeCreatePayload,
  buildNoticeUpdatePayload,
  canMutateSelectedNotice,
  createEmptyNoticeDraft,
  createLatestNoticeLoader,
  noticeToFormDraft,
  resolveNoticeInstantIso,
  validateNoticeFormDraft,
  type NoticeFormDraft,
} from '../domain/notices-admin';

interface NoticeQueueFiltersState {
  effectiveState: NoticeEffectiveState | '';
  category: NoticeCategory | '';
  priority: NoticePriority | '';
  isRestriction: '' | 'true' | 'false';
  page: number;
}

const INITIAL_NOTICE_FILTERS: NoticeQueueFiltersState = {
  effectiveState: '',
  category: '',
  priority: '',
  isRestriction: '',
  page: 1,
};

interface NoticesManagementViewProps {
  onStatusNotice: (message: string) => void;
  onSessionExpired: () => void;
}

export function NoticesManagementView({
  onStatusNotice,
  onSessionExpired,
}: NoticesManagementViewProps) {
  const [filters, setFilters] =
    useState<NoticeQueueFiltersState>(INITIAL_NOTICE_FILTERS);
  const [notices, setNotices] = useState<readonly AdminNoticeSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<ReturnType<typeof adminFailure> | null>(
    null,
  );

  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);
  const [selectedNotice, setSelectedNotice] = useState<AdminNoticeSummary | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const newGuard = useDraftGuard();
  const [creatingNew, setCreatingNew] = useState(false);
  const [draft, setDraft] = useState<NoticeFormDraft>(() => createEmptyNoticeDraft());
  const [withdrawalReason, setWithdrawalReason] = useState('');
  const [busyAction, setBusyAction] = useState('');
  const [actionError, setActionError] = useState('');
  const [showPreview, setShowPreview] = useState(true);

  const loadNotices = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const response = await adminApiClient.listNotices({
        effectiveState: filters.effectiveState || undefined,
        category: filters.category || undefined,
        priority: filters.priority || undefined,
        isRestriction: filters.isRestriction || undefined,
        page: filters.page,
        limit: 25,
      });
      setNotices(response.notices);
      setTotal(response.total);
    } catch (cause) {
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
      setListError(adminFailure(cause));
      setNotices([]);
    } finally {
      setLoadingList(false);
    }
  }, [filters, onSessionExpired]);

  const detailLoader = useMemo(
    () =>
      createLatestNoticeLoader(
        async (noticeId, signal) => {
          const response = await adminApiClient.getNoticeDetail(
            noticeId,
            undefined,
            signal,
          );
          return response.notice;
        },
        {
          onLoadStart: () => {
            setLoadingDetail(true);
            setSelectedNotice(null);
            setActionError('');
            setWithdrawalReason('');
          },
          onLoadSuccess: (notice) => {
            setSelectedNotice(notice);
            setDraft(noticeToFormDraft(notice));
            setWithdrawalReason('');
          },
          onLoadError: (cause) => {
            if (cause instanceof AdminApiError && cause.status === 401) {
              onSessionExpired();
            }
            setSelectedNotice(null);
            setActionError(adminFailure(cause).message);
          },
          onLoadSettled: () => {
            setLoadingDetail(false);
          },
        },
      ),
    [onSessionExpired],
  );

  useEffect(() => {
    void loadNotices();
  }, [loadNotices]);

  useEffect(() => {
    if (creatingNew || !selectedNoticeId) {
      detailLoader.cancel();
      setLoadingDetail(false);
      return;
    }
    void detailLoader.load(selectedNoticeId);
    return () => detailLoader.cancel();
  }, [creatingNew, detailLoader, selectedNoticeId]);

  function startNewDraft() {
    detailLoader.cancel();
    setLoadingDetail(false);
    if (!newGuard.replace()) return;
    setCreatingNew(true);
    setSelectedNoticeId(null);
    setSelectedNotice(null);
    setDraft(createEmptyNoticeDraft());
    setWithdrawalReason('');
    setActionError('');
    onStatusNotice('');
  }

  const canMutateSelection = canMutateSelectedNotice({
    creatingNew,
    selectedNoticeId,
    loadedNotice: selectedNotice,
    loadingDetail,
  });

  async function handleSaveDraftOrChanges(event: FormEvent) {
    event.preventDefault();
    if (creatingNew && !newGuard.canCreate()) return;
    if (!canMutateSelection) return;
    const validationError = validateNoticeFormDraft(draft);
    if (validationError) {
      setActionError(validationError);
      return;
    }

    setBusyAction('save');
    setActionError('');
    try {
      if (creatingNew || !selectedNotice) {
        const response = await adminApiClient.createNotice(
          buildNoticeCreatePayload(draft),
        );
        setCreatingNew(false);
        setSelectedNoticeId(response.notice.id);
        setSelectedNotice(response.notice);
        newGuard.clear();
        setDraft(noticeToFormDraft(response.notice));
        onStatusNotice(
          `Borrador ${response.notice.publicId} creado con trazabilidad registrada.`,
        );
      } else {
        const response = await adminApiClient.updateNotice(
          selectedNotice.id,
          buildNoticeUpdatePayload(selectedNotice.revision, draft),
        );
        setSelectedNotice(response.notice);
        newGuard.clear();
        setDraft(noticeToFormDraft(response.notice));
        onStatusNotice(
          `Aviso ${response.notice.publicId} actualizado (revisión ${response.notice.revision}).`,
        );
      }
      await loadNotices();
    } catch (cause) {
      if (creatingNew) newGuard.failed(cause);
      setActionError(adminFailure(cause).message);
    } finally {
      setBusyAction('');
    }
  }

  async function handlePublishOrSchedule() {
    if (!selectedNotice || !canMutateSelection) return;
    const validationError = validateNoticeFormDraft(draft);
    if (validationError) {
      setActionError(validationError);
      return;
    }

    setBusyAction('publish');
    setActionError('');
    try {
      const updated = await adminApiClient.updateNotice(
        selectedNotice.id,
        buildNoticeUpdatePayload(selectedNotice.revision, draft),
      );
      const published = await adminApiClient.publishNotice(selectedNotice.id, {
        expectedRevision: updated.notice.revision,
        startsAt:
          resolveNoticeInstantIso(
            draft.startsAtLocal,
            draft.originalStartsAtLocal,
            draft.originalStartsAt,
          ) ?? undefined,
        expiresAt: draft.expiresAtLocal.trim()
          ? resolveNoticeInstantIso(
              draft.expiresAtLocal,
              draft.originalExpiresAtLocal,
              draft.originalExpiresAt,
            )
          : null,
      });
      setSelectedNotice(published.notice);
      newGuard.clear();
      setDraft(noticeToFormDraft(published.notice));
      onStatusNotice(
        published.notice.effectiveState === 'scheduled'
          ? `Aviso ${published.notice.publicId} programado correctamente.`
          : `Aviso ${published.notice.publicId} publicado correctamente.`,
      );
      await loadNotices();
    } catch (cause) {
      setActionError(adminFailure(cause).message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleWithdraw() {
    if (!selectedNotice || !canMutateSelection) return;
    if (!withdrawalReason.trim()) {
      setActionError('Debes indicar un motivo comprensible para retirar el aviso.');
      return;
    }

    setBusyAction('withdraw');
    setActionError('');
    try {
      const response = await adminApiClient.withdrawNotice(selectedNotice.id, {
        expectedRevision: selectedNotice.revision,
        reason: withdrawalReason.trim(),
      });
      setSelectedNotice(response.notice);
      newGuard.clear();
      setDraft(noticeToFormDraft(response.notice));
      setWithdrawalReason('');
      onStatusNotice(
        `Aviso ${response.notice.publicId} retirado manteniendo trazabilidad administrativa.`,
      );
      await loadNotices();
    } catch (cause) {
      setActionError(adminFailure(cause).message);
    } finally {
      setBusyAction('');
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / 25));
  const isWithdrawn = selectedNotice?.status === 'withdrawn';
  const actionsDisabled = Boolean(busyAction) || !canMutateSelection;
  const formDisabled = isWithdrawn || actionsDisabled;

  return (
    <div className="queue-layout">
      <section className="card" aria-labelledby="notices-queue-heading">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            flexWrap: 'wrap',
            marginBottom: '0.5rem',
          }}
        >
          <h2 id="notices-queue-heading" style={{ margin: 0 }}>
            Avisos y restricciones ({total})
          </h2>
          <button
            type="button"
            className="button button-primary"
            onClick={startNewDraft}
          >
            Nuevo aviso
          </button>
        </div>

        <p className="muted-text">
          Los avisos nacen como borrador privado. Solo los avisos publicados dentro de
          su ventana de vigencia aparecen en el cliente público.
        </p>

        <div className="filters-grid">
          <div className="field">
            <label htmlFor="notice-filter-state">Estado efectivo</label>
            <select
              id="notice-filter-state"
              value={filters.effectiveState}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  effectiveState: event.target.value as NoticeEffectiveState | '',
                  page: 1,
                })
              }
            >
              <option value="">Todos</option>
              {noticeEffectiveStates.map((state) => (
                <option key={state} value={state}>
                  {NOTICE_EFFECTIVE_STATE_LABELS[state]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="notice-filter-category">Categoría</label>
            <select
              id="notice-filter-category"
              value={filters.category}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  category: event.target.value as NoticeCategory | '',
                  page: 1,
                })
              }
            >
              <option value="">Todas</option>
              {noticeCategories.map((category) => (
                <option key={category} value={category}>
                  {NOTICE_CATEGORY_LABELS[category]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="notice-filter-priority">Prioridad</label>
            <select
              id="notice-filter-priority"
              value={filters.priority}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  priority: event.target.value as NoticePriority | '',
                  page: 1,
                })
              }
            >
              <option value="">Todas</option>
              {noticePriorities.map((priority) => (
                <option key={priority} value={priority}>
                  {NOTICE_PRIORITY_LABELS[priority]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="notice-filter-restriction">Tipo</label>
            <select
              id="notice-filter-restriction"
              value={filters.isRestriction}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  isRestriction: event.target.value as '' | 'true' | 'false',
                  page: 1,
                })
              }
            >
              <option value="">Avisos y restricciones</option>
              <option value="true">Solo cierres o restricciones</option>
              <option value="false">Solo avisos informativos</option>
            </select>
          </div>
        </div>

        {loadingList ? (
          <p aria-live="polite" className="muted-text">
            Cargando avisos...
          </p>
        ) : listError ? (
          <div className="alert-error" role="alert">
            <p style={{ margin: '0 0 0.5rem' }}>{listError.message}</p>
            {listError.retryable ? (
              <button
                type="button"
                className="button button-secondary"
                onClick={() => void loadNotices()}
              >
                Reintentar
              </button>
            ) : null}
          </div>
        ) : notices.length === 0 ? (
          <div className="alert-info">
            No hay avisos que coincidan con los filtros seleccionados.
          </div>
        ) : (
          <ul className="queue-list">
            {notices.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="queue-item-button"
                  aria-current={
                    !creatingNew && selectedNoticeId === item.id ? 'true' : undefined
                  }
                  onClick={() => {
                    onStatusNotice('');
                    if (!newGuard.replace()) return;
                    setCreatingNew(false);
                    setSelectedNoticeId(item.id);
                  }}
                >
                  <div className="badge-row">
                    <span
                      className={`badge ${
                        item.effectiveState === 'active' ? 'badge-published' : ''
                      }`}
                    >
                      {NOTICE_EFFECTIVE_STATE_LABELS[item.effectiveState]}
                    </span>
                    <span className="badge">
                      {NOTICE_PRIORITY_LABELS[item.priority]}
                    </span>
                    <span className="badge">
                      {NOTICE_CATEGORY_LABELS[item.category]}
                    </span>
                    {item.isRestriction ? (
                      <span className="badge">Restricción</span>
                    ) : null}
                    {item.affectsRouting ? (
                      <span className="badge">Afecta a rutas</span>
                    ) : null}
                  </div>
                  <strong>{item.title}</strong>
                  <div className="muted-text">
                    {item.publicId} · {item.affectedZone} · rev. {item.revision}
                  </div>
                  <div className="muted-text">
                    Inicio: {formatLocalDateTime(item.startsAt)} · Fin:{' '}
                    {item.expiresAt
                      ? formatLocalDateTime(item.expiresAt)
                      : 'Sin caducidad'}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="pagination-bar">
          <span className="muted-text">
            Página {filters.page} de {totalPages}
          </span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              className="button button-secondary"
              disabled={filters.page <= 1}
              onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
            >
              Anterior
            </button>
            <button
              type="button"
              className="button button-secondary"
              disabled={filters.page >= totalPages}
              onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
            >
              Siguiente
            </button>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="notice-editor-heading">
        {!creatingNew && loadingDetail && !selectedNotice ? (
          <p aria-live="polite" className="muted-text">
            Cargando detalle del aviso seleccionado...
          </p>
        ) : !creatingNew && !selectedNotice ? (
          <div className="section-stack">
            {actionError ? (
              <div className="alert-error" role="alert">
                {actionError}
              </div>
            ) : null}
            <div className="alert-info">
              Selecciona un aviso de la cola para editarlo, previsualizarlo, programarlo
              o retirarlo, o pulsa <strong>Nuevo aviso</strong> para redactar un
              borrador.
            </div>
          </div>
        ) : (
          <div className="section-stack">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <h2 id="notice-editor-heading" style={{ margin: 0 }}>
                  {creatingNew
                    ? 'Nuevo borrador de aviso'
                    : `Aviso ${selectedNotice?.publicId ?? ''}`}
                </h2>
                {selectedNotice ? (
                  <p className="muted-text" style={{ margin: '0.25rem 0 0' }}>
                    Estado base: {NOTICE_STATUS_LABELS[selectedNotice.status]} ·{' '}
                    {NOTICE_EFFECTIVE_STATE_LABELS[selectedNotice.effectiveState]} ·
                    revisión {selectedNotice.revision}
                  </p>
                ) : null}
              </div>

              <button
                type="button"
                className="button button-secondary"
                aria-pressed={showPreview}
                onClick={() => setShowPreview((previous) => !previous)}
              >
                {showPreview ? 'Ocultar vista previa' : 'Ver vista previa pública'}
              </button>
            </div>

            {actionError ? (
              <div className="alert-error" role="alert">
                {actionError}
              </div>
            ) : null}

            {selectedNotice ? (
              <dl className="meta-grid">
                <div>
                  <dt>Publicación</dt>
                  <dd>
                    {selectedNotice.publishedAt
                      ? formatLocalDateTime(selectedNotice.publishedAt)
                      : 'No publicado aún'}
                  </dd>
                </div>
                <div>
                  <dt>Última actualización</dt>
                  <dd>{formatLocalDateTime(selectedNotice.updatedAt)}</dd>
                </div>
                <div>
                  <dt>Fuente autorizada</dt>
                  <dd>{selectedNotice.sourceName}</dd>
                </div>
                {selectedNotice.withdrawnAt ? (
                  <div>
                    <dt>Retirada</dt>
                    <dd>
                      {formatLocalDateTime(selectedNotice.withdrawnAt)} —{' '}
                      {selectedNotice.withdrawalReason}
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : null}

            {showPreview ? (
              <article
                className="notice-preview-card"
                aria-label="Previsualización en cliente público"
              >
                <div className="badge-row">
                  <span className="badge">Vista previa pública</span>
                  <span className="badge">
                    {NOTICE_PRIORITY_LABELS[draft.priority]}
                  </span>
                  <span className="badge">
                    {NOTICE_CATEGORY_LABELS[draft.category]}
                  </span>
                  {draft.isRestriction ? (
                    <span className="badge">Cierre / restricción</span>
                  ) : null}
                </div>
                <h3 style={{ margin: '0.25rem 0' }}>
                  {draft.title.trim() || 'Título del aviso'}
                </h3>
                <p style={{ margin: '0 0 0.4rem' }}>
                  {draft.summary.trim() || 'Resumen visible en tarjeta y mapa.'}
                </p>
                <p className="muted-text" style={{ margin: 0 }}>
                  Zona: {draft.affectedZone.trim() || 'Sin zona indicada'} · Fuente:{' '}
                  {draft.sourceName.trim() || 'Sin fuente'}
                </p>
                {draft.affectsRouting ? (
                  <p className="muted-text" style={{ margin: '0.35rem 0 0' }}>
                    Impacto en rutas: {draft.routeImpactNote.trim() || 'Sin detalle'}
                  </p>
                ) : null}
              </article>
            ) : null}

            {isWithdrawn ? (
              <div className="alert-info">
                Este aviso está retirado. Ya no se muestra como activo al público y
                conserva su historial administrativo en modo solo lectura.
              </div>
            ) : null}

            <form
              {...newGuard.fields}
              className="section-stack"
              onSubmit={(event) => void handleSaveDraftOrChanges(event)}
            >
              <div className="field">
                <label htmlFor="notice-title">Título</label>
                <input
                  id="notice-title"
                  type="text"
                  maxLength={180}
                  disabled={formDisabled}
                  value={draft.title}
                  onChange={(event) =>
                    setDraft({ ...draft, title: event.target.value })
                  }
                />
              </div>

              <div className="field">
                <label htmlFor="notice-summary">Resumen público breve</label>
                <textarea
                  id="notice-summary"
                  rows={2}
                  maxLength={400}
                  disabled={formDisabled}
                  value={draft.summary}
                  onChange={(event) =>
                    setDraft({ ...draft, summary: event.target.value })
                  }
                />
              </div>

              <div className="field">
                <label htmlFor="notice-body">Descripción detallada</label>
                <textarea
                  id="notice-body"
                  rows={4}
                  maxLength={4000}
                  disabled={formDisabled}
                  value={draft.body}
                  onChange={(event) => setDraft({ ...draft, body: event.target.value })}
                />
              </div>

              <div className="filters-grid">
                <div className="field">
                  <label htmlFor="notice-category">Categoría</label>
                  <select
                    id="notice-category"
                    disabled={formDisabled}
                    value={draft.category}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        category: event.target.value as NoticeCategory,
                      })
                    }
                  >
                    {noticeCategories.map((category) => (
                      <option key={category} value={category}>
                        {NOTICE_CATEGORY_LABELS[category]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="notice-priority">Prioridad</label>
                  <select
                    id="notice-priority"
                    disabled={formDisabled}
                    value={draft.priority}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        priority: event.target.value as NoticePriority,
                      })
                    }
                  >
                    {noticePriorities.map((priority) => (
                      <option key={priority} value={priority}>
                        {NOTICE_PRIORITY_LABELS[priority]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="notice-zone">Zona afectada</label>
                  <input
                    id="notice-zone"
                    type="text"
                    maxLength={200}
                    disabled={formDisabled}
                    value={draft.affectedZone}
                    onChange={(event) =>
                      setDraft({ ...draft, affectedZone: event.target.value })
                    }
                  />
                </div>
              </div>

              <div className="filters-grid">
                <div className="field">
                  <label htmlFor="notice-place-id">
                    ID de edificio o parada (opcional)
                  </label>
                  <input
                    id="notice-place-id"
                    type="text"
                    maxLength={160}
                    disabled={formDisabled}
                    value={draft.placeId}
                    onChange={(event) =>
                      setDraft({ ...draft, placeId: event.target.value })
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="notice-transit-line">
                    Línea EMT asociada (opcional)
                  </label>
                  <input
                    id="notice-transit-line"
                    type="text"
                    maxLength={64}
                    disabled={formDisabled}
                    value={draft.transitLine}
                    onChange={(event) =>
                      setDraft({ ...draft, transitLine: event.target.value })
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="notice-latitude">Latitud dentro del campus</label>
                  <input
                    id="notice-latitude"
                    type="text"
                    placeholder="40.4486"
                    disabled={formDisabled}
                    value={draft.latitude}
                    onChange={(event) =>
                      setDraft({ ...draft, latitude: event.target.value })
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="notice-longitude">Longitud dentro del campus</label>
                  <input
                    id="notice-longitude"
                    type="text"
                    placeholder="-3.7262"
                    disabled={formDisabled}
                    value={draft.longitude}
                    onChange={(event) =>
                      setDraft({ ...draft, longitude: event.target.value })
                    }
                  />
                </div>
              </div>

              <div className="filters-grid">
                <div className="field">
                  <label htmlFor="notice-source-name">Fuente autorizada</label>
                  <input
                    id="notice-source-name"
                    type="text"
                    maxLength={160}
                    disabled={formDisabled}
                    value={draft.sourceName}
                    onChange={(event) =>
                      setDraft({ ...draft, sourceName: event.target.value })
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="notice-source-ref">
                    Referencia o documento fuente (opcional)
                  </label>
                  <input
                    id="notice-source-ref"
                    type="text"
                    maxLength={300}
                    disabled={formDisabled}
                    value={draft.sourceReference}
                    onChange={(event) =>
                      setDraft({ ...draft, sourceReference: event.target.value })
                    }
                  />
                </div>
              </div>

              <div className="filters-grid">
                <div className="field">
                  <label htmlFor="notice-starts-at">
                    Inicio de vigencia (hora local)
                  </label>
                  <input
                    id="notice-starts-at"
                    type="datetime-local"
                    disabled={formDisabled}
                    value={draft.startsAtLocal}
                    onChange={(event) =>
                      setDraft({ ...draft, startsAtLocal: event.target.value })
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="notice-expires-at">
                    Caducidad (opcional, hora local)
                  </label>
                  <input
                    id="notice-expires-at"
                    type="datetime-local"
                    disabled={formDisabled}
                    value={draft.expiresAtLocal}
                    onChange={(event) =>
                      setDraft({ ...draft, expiresAtLocal: event.target.value })
                    }
                  />
                </div>
              </div>

              <label className="checkbox-field">
                <input
                  type="checkbox"
                  disabled={formDisabled}
                  checked={draft.isRestriction}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      isRestriction: event.target.checked,
                      affectsRouting: event.target.checked
                        ? draft.affectsRouting
                        : false,
                    })
                  }
                />
                Es un cierre o restricción en el mapa del campus
              </label>

              <label className="checkbox-field">
                <input
                  type="checkbox"
                  disabled={formDisabled || !draft.isRestriction}
                  checked={draft.affectsRouting}
                  onChange={(event) =>
                    setDraft({ ...draft, affectsRouting: event.target.checked })
                  }
                />
                Restricción confirmada y acotada que puede afectar al cálculo de rutas
              </label>

              {draft.affectsRouting ? (
                <div className="field">
                  <label htmlFor="notice-route-note">
                    Nota explícita del alcance sobre rutas
                  </label>
                  <textarea
                    id="notice-route-note"
                    rows={2}
                    maxLength={500}
                    disabled={formDisabled}
                    value={draft.routeImpactNote}
                    onChange={(event) =>
                      setDraft({ ...draft, routeImpactNote: event.target.value })
                    }
                  />
                </div>
              ) : null}

              {!isWithdrawn ? (
                <div className="button-row">
                  <button
                    type="submit"
                    className="button button-primary"
                    disabled={actionsDisabled}
                  >
                    {creatingNew ? 'Crear borrador' : 'Guardar cambios'}
                  </button>

                  {selectedNotice ? (
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={actionsDisabled}
                      onClick={() => void handlePublishOrSchedule()}
                    >
                      {selectedNotice.status === 'published'
                        ? 'Actualizar publicación / programación'
                        : 'Publicar o programar aviso'}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </form>

            {selectedNotice && !isWithdrawn ? (
              <div
                style={{
                  borderTop: '1px solid var(--border)',
                  paddingTop: '1rem',
                }}
                className="section-stack"
              >
                <h3 style={{ margin: 0 }}>Retirar aviso</h3>
                <div className="field">
                  <label htmlFor="notice-withdraw-reason">Motivo de retirada</label>
                  <input
                    id="notice-withdraw-reason"
                    type="text"
                    maxLength={1000}
                    disabled={actionsDisabled}
                    placeholder="Ejemplo: Obra finalizada o aviso sustituido"
                    value={withdrawalReason}
                    onChange={(event) => setWithdrawalReason(event.target.value)}
                  />
                </div>
                <div>
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={actionsDisabled}
                    onClick={() => void handleWithdraw()}
                  >
                    Retirar aviso definitivamente
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
