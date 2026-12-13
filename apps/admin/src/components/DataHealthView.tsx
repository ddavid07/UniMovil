import { adminFailure } from '../api/admin-client';
import { useCallback, useEffect, useState } from 'react';
import {
  accessibilityCertaintyStatuses,
  dataHealthDomains,
  dataSourceSyncStatuses,
  type AccessibilityCertaintyStatus,
  type AdminDataHealthRecord,
  type AdminDataSourceSummary,
  type DataHealthDomain,
  type DataSourceSyncStatus,
} from '@unimovil/contracts';
import { AdminApiError, adminApiClient } from '../api/admin-client';
import { CERTAINTY_STATUS_LABELS } from '../domain/accessibility-admin';
import {
  DATA_DOMAIN_LABELS,
  DATA_SYNC_STATUS_LABELS,
  HEALTH_STATE_LABELS,
  WORKFLOW_STATUS_LABELS,
} from '../domain/catalog-admin';
import { formatLocalDateTime } from '../domain/incident-admin';

interface DataHealthViewProps {
  onStatusNotice: (message: string) => void;
  onSessionExpired: () => void;
}

export function DataHealthView({
  onStatusNotice,
  onSessionExpired,
}: DataHealthViewProps) {
  const [domainFilter, setDomainFilter] = useState<DataHealthDomain | ''>('');
  const [certaintyFilter, setCertaintyFilter] = useState<
    AccessibilityCertaintyStatus | ''
  >('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [hasErrorOnly, setHasErrorOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [datasets, setDatasets] = useState<readonly AdminDataSourceSummary[]>([]);
  const [records, setRecords] = useState<readonly AdminDataHealthRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ReturnType<typeof adminFailure> | null>(null);

  const [editingDataset, setEditingDataset] = useState<AdminDataSourceSummary | null>(
    null,
  );
  const [datasetStatus, setDatasetStatus] = useState<DataSourceSyncStatus>('ok');
  const [datasetErrorSummary, setDatasetErrorSummary] = useState('');
  const [savingDataset, setSavingDataset] = useState(false);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await adminApiClient.getCatalogDataHealth({
        domain: domainFilter || undefined,
        certaintyStatus: certaintyFilter || undefined,
        overdueOnly: overdueOnly ? 'true' : undefined,
        hasError: hasErrorOnly ? 'true' : undefined,
        search: search.trim() || undefined,
        page,
        limit: 25,
      });
      setDatasets(response.datasets);
      setRecords(response.records);
      setTotal(response.total);
    } catch (cause) {
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
      setError(adminFailure(cause));
      setDatasets([]);
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [
    certaintyFilter,
    domainFilter,
    hasErrorOnly,
    onSessionExpired,
    overdueOnly,
    page,
    search,
  ]);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  async function handleSaveDatasetHealth() {
    if (!editingDataset) return;
    setSavingDataset(true);
    setError(null);
    try {
      await adminApiClient.updateDataSourceHealth(editingDataset.datasetKey, {
        expectedRevision: editingDataset.revision,
        syncStatus: datasetStatus,
        lastCheckedAt: new Date().toISOString(),
        lastErrorSummary:
          datasetStatus === 'error'
            ? datasetErrorSummary.trim() || 'Incidencia de actualización registrada'
            : null,
      });
      setEditingDataset(null);
      onStatusNotice(
        `Estado de revisión actualizado para «${editingDataset.displayName}».`,
      );
      await loadHealth();
    } catch (cause) {
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
      setError(adminFailure(cause));
    } finally {
      setSavingDataset(false);
    }
  }

  return (
    <section aria-labelledby="data-health-title" className="section-stack">
      <div className="card">
        <div className="pagination-bar" style={{ marginTop: 0 }}>
          <div>
            <h2 id="data-health-title" style={{ margin: 0 }}>
              Estado de los datos y vigencia (HU-075)
            </h2>
            <p className="muted-text" style={{ margin: '0.2rem 0 0' }}>
              Vigencia base: lugares 365 días, accesibilidad 90 días (o menor según
              origen). Las categorías se revisan al publicar y no caducan
              automáticamente.
            </p>
          </div>
          <button
            type="button"
            className="button button-secondary"
            disabled={loading}
            onClick={() => void loadHealth()}
          >
            Actualizar
          </button>
        </div>

        {error ? (
          <div role="alert" className="alert-error" style={{ marginTop: '0.75rem' }}>
            <p style={{ margin: '0 0 0.5rem' }}>{error.message}</p>
            {error.retryable ? (
              <button
                type="button"
                className="button button-secondary"
                onClick={() => void loadHealth()}
              >
                Reintentar
              </button>
            ) : null}
          </div>
        ) : null}

        {loading && datasets.length === 0 ? (
          <p aria-live="polite" className="muted-text">
            Cargando resumen de conjuntos...
          </p>
        ) : error && !datasets.length ? null : datasets.length === 0 ? (
          <div className="alert-info" style={{ marginTop: '0.75rem' }}>
            No hay conjuntos de datos configurados en el entorno local.
          </div>
        ) : (
          <div className="filters-grid" style={{ marginTop: '0.85rem' }}>
            {datasets.map((dataset) => (
              <article key={dataset.datasetKey} className="notice-preview-card">
                <div className="badge-row" style={{ justifyContent: 'space-between' }}>
                  <strong>{dataset.displayName}</strong>
                  <span
                    className={`badge ${
                      dataset.syncStatus === 'error' || dataset.isOverdue
                        ? 'badge-danger'
                        : 'badge-success'
                    }`}
                  >
                    {DATA_SYNC_STATUS_LABELS[dataset.syncStatus]}
                  </span>
                </div>
                <p className="muted-text" style={{ margin: '0.35rem 0' }}>
                  Fuente: {dataset.sourceName} ({dataset.acquisitionMethod})
                </p>
                <dl className="meta-grid">
                  <div>
                    <dt>Última actualización</dt>
                    <dd>{formatLocalDateTime(dataset.lastUpdatedAt)}</dd>
                  </div>
                  <div>
                    <dt>Última comprobación</dt>
                    <dd>{formatLocalDateTime(dataset.lastCheckedAt)}</dd>
                  </div>
                  <div>
                    <dt>Próxima revisión</dt>
                    <dd>
                      {dataset.nextReviewAt
                        ? formatLocalDateTime(dataset.nextReviewAt)
                        : 'En cada publicación'}
                    </dd>
                  </div>
                  <div>
                    <dt>Registros / vencidos / errores</dt>
                    <dd>
                      {dataset.totalCount} total · {dataset.overdueCount} vencidos ·{' '}
                      {dataset.errorCount} errores
                    </dd>
                  </div>
                </dl>
                {dataset.isOverdue ? (
                  <p role="status">
                    Revisión vencida. Contrasta los datos con la fuente antes de
                    publicarlos.
                  </p>
                ) : null}
                {dataset.lastErrorSummary ? (
                  <p className="alert-error" style={{ margin: '0.4rem 0' }}>
                    Detalle interno: {dataset.lastErrorSummary}
                  </p>
                ) : null}
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => {
                    setEditingDataset(dataset);
                    setDatasetStatus(dataset.syncStatus);
                    setDatasetErrorSummary(dataset.lastErrorSummary ?? '');
                  }}
                >
                  Registrar comprobación o estado
                </button>
              </article>
            ))}
          </div>
        )}

        {editingDataset ? (
          <div className="alert-info" style={{ marginTop: '0.85rem' }}>
            <strong>Actualizar conjunto: {editingDataset.displayName}</strong>
            <div className="filters-grid" style={{ marginTop: '0.5rem' }}>
              <div className="field">
                <label htmlFor="ds-sync-status">Estado de actualización</label>
                <select
                  id="ds-sync-status"
                  value={datasetStatus}
                  onChange={(event) =>
                    setDatasetStatus(event.target.value as DataSourceSyncStatus)
                  }
                >
                  {dataSourceSyncStatuses.map((status) => (
                    <option key={status} value={status}>
                      {DATA_SYNC_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="ds-error-summary">
                  Resumen interno de error (solo visible en administración)
                </label>
                <input
                  id="ds-error-summary"
                  type="text"
                  disabled={datasetStatus === 'ok'}
                  value={datasetErrorSummary}
                  onChange={(event) => setDatasetErrorSummary(event.target.value)}
                />
              </div>
            </div>
            <div className="button-row" style={{ marginTop: '0.5rem' }}>
              <button
                type="button"
                className="button button-primary"
                disabled={savingDataset}
                onClick={() => void handleSaveDatasetHealth()}
              >
                Confirmar comprobación actual
              </button>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => {
                  if (window.confirm('¿Descartar los cambios en la fuente?'))
                    setEditingDataset(null);
                }}
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Registros supervisados ({total})</h3>

        <div className="filters-grid">
          <div className="field">
            <label htmlFor="health-filter-domain">Conjunto</label>
            <select
              id="health-filter-domain"
              value={domainFilter}
              onChange={(event) => {
                setDomainFilter(event.target.value as DataHealthDomain | '');
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              {dataHealthDomains.map((item) => (
                <option key={item} value={item}>
                  {DATA_DOMAIN_LABELS[item]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="health-filter-certainty">Certeza (accesibilidad)</label>
            <select
              id="health-filter-certainty"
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
            <label htmlFor="health-filter-search">Buscar</label>
            <input
              id="health-filter-search"
              type="search"
              value={search}
              placeholder="Nombre, código o fuente"
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="button-row">
            <label className="checkbox-field" htmlFor="health-filter-overdue">
              <input
                id="health-filter-overdue"
                type="checkbox"
                checked={overdueOnly}
                onChange={(event) => {
                  setOverdueOnly(event.target.checked);
                  setPage(1);
                }}
              />
              Solo revisión vencida
            </label>
            <label className="checkbox-field" htmlFor="health-filter-errors">
              <input
                id="health-filter-errors"
                type="checkbox"
                checked={hasErrorOnly}
                onChange={(event) => {
                  setHasErrorOnly(event.target.checked);
                  setPage(1);
                }}
              />
              Con errores
            </label>
          </div>
        </div>

        {loading ? (
          <p aria-live="polite" className="muted-text">
            Cargando registros supervisados...
          </p>
        ) : error && !records.length ? null : records.length === 0 ? (
          <div className="alert-info">
            No se han encontrado registros con esos filtros de salud o caducidad.
          </div>
        ) : (
          <div className="audit-table-wrap">
            <table
              className="audit-table"
              aria-label="Registros supervisados de salud y vigencia"
            >
              <thead>
                <tr>
                  <th scope="col">Registro</th>
                  <th scope="col">Fuente y método</th>
                  <th scope="col">Últ. actualización / comprobación</th>
                  <th scope="col">Próxima revisión</th>
                  <th scope="col">Estado / certeza</th>
                </tr>
              </thead>
              <tbody>
                {records.map((item) => (
                  <tr key={`${item.domain}-${item.recordId}`}>
                    <td>
                      <strong>{item.title}</strong>
                      <div className="muted-text">
                        {DATA_DOMAIN_LABELS[item.domain]} · {item.publicId} ·{' '}
                        {WORKFLOW_STATUS_LABELS[item.status]}
                      </div>
                    </td>
                    <td>
                      <div>{item.sourceName}</div>
                      <div className="muted-text">{item.acquisitionMethod}</div>
                    </td>
                    <td>
                      <div>Act.: {formatLocalDateTime(item.updatedAt)}</div>
                      <div className="muted-text">
                        Comp.: {formatLocalDateTime(item.checkedAt)}
                      </div>
                    </td>
                    <td>
                      {item.reviewDueAt
                        ? formatLocalDateTime(item.reviewDueAt)
                        : 'Sin caducidad temporal'}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          item.healthState === 'overdue' || item.healthState === 'error'
                            ? 'badge-danger'
                            : 'badge-success'
                        }`}
                      >
                        {HEALTH_STATE_LABELS[item.healthState]}
                      </span>
                      {item.effectiveCertaintyStatus ? (
                        <div className="muted-text">
                          Certeza efectiva:{' '}
                          {CERTAINTY_STATUS_LABELS[item.effectiveCertaintyStatus]}
                        </div>
                      ) : null}
                      {item.syncErrorMessage ? (
                        <div className="muted-text">Error: {item.syncErrorMessage}</div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
    </section>
  );
}
