import { useDraftGuard } from './useDraftGuard';
import { adminFailure } from '../api/admin-client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  manualTransitQualityStatuses,
  transitSourceKinds,
  type AdminTransitLine,
  type AdminTransitStop,
  type ManualTransitQualityStatus,
  type TransitSourceKind,
} from '@unimovil/contracts';
import { AdminApiError, adminApiClient } from '../api/admin-client';
import {
  buildManualLineCreatePayload,
  buildManualLineUpdatePayload,
  buildManualStopCreatePayload,
  buildManualStopUpdatePayload,
  createEmptyLineDraft,
  createEmptyStopDraft,
  isGtfsImmutableRecord,
  lineToFormDraft,
  MANUAL_QUALITY_LABELS,
  stopToFormDraft,
  TRANSIT_SOURCE_LABELS,
  validateManualLineDraft,
  validateManualStopDraft,
  type TransitLineFormDraft,
  type TransitStopFormDraft,
} from '../domain/transit-admin';

interface TransitEntitiesPanelProps {
  onStatusNotice: (message: string) => void;
  onSessionExpired: () => void;
  onDataChanged: () => Promise<void>;
}

type EntitySubTab = 'stops' | 'lines';
const WEEKDAY_SHORT_LABELS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;

export function TransitEntitiesPanel({
  onStatusNotice,
  onSessionExpired,
  onDataChanged,
}: TransitEntitiesPanelProps) {
  const [subTab, setSubTab] = useState<EntitySubTab>('stops');
  const [sourceFilter, setSourceFilter] = useState<TransitSourceKind | ''>('');
  const [includeDeactivated, setIncludeDeactivated] = useState(true);
  const [includeMissing, setIncludeMissing] = useState(false);
  const [search, setSearch] = useState('');

  const [stops, setStops] = useState<readonly AdminTransitStop[]>([]);
  const [lines, setLines] = useState<readonly AdminTransitLine[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const stopGuard = useDraftGuard();
  const [creatingStop, setCreatingStop] = useState(false);
  const [stopDraft, setStopDraft] = useState<TransitStopFormDraft>(() =>
    createEmptyStopDraft(),
  );
  const [stopDeactivateReason, setStopDeactivateReason] = useState('');

  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  const lineGuard = useDraftGuard();
  const [creatingLine, setCreatingLine] = useState(false);
  const [lineDraft, setLineDraft] = useState<TransitLineFormDraft>(() =>
    createEmptyLineDraft(),
  );
  const [lineDeactivateReason, setLineDeactivateReason] = useState('');

  const loadEntities = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const commonQuery = {
        sourceKind: sourceFilter || undefined,
        includeDeactivated: includeDeactivated ? 'true' : 'false',
        includeMissing: includeMissing ? 'true' : 'false',
        search: search.trim() || undefined,
        limit: 100,
      } as const;
      const [stopsRes, linesRes] = await Promise.all([
        adminApiClient.listAdminTransitStops(commonQuery),
        adminApiClient.listAdminTransitLines(commonQuery),
      ]);
      setStops(stopsRes.stops);
      setLines(linesRes.lines);
    } catch (cause) {
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
      setError(adminFailure(cause).message);
    } finally {
      setLoading(false);
    }
  }, [includeDeactivated, includeMissing, onSessionExpired, search, sourceFilter]);

  useEffect(() => {
    void loadEntities();
  }, [loadEntities]);

  const selectedStop = stops.find((item) => item.id === selectedStopId) ?? null;
  const selectedLine = lines.find((item) => item.id === selectedLineId) ?? null;
  const stopImmutable = selectedStop
    ? isGtfsImmutableRecord(selectedStop.sourceKind)
    : false;
  const lineImmutable = selectedLine
    ? isGtfsImmutableRecord(selectedLine.sourceKind)
    : false;

  async function handleSaveStop(event: FormEvent) {
    event.preventDefault();
    if (creatingStop && !stopGuard.canCreate()) return;
    const validationError = validateManualStopDraft(stopDraft, creatingStop);
    if (validationError) {
      setError(validationError);
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (creatingStop) {
        const res = await adminApiClient.createManualTransitStop(
          buildManualStopCreatePayload(stopDraft),
        );
        setCreatingStop(false);
        setSelectedStopId(res.stop.id);
        stopGuard.clear();
        setStopDraft(stopToFormDraft(res.stop));
        onStatusNotice(`Parada manual «${res.stop.name}» creada.`);
      } else if (selectedStop) {
        const res = await adminApiClient.updateManualTransitStop(
          selectedStop.id,
          buildManualStopUpdatePayload(stopDraft, selectedStop.revision),
        );
        stopGuard.clear();
        setStopDraft(stopToFormDraft(res.stop));
        onStatusNotice(`Parada manual «${res.stop.name}» actualizada.`);
      }
      await loadEntities();
      await onDataChanged();
    } catch (cause) {
      if (creatingStop) stopGuard.failed(cause);
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
      setError(adminFailure(cause).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleStopLocalStatus(deactivate: boolean) {
    if (!selectedStop) return;
    if (deactivate && stopDeactivateReason.trim().length < 3) {
      setError(
        'Indica un motivo de al menos 3 caracteres para desactivar localmente la parada.',
      );
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await adminApiClient.setTransitStopLocalStatus(selectedStop.id, {
        expectedRevision: selectedStop.revision,
        deactivated: deactivate,
        reason: deactivate ? stopDeactivateReason.trim() : undefined,
      });
      setStopDeactivateReason('');
      stopGuard.clear();
      setStopDraft(stopToFormDraft(res.stop));
      onStatusNotice(
        deactivate
          ? `Parada «${res.stop.name}» desactivada localmente (persistirá tras futuros imports).`
          : `Parada «${res.stop.name}» reactivada localmente.`,
      );
      await loadEntities();
      await onDataChanged();
    } catch (cause) {
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
      setError(adminFailure(cause).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveLine(event: FormEvent) {
    event.preventDefault();
    if (creatingLine && !lineGuard.canCreate()) return;
    const validationError = validateManualLineDraft(lineDraft, creatingLine);
    if (validationError) {
      setError(validationError);
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (creatingLine) {
        const res = await adminApiClient.createManualTransitLine(
          buildManualLineCreatePayload(lineDraft),
        );
        setCreatingLine(false);
        setSelectedLineId(res.line.id);
        lineGuard.clear();
        setLineDraft(lineToFormDraft(res.line));
        onStatusNotice(
          `Línea manual «${res.line.reference} · ${res.line.name}» creada.`,
        );
      } else if (selectedLine) {
        const res = await adminApiClient.updateManualTransitLine(
          selectedLine.id,
          buildManualLineUpdatePayload(lineDraft, selectedLine.revision),
        );
        lineGuard.clear();
        setLineDraft(lineToFormDraft(res.line));
        onStatusNotice(
          `Línea manual «${res.line.reference} · ${res.line.name}» actualizada.`,
        );
      }
      await loadEntities();
      await onDataChanged();
    } catch (cause) {
      if (creatingLine) lineGuard.failed(cause);
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
      setError(adminFailure(cause).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleLineLocalStatus(deactivate: boolean) {
    if (!selectedLine) return;
    if (deactivate && lineDeactivateReason.trim().length < 3) {
      setError(
        'Indica un motivo de al menos 3 caracteres para desactivar localmente la línea.',
      );
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await adminApiClient.setTransitLineLocalStatus(selectedLine.id, {
        expectedRevision: selectedLine.revision,
        deactivated: deactivate,
        reason: deactivate ? lineDeactivateReason.trim() : undefined,
      });
      setLineDeactivateReason('');
      lineGuard.clear();
      setLineDraft(lineToFormDraft(res.line));
      onStatusNotice(
        deactivate
          ? `Línea «${res.line.reference}» desactivada localmente (persistirá tras futuros imports).`
          : `Línea «${res.line.reference}» reactivada localmente.`,
      );
      await loadEntities();
      await onDataChanged();
    } catch (cause) {
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
      setError(adminFailure(cause).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="section-stack">
      {error ? (
        <div role="alert" className="alert-error">
          {error}
        </div>
      ) : null}

      <section className="card">
        <div className="pagination-bar" style={{ marginTop: 0 }}>
          <div
            className="button-row"
            role="tablist"
            aria-label="Entidades de transporte"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'stops'}
              className="button button-secondary"
              aria-pressed={subTab === 'stops'}
              onClick={() => setSubTab('stops')}
            >
              Paradas ({stops.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'lines'}
              className="button button-secondary"
              aria-pressed={subTab === 'lines'}
              onClick={() => setSubTab('lines')}
            >
              Líneas y horarios ({lines.length})
            </button>
          </div>
          <button
            type="button"
            className="button button-secondary"
            disabled={loading || busy}
            onClick={() => void loadEntities()}
          >
            Actualizar
          </button>
        </div>

        <div className="filters-grid" style={{ marginTop: '0.85rem', marginBottom: 0 }}>
          <div className="field">
            <label htmlFor="transit-source-filter">Origen</label>
            <select
              id="transit-source-filter"
              value={sourceFilter}
              onChange={(event) =>
                setSourceFilter(event.target.value as TransitSourceKind | '')
              }
            >
              <option value="">Todos los orígenes</option>
              {transitSourceKinds.map((kind) => (
                <option key={kind} value={kind}>
                  {TRANSIT_SOURCE_LABELS[kind]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="transit-search">Buscar código o nombre</label>
            <input
              id="transit-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Ej. 4514, 44, Rectorado..."
            />
          </div>
          <label className="checkbox-field" style={{ alignSelf: 'end' }}>
            <input
              type="checkbox"
              checked={includeDeactivated}
              onChange={(event) => setIncludeDeactivated(event.target.checked)}
            />
            Mostrar desactivación local
          </label>
          <label className="checkbox-field" style={{ alignSelf: 'end' }}>
            <input
              type="checkbox"
              checked={includeMissing}
              onChange={(event) => setIncludeMissing(event.target.checked)}
            />
            Mostrar omitidas en último GTFS
          </label>
        </div>
      </section>

      {subTab === 'stops' ? (
        <div className="queue-layout">
          <section className="card">
            <div
              className="pagination-bar"
              style={{ marginTop: 0, marginBottom: '0.75rem' }}
            >
              <h3 style={{ margin: 0 }}>Paradas del conjunto</h3>
              <button
                type="button"
                className="button button-primary"
                onClick={() => {
                  if (!stopGuard.replace()) return;
                  setCreatingStop(true);
                  setSelectedStopId(null);
                  setStopDraft(createEmptyStopDraft());
                  setError('');
                }}
              >
                Nueva parada manual
              </button>
            </div>
            {(loading || error) && !stops.length ? null : stops.length === 0 ? (
              <p className="muted-text">No hay paradas con los filtros aplicados.</p>
            ) : (
              <ul className="queue-list">
                {stops.map((stop) => (
                  <li key={stop.id}>
                    <button
                      type="button"
                      className="queue-item-button"
                      aria-current={
                        !creatingStop && selectedStopId === stop.id ? 'true' : undefined
                      }
                      onClick={() => {
                        if (!stopGuard.replace()) return;
                        setCreatingStop(false);
                        setSelectedStopId(stop.id);
                        setStopDraft(stopToFormDraft(stop));
                        setStopDeactivateReason('');
                        setError('');
                      }}
                    >
                      <div className="badge-row">
                        <span className="badge">
                          {TRANSIT_SOURCE_LABELS[stop.sourceKind]}
                        </span>
                        <span
                          className={
                            stop.isEffectivelyActive
                              ? 'badge badge-success'
                              : 'badge badge-danger'
                          }
                        >
                          {stop.isEffectivelyActive ? 'Activa al público' : 'Inactiva'}
                        </span>
                        {stop.manualQualityStatus ? (
                          <span className="badge badge-warning">
                            {MANUAL_QUALITY_LABELS[stop.manualQualityStatus]}
                          </span>
                        ) : null}
                        {stop.sourceMissingInLatestSnapshot ? (
                          <span className="badge badge-danger">Omitida en GTFS</span>
                        ) : null}
                      </div>
                      <strong>
                        {stop.reference} · {stop.name}
                      </strong>
                      <div className="muted-text">
                        ID: {stop.externalStopId} · rev. {stop.revision}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            {!creatingStop && !selectedStop ? (
              <p className="muted-text">
                Selecciona una parada para inspeccionarla o crea una nueva parada
                manual.
              </p>
            ) : (
              <div className="section-stack">
                <h3 style={{ margin: 0 }}>
                  {creatingStop
                    ? 'Nueva parada manual'
                    : `${selectedStop?.reference} · ${selectedStop?.name}`}
                </h3>

                {!creatingStop && stopImmutable ? (
                  <div className="alert-info" style={{ marginBottom: 0 }}>
                    <strong>Registro procedente de EMT GTFS:</strong> sus campos de
                    origen no pueden editarse manualmente. Puedes aplicar o retirar una{' '}
                    <strong>desactivación administrativa local</strong> más abajo sin
                    alterar los datos EMT.
                  </div>
                ) : null}

                <form
                  {...stopGuard.fields}
                  onSubmit={(event) => void handleSaveStop(event)}
                  className="section-stack"
                >
                  <div className="filters-grid" style={{ marginBottom: 0 }}>
                    <div className="field">
                      <label htmlFor="stop-code">Código parada</label>
                      <input
                        id="stop-code"
                        value={stopDraft.externalStopId}
                        disabled={!creatingStop}
                        onChange={(event) =>
                          setStopDraft({
                            ...stopDraft,
                            externalStopId: event.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="stop-ref">Referencia visible</label>
                      <input
                        id="stop-ref"
                        value={stopDraft.reference}
                        disabled={!creatingStop && stopImmutable}
                        onChange={(event) =>
                          setStopDraft({ ...stopDraft, reference: event.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="stop-name">Nombre público</label>
                    <input
                      id="stop-name"
                      value={stopDraft.name}
                      disabled={!creatingStop && stopImmutable}
                      onChange={(event) =>
                        setStopDraft({ ...stopDraft, name: event.target.value })
                      }
                    />
                  </div>

                  <div className="filters-grid" style={{ marginBottom: 0 }}>
                    <div className="field">
                      <label htmlFor="stop-lat">Latitud (Moncloa)</label>
                      <input
                        id="stop-lat"
                        value={stopDraft.latitude}
                        disabled={!creatingStop && stopImmutable}
                        onChange={(event) =>
                          setStopDraft({ ...stopDraft, latitude: event.target.value })
                        }
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="stop-lng">Longitud (Moncloa)</label>
                      <input
                        id="stop-lng"
                        value={stopDraft.longitude}
                        disabled={!creatingStop && stopImmutable}
                        onChange={(event) =>
                          setStopDraft({ ...stopDraft, longitude: event.target.value })
                        }
                      />
                    </div>
                  </div>

                  {(creatingStop || !stopImmutable) && (
                    <>
                      <div className="field">
                        <label htmlFor="stop-quality">Calidad manual (HU-072.4)</label>
                        <select
                          id="stop-quality"
                          value={stopDraft.manualQualityStatus}
                          onChange={(event) =>
                            setStopDraft({
                              ...stopDraft,
                              manualQualityStatus: event.target
                                .value as ManualTransitQualityStatus,
                            })
                          }
                        >
                          {manualTransitQualityStatuses.map((status) => (
                            <option key={status} value={status}>
                              {MANUAL_QUALITY_LABELS[status]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="submit"
                        className="button button-primary"
                        disabled={busy}
                      >
                        {creatingStop
                          ? 'Crear parada manual'
                          : 'Guardar cambios manuales'}
                      </button>
                    </>
                  )}
                </form>

                {selectedStop ? (
                  <div className="notice-preview-card">
                    <h4 style={{ marginTop: 0 }}>
                      Desactivación administrativa local (HU-072.5)
                    </h4>
                    <p className="muted-text" style={{ marginTop: 0 }}>
                      {selectedStop.localDeactivated
                        ? `Desactivada localmente (${selectedStop.localDeactivationReason}). Se mantendrá desactivada tras futuros imports hasta su reactivación explícita.`
                        : 'Actualmente sin bloqueo administrativo local.'}
                    </p>
                    {selectedStop.localDeactivated ? (
                      <button
                        type="button"
                        className="button button-secondary"
                        disabled={busy}
                        onClick={() => void handleToggleStopLocalStatus(false)}
                      >
                        Reactivar parada localmente
                      </button>
                    ) : (
                      <div className="section-stack">
                        <div className="field">
                          <label htmlFor="stop-deactivate-reason">
                            Motivo obligatorio de desactivación local
                          </label>
                          <input
                            id="stop-deactivate-reason"
                            value={stopDeactivateReason}
                            onChange={(event) =>
                              setStopDeactivateReason(event.target.value)
                            }
                            placeholder="Ej. Marquesina trasladada temporalmente por obras"
                          />
                        </div>
                        <button
                          type="button"
                          className="button button-danger"
                          disabled={busy}
                          onClick={() => void handleToggleStopLocalStatus(true)}
                        >
                          Desactivar parada localmente
                        </button>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="queue-layout">
          <section className="card">
            <div
              className="pagination-bar"
              style={{ marginTop: 0, marginBottom: '0.75rem' }}
            >
              <h3 style={{ margin: 0 }}>Líneas del conjunto</h3>
              <button
                type="button"
                className="button button-primary"
                onClick={() => {
                  if (!lineGuard.replace()) return;
                  setCreatingLine(true);
                  setSelectedLineId(null);
                  setLineDraft(createEmptyLineDraft());
                  setError('');
                }}
              >
                Nueva línea manual
              </button>
            </div>
            {(loading || error) && !lines.length ? null : lines.length === 0 ? (
              <p className="muted-text">No hay líneas con los filtros aplicados.</p>
            ) : (
              <ul className="queue-list">
                {lines.map((line) => (
                  <li key={line.id}>
                    <button
                      type="button"
                      className="queue-item-button"
                      aria-current={
                        !creatingLine && selectedLineId === line.id ? 'true' : undefined
                      }
                      onClick={() => {
                        if (!lineGuard.replace()) return;
                        setCreatingLine(false);
                        setSelectedLineId(line.id);
                        setLineDraft(lineToFormDraft(line));
                        setLineDeactivateReason('');
                        setError('');
                      }}
                    >
                      <div className="badge-row">
                        <span className="badge">
                          {TRANSIT_SOURCE_LABELS[line.sourceKind]}
                        </span>
                        <span
                          className={
                            line.isEffectivelyActive
                              ? 'badge badge-success'
                              : 'badge badge-danger'
                          }
                        >
                          {line.isEffectivelyActive ? 'Activa al público' : 'Inactiva'}
                        </span>
                        {line.manualQualityStatus ? (
                          <span className="badge badge-warning">
                            {MANUAL_QUALITY_LABELS[line.manualQualityStatus]}
                          </span>
                        ) : null}
                        {line.sourceMissingInLatestSnapshot ? (
                          <span className="badge badge-danger">Omitida en GTFS</span>
                        ) : null}
                      </div>
                      <strong>
                        Línea {line.reference} · {line.name}
                      </strong>
                      <div className="muted-text">
                        {line.patternsCount} recorridos · {line.tripsCount} salidas ·
                        rev. {line.revision}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            {!creatingLine && !selectedLine ? (
              <p className="muted-text">
                Selecciona una línea para revisar sus recorridos/horarios o crea una
                nueva línea manual.
              </p>
            ) : (
              <div className="section-stack">
                <h3 style={{ margin: 0 }}>
                  {creatingLine
                    ? 'Nueva línea manual'
                    : `Línea ${selectedLine?.reference} · ${selectedLine?.name}`}
                </h3>

                {!creatingLine && lineImmutable ? (
                  <div className="alert-info" style={{ marginBottom: 0 }}>
                    <strong>Registro procedente de EMT GTFS:</strong> los nombres,
                    paradas ordenadas, recorridos y horarios provienen del snapshot EMT
                    y no se editan manualmente (<code>{selectedLine?.tripsCount}</code>{' '}
                    salidas programadas en <code>{selectedLine?.patternsCount}</code>{' '}
                    patrones). Puedes gestionar su desactivación administrativa local
                    más abajo.
                  </div>
                ) : null}

                <form
                  {...lineGuard.fields}
                  onSubmit={(event) => void handleSaveLine(event)}
                  className="section-stack"
                >
                  <div className="filters-grid" style={{ marginBottom: 0 }}>
                    <div className="field">
                      <label htmlFor="line-code">Código de línea</label>
                      <input
                        id="line-code"
                        value={lineDraft.externalLineId}
                        disabled={!creatingLine}
                        onChange={(event) =>
                          setLineDraft({
                            ...lineDraft,
                            externalLineId: event.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="line-ref">Referencia visible</label>
                      <input
                        id="line-ref"
                        value={lineDraft.reference}
                        disabled={!creatingLine && lineImmutable}
                        onChange={(event) =>
                          setLineDraft({ ...lineDraft, reference: event.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="line-name">Denominación de línea</label>
                    <input
                      id="line-name"
                      value={lineDraft.name}
                      disabled={!creatingLine && lineImmutable}
                      onChange={(event) =>
                        setLineDraft({ ...lineDraft, name: event.target.value })
                      }
                    />
                  </div>

                  <div className="filters-grid" style={{ marginBottom: 0 }}>
                    <div className="field">
                      <label htmlFor="line-headsign">Cabecera de recorrido</label>
                      <input
                        id="line-headsign"
                        value={lineDraft.headsign}
                        disabled={!creatingLine && lineImmutable}
                        onChange={(event) =>
                          setLineDraft({ ...lineDraft, headsign: event.target.value })
                        }
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="line-stops">
                        Paradas ordenadas (códigos separados por coma)
                      </label>
                      <input
                        id="line-stops"
                        value={lineDraft.stopIdsText}
                        disabled={!creatingLine && lineImmutable}
                        onChange={(event) =>
                          setLineDraft({
                            ...lineDraft,
                            stopIdsText: event.target.value,
                          })
                        }
                        placeholder="Ej. 4514, 1688"
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="line-departures">
                      Salidas programadas (HH:MM:SS separadas por coma)
                    </label>
                    <input
                      id="line-departures"
                      value={lineDraft.departuresText}
                      disabled={!creatingLine && lineImmutable}
                      onChange={(event) =>
                        setLineDraft({
                          ...lineDraft,
                          departuresText: event.target.value,
                        })
                      }
                    />
                  </div>

                  {(creatingLine || !lineImmutable) && (
                    <>
                      <div className="filters-grid" style={{ marginBottom: 0 }}>
                        <div className="field">
                          <label htmlFor="line-start">Inicio calendario</label>
                          <input
                            id="line-start"
                            type="date"
                            value={lineDraft.startDate}
                            onChange={(event) =>
                              setLineDraft({
                                ...lineDraft,
                                startDate: event.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="field">
                          <label htmlFor="line-end">Fin calendario</label>
                          <input
                            id="line-end"
                            type="date"
                            value={lineDraft.endDate}
                            onChange={(event) =>
                              setLineDraft({
                                ...lineDraft,
                                endDate: event.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="field">
                          <label htmlFor="line-quality">
                            Calidad manual (HU-072.4)
                          </label>
                          <select
                            id="line-quality"
                            value={lineDraft.manualQualityStatus}
                            onChange={(event) =>
                              setLineDraft({
                                ...lineDraft,
                                manualQualityStatus: event.target
                                  .value as ManualTransitQualityStatus,
                              })
                            }
                          >
                            {manualTransitQualityStatuses.map((status) => (
                              <option key={status} value={status}>
                                {MANUAL_QUALITY_LABELS[status]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div
                        className="button-row"
                        role="group"
                        aria-label="Días activos"
                      >
                        {WEEKDAY_SHORT_LABELS.map((label, dayIdx) => (
                          <label key={label} className="checkbox-field">
                            <input
                              type="checkbox"
                              checked={lineDraft.weekdays[dayIdx]}
                              onChange={(event) => {
                                const next = [
                                  ...lineDraft.weekdays,
                                ] as TransitLineFormDraft['weekdays'];
                                next[dayIdx] = event.target.checked;
                                setLineDraft({ ...lineDraft, weekdays: next });
                              }}
                            />
                            {label}
                          </label>
                        ))}
                      </div>

                      <button
                        type="submit"
                        className="button button-primary"
                        disabled={busy}
                      >
                        {creatingLine
                          ? 'Crear línea manual'
                          : 'Guardar cambios manuales'}
                      </button>
                    </>
                  )}
                </form>

                {selectedLine ? (
                  <div className="notice-preview-card">
                    <h4 style={{ marginTop: 0 }}>
                      Desactivación administrativa local (HU-072.5)
                    </h4>
                    <p className="muted-text" style={{ marginTop: 0 }}>
                      {selectedLine.localDeactivated
                        ? `Desactivada localmente (${selectedLine.localDeactivationReason}). Se conservará tras futuros imports GTFS hasta su reactivación explícita.`
                        : 'Actualmente sin bloqueo administrativo local.'}
                    </p>
                    {selectedLine.localDeactivated ? (
                      <button
                        type="button"
                        className="button button-secondary"
                        disabled={busy}
                        onClick={() => void handleToggleLineLocalStatus(false)}
                      >
                        Reactivar línea localmente
                      </button>
                    ) : (
                      <div className="section-stack">
                        <div className="field">
                          <label htmlFor="line-deactivate-reason">
                            Motivo obligatorio de desactivación local
                          </label>
                          <input
                            id="line-deactivate-reason"
                            value={lineDeactivateReason}
                            onChange={(event) =>
                              setLineDeactivateReason(event.target.value)
                            }
                            placeholder="Ej. Servicio especial suspendido en periodo no lectivo"
                          />
                        </div>
                        <button
                          type="button"
                          className="button button-danger"
                          disabled={busy}
                          onClick={() => void handleToggleLineLocalStatus(true)}
                        >
                          Desactivar línea localmente
                        </button>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
