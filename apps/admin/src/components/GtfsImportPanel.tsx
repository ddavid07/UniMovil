import { adminFailure } from '../api/admin-client';
import { useRef, useState, type FormEvent } from 'react';
import type {
  AccountRole,
  GtfsValidationIssue,
  TransitImportRunSummary,
  TransitSourceHealthSummary,
} from '@unimovil/contracts';
import { AdminApiError, adminApiClient } from '../api/admin-client';
import { formatLocalDateTime } from '../domain/incident-admin';
import { resolveNoticeInstantIso } from '../domain/notices-admin';
import {
  evaluateGtfsConfirmControl,
  formatTransitHealthDates,
  GTFS_ISSUE_CATEGORY_LABELS,
  GTFS_ISSUE_SEVERITY_LABELS,
  GTFS_VALIDITY_LABELS,
  TRANSIT_IMPORT_STATUS_LABELS,
} from '../domain/transit-admin';

interface GtfsImportPanelProps {
  role: AccountRole;
  health: TransitSourceHealthSummary | null;
  imports: readonly TransitImportRunSummary[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onStatusNotice: (message: string) => void;
  onSessionExpired: () => void;
}

function validityBadgeClass(
  state: TransitSourceHealthSummary['validityState'],
): string {
  if (state === 'valid') return 'badge badge-success';
  if (state === 'outdated') return 'badge badge-danger';
  return 'badge badge-warning';
}

function IssueListTable({ issues }: { issues: readonly GtfsValidationIssue[] }) {
  if (issues.length === 0) {
    return (
      <p className="muted-text" style={{ marginTop: '0.5rem' }}>
        Sin errores ni advertencias registradas.
      </p>
    );
  }
  return (
    <div className="audit-table-wrap" style={{ marginTop: '0.65rem' }}>
      <table className="audit-table">
        <thead>
          <tr>
            <th scope="col">Severidad</th>
            <th scope="col">Categoría</th>
            <th scope="col">Archivo</th>
            <th scope="col">Fila / Campo</th>
            <th scope="col">Detalle accionable</th>
          </tr>
        </thead>
        <tbody>
          {issues.map((issue, idx) => (
            <tr key={`${issue.code}-${issue.file}-${issue.row ?? 'x'}-${idx}`}>
              <td>
                <span
                  className={
                    issue.severity === 'blocking'
                      ? 'badge badge-danger'
                      : 'badge badge-warning'
                  }
                >
                  {GTFS_ISSUE_SEVERITY_LABELS[issue.severity]}
                </span>
              </td>
              <td>{GTFS_ISSUE_CATEGORY_LABELS[issue.category]}</td>
              <td>
                <code>{issue.file}</code>
              </td>
              <td>
                {issue.row !== null ? `Fila ${issue.row}` : 'General'}
                {issue.field ? ` · ${issue.field}` : ''}
              </td>
              <td>{issue.message}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function GtfsImportPanel({
  role,
  health,
  imports,
  loading,
  onRefresh,
  onStatusNotice,
  onSessionExpired,
}: GtfsImportPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [providerUpdatedLocal, setProviderUpdatedLocal] = useState('');
  const [previewRun, setPreviewRun] = useState<TransitImportRunSummary | null>(null);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState('');
  const [error, setError] = useState('');

  const isAdmin = role === 'admin';
  const confirmControl = evaluateGtfsConfirmControl(previewRun, busyAction !== '');
  const dates = health ? formatTransitHealthDates(health) : null;

  async function handleRecordCheck() {
    if (!health) return;
    setBusyAction('check');
    setError('');
    try {
      const providerIso = providerUpdatedLocal.trim()
        ? resolveNoticeInstantIso(providerUpdatedLocal)
        : undefined;
      await adminApiClient.recordTransitSourceCheck({
        expectedRevision: health.activeSnapshotRevision,
        ...(providerIso ? { providerUpdatedAt: providerIso } : {}),
      });
      onStatusNotice(
        'Comprobación manual de la fuente GTFS registrada sin alterar las fechas de importación.',
      );
      await onRefresh();
    } catch (cause) {
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
      setError(adminFailure(cause).message);
    } finally {
      setBusyAction('');
    }
  }

  async function handlePreview(event: FormEvent) {
    event.preventDefault();
    if (!selectedFile) {
      setError('Selecciona primero un archivo ZIP GTFS de EMT Madrid.');
      return;
    }
    setBusyAction('preview');
    setError('');
    try {
      const providerIso = providerUpdatedLocal.trim()
        ? resolveNoticeInstantIso(providerUpdatedLocal)
        : null;
      const response = await adminApiClient.previewGtfsImport(
        selectedFile,
        providerIso,
      );
      setPreviewRun(response.importRun);
      await onRefresh();
      if (response.importRun.status === 'preview_blocked') {
        onStatusNotice(
          'Validación completada con errores bloqueantes: el snapshot activo permanece intacto.',
        );
      } else if (response.importRun.status === 'noop_idempotent') {
        onStatusNotice(
          'El archivo coincide exactamente con el snapshot activo actual (mismo SHA-256).',
        );
      } else {
        onStatusNotice(
          'Vista previa GTFS generada correctamente. Revisa el alcance y confirma cuando proceda.',
        );
      }
    } catch (cause) {
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
      setError(adminFailure(cause).message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleApplyPreview() {
    if (!previewRun || !confirmControl.allowed) return;
    setBusyAction('apply');
    setError('');
    try {
      const response = await adminApiClient.applyGtfsImport(previewRun.id, {
        expectedActiveSnapshotRevision: health?.activeSnapshotRevision,
      });
      setPreviewRun(response.importRun);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await onRefresh();
      onStatusNotice(
        `Snapshot GTFS aplicado atómicamente (SHA-256 ${response.importRun.archiveSha256.slice(0, 12)}...).`,
      );
    } catch (cause) {
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
      setError(adminFailure(cause).message);
      await onRefresh();
    } finally {
      setBusyAction('');
    }
  }

  return (
    <div className="section-stack">
      {error ? (
        <div role="alert" className="alert-error">
          {error}
        </div>
      ) : null}

      <section className="card" aria-labelledby="gtfs-health-title">
        <div className="pagination-bar" style={{ marginTop: 0 }}>
          <div>
            <h3 id="gtfs-health-title" style={{ margin: 0 }}>
              Salud y vigencia del snapshot GTFS EMT (HU-075)
            </h3>
            <p className="muted-text" style={{ margin: '0.2rem 0 0' }}>
              Cada fecha se conserva por separado; sin intervalo evaluable la vigencia
              figura como no declarada y las incidencias previas mantienen el último
              snapshot válido activo.
            </p>
          </div>
          <div className="button-row">
            <button
              type="button"
              className="button button-secondary"
              disabled={loading || busyAction !== ''}
              onClick={() => void handleRecordCheck()}
            >
              {busyAction === 'check' ? 'Registrando...' : 'Marcar comprobación'}
            </button>
            <button
              type="button"
              className="button button-secondary"
              disabled={loading || busyAction !== ''}
              onClick={() => void onRefresh()}
            >
              Actualizar
            </button>
          </div>
        </div>

        {health && dates ? (
          <>
            <div className="badge-row" style={{ marginTop: '0.75rem' }}>
              <span className={validityBadgeClass(health.validityState)}>
                {GTFS_VALIDITY_LABELS[health.validityState]}
                {health.validityState === 'outdated'
                  ? ' · Vigencia vencida. Comprueba el calendario de servicio.'
                  : health.validityState === 'unknown'
                    ? ' · Vigencia no declarada. Confirma el periodo en la fuente.'
                    : null}
              </span>
              <span className="badge">{health.license}</span>
              <span className="badge">
                Paradas: {health.counts.gtfsStops} GTFS · {health.counts.manualStops}{' '}
                manuales
              </span>
              <span className="badge">
                Líneas: {health.counts.gtfsLines} GTFS · {health.counts.manualLines}{' '}
                manuales
              </span>
              {health.counts.locallyDeactivatedStops +
                health.counts.locallyDeactivatedLines >
              0 ? (
                <span className="badge badge-warning">
                  Desactivación local activa: {health.counts.locallyDeactivatedStops}{' '}
                  paradas / {health.counts.locallyDeactivatedLines} líneas
                </span>
              ) : null}
            </div>

            <dl className="meta-grid">
              <div>
                <dt>Actualización declarada (EMT)</dt>
                <dd>{dates.providerUpdatedLabel}</dd>
              </div>
              <div>
                <dt>Última importación aplicada</dt>
                <dd>{dates.importedLabel}</dd>
              </div>
              <div>
                <dt>Última comprobación</dt>
                <dd>{dates.checkedLabel}</dd>
              </div>
              <div>
                <dt>Intervalo de servicio del feed</dt>
                <dd>{dates.serviceWindowLabel}</dd>
              </div>
              <div>
                <dt>Hash SHA-256 activo</dt>
                <dd>
                  <code>
                    {health.activeSnapshotSha256
                      ? `${health.activeSnapshotSha256.slice(0, 16)}...`
                      : 'Sin snapshot activo'}
                  </code>
                </dd>
              </div>
              <div>
                <dt>Fuente autorizada</dt>
                <dd>
                  <a href={health.sourceUrl} target="_blank" rel="noreferrer">
                    {health.sourceName}
                  </a>
                </dd>
              </div>
            </dl>

            {health.hasPendingRetry ? (
              <div className="alert-error" style={{ marginBottom: 0 }}>
                <strong>Último intento fallido o bloqueado (HU-080):</strong>{' '}
                {health.lastAttemptAt
                  ? formatLocalDateTime(health.lastAttemptAt)
                  : 'reciente'}
                . El último snapshot válido permanece activo; revisa las causas y carga
                un archivo ZIP corregido.
                <IssueListTable issues={health.lastBlockingIssues} />
              </div>
            ) : null}
          </>
        ) : (
          <p className="muted-text" style={{ marginTop: '0.75rem' }}>
            {loading
              ? 'Consultando salud del transporte...'
              : 'Sin información de snapshot disponible.'}
          </p>
        )}
      </section>

      <section className="card" aria-labelledby="gtfs-import-title">
        <h3 id="gtfs-import-title" style={{ marginTop: 0 }}>
          Importar snapshot estático GTFS oficial de EMT Madrid (HU-074 · HU-080)
        </h3>

        {!isAdmin ? (
          <div className="alert-info" style={{ marginBottom: 0 }}>
            Tu cuenta tiene rol de <strong>gestor</strong>. Solo una cuenta con rol{' '}
            <strong>administrador</strong> puede cargar, validar y aplicar nuevos
            snapshots GTFS EMT. Puedes continuar gestionando registros manuales y
            desactivaciones locales en la pestaña «Paradas y líneas».
          </div>
        ) : (
          <>
            <p className="muted-text">
              Importación manual por archivo completo (`.zip`). Primero se validan
              estructura, relaciones y cobertura del Campus de Moncloa en staging;
              ningún error bloqueante modifica los datos publicados.
            </p>

            <form
              onSubmit={(event) => void handlePreview(event)}
              className="filters-grid"
            >
              <div className="field">
                <label htmlFor="gtfs-zip-input">
                  Archivo ZIP GTFS EMT (máx. 20 MiB)
                </label>
                <input
                  id="gtfs-zip-input"
                  ref={fileInputRef}
                  type="file"
                  accept=".zip,application/zip,application/x-zip-compressed"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    setSelectedFile(file);
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="gtfs-provider-updated">
                  Actualización declarada por EMT (opcional)
                </label>
                <input
                  id="gtfs-provider-updated"
                  type="datetime-local"
                  value={providerUpdatedLocal}
                  onChange={(event) => setProviderUpdatedLocal(event.target.value)}
                />
              </div>
              <div
                className="field"
                style={{ justifyContent: 'flex-end', alignItems: 'flex-start' }}
              >
                <button
                  type="submit"
                  className="button button-primary"
                  disabled={!selectedFile || busyAction !== ''}
                >
                  {busyAction === 'preview'
                    ? 'Validando ZIP en staging...'
                    : 'Validar y previsualizar snapshot'}
                </button>
              </div>
            </form>

            {previewRun ? (
              <div className="notice-preview-card" style={{ marginTop: '1rem' }}>
                <div className="pagination-bar" style={{ marginTop: 0 }}>
                  <div className="badge-row" style={{ marginBottom: 0 }}>
                    <strong>Vista previa: {previewRun.fileName}</strong>
                    <span
                      className={
                        previewRun.status === 'preview_blocked'
                          ? 'badge badge-danger'
                          : previewRun.status === 'applied'
                            ? 'badge badge-success'
                            : 'badge'
                      }
                    >
                      {TRANSIT_IMPORT_STATUS_LABELS[previewRun.status]}
                    </span>
                    <span className={validityBadgeClass(previewRun.validityState)}>
                      {GTFS_VALIDITY_LABELS[previewRun.validityState]}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="button button-primary"
                    disabled={!confirmControl.allowed}
                    onClick={() => void handleApplyPreview()}
                  >
                    {busyAction === 'apply'
                      ? 'Aplicando transacción...'
                      : 'Confirmar y aplicar snapshot completo'}
                  </button>
                </div>

                <p className="muted-text" style={{ margin: '0.5rem 0' }}>
                  {confirmControl.reason}
                </p>

                <dl className="meta-grid">
                  <div>
                    <dt>SHA-256</dt>
                    <dd>
                      <code>{previewRun.archiveSha256.slice(0, 16)}...</code>
                    </dd>
                  </div>
                  <div>
                    <dt>Intervalo declarado</dt>
                    <dd>
                      {previewRun.declaredServiceStart && previewRun.declaredServiceEnd
                        ? `${previewRun.declaredServiceStart} → ${previewRun.declaredServiceEnd}`
                        : 'No declarado / desconocido'}
                    </dd>
                  </div>
                  <div>
                    <dt>Paradas (altas / act. / bajas)</dt>
                    <dd>
                      +{previewRun.diff.stopsCreated} / ~{previewRun.diff.stopsUpdated}{' '}
                      / -{previewRun.diff.stopsDeactivated}
                    </dd>
                  </div>
                  <div>
                    <dt>Líneas (altas / act. / bajas)</dt>
                    <dd>
                      +{previewRun.diff.linesCreated} / ~{previewRun.diff.linesUpdated}{' '}
                      / -{previewRun.diff.linesDeactivated}
                    </dd>
                  </div>
                  <div>
                    <dt>Patrones / viajes / sin cambios</dt>
                    <dd>
                      {previewRun.diff.patternsCount} / {previewRun.diff.tripsCount} /{' '}
                      {previewRun.diff.unchangedSkipped}
                    </dd>
                  </div>
                  <div>
                    <dt>Incidencias detectadas</dt>
                    <dd>
                      {previewRun.blockingCount} bloqueantes · {previewRun.warningCount}{' '}
                      advertencias
                    </dd>
                  </div>
                </dl>

                <IssueListTable issues={previewRun.issues} />
              </div>
            ) : null}

            <div style={{ marginTop: '1.25rem' }}>
              <h4 style={{ margin: '0 0 0.5rem' }}>
                Historial de intentos e importaciones recientes
              </h4>
              {(loading || error) && !imports.length ? null : imports.length === 0 ? (
                <p className="muted-text">
                  No hay ejecuciones de importación registradas todavía.
                </p>
              ) : (
                <div className="audit-table-wrap">
                  <table className="audit-table">
                    <thead>
                      <tr>
                        <th scope="col">Fecha</th>
                        <th scope="col">Archivo y SHA-256</th>
                        <th scope="col">Estado</th>
                        <th scope="col">Alcance / Vigencia</th>
                        <th scope="col">Errores</th>
                        <th scope="col">Detalle</th>
                      </tr>
                    </thead>
                    <tbody>
                      {imports.map((run) => {
                        const isExpanded = expandedRunId === run.id;
                        return (
                          <tr key={run.id}>
                            <td>{formatLocalDateTime(run.createdAt)}</td>
                            <td>
                              <div>{run.fileName}</div>
                              <code className="muted-text">
                                {run.archiveSha256.slice(0, 12)}...
                              </code>
                            </td>
                            <td>
                              <span
                                className={
                                  run.status === 'preview_blocked' ||
                                  run.status === 'failed'
                                    ? 'badge badge-danger'
                                    : run.status === 'applied'
                                      ? 'badge badge-success'
                                      : 'badge'
                                }
                              >
                                {TRANSIT_IMPORT_STATUS_LABELS[run.status]}
                              </span>
                            </td>
                            <td>
                              <div>{GTFS_VALIDITY_LABELS[run.validityState]}</div>
                              <div className="muted-text">
                                P +{run.diff.stopsCreated}/~{run.diff.stopsUpdated}/-
                                {run.diff.stopsDeactivated} · L +{run.diff.linesCreated}
                                /~
                                {run.diff.linesUpdated}/-{run.diff.linesDeactivated}
                              </div>
                            </td>
                            <td>
                              {run.blockingCount} bloq. / {run.warningCount} adv.
                            </td>
                            <td>
                              {run.issues.length > 0 ? (
                                <button
                                  type="button"
                                  className="button button-secondary"
                                  onClick={() =>
                                    setExpandedRunId(isExpanded ? null : run.id)
                                  }
                                >
                                  {isExpanded ? 'Ocultar' : 'Ver causas'}
                                </button>
                              ) : (
                                <span className="muted-text">Sin incidencias</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {expandedRunId ? (
                <div className="card" style={{ marginTop: '0.75rem' }}>
                  <strong>Incidencias del intento seleccionado</strong>
                  <IssueListTable
                    issues={
                      imports.find((item) => item.id === expandedRunId)?.issues ?? []
                    }
                  />
                </div>
              ) : null}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
