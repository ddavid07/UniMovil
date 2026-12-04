import { useCallback, useEffect, useState } from 'react';
import type {
  AccountRole,
  TransitImportRunSummary,
  TransitSourceHealthSummary,
} from '@unimovil/contracts';
import { AdminApiError, adminApiClient } from '../api/admin-client';
import { GtfsImportPanel } from './GtfsImportPanel';
import { TransitEntitiesPanel } from './TransitEntitiesPanel';

interface TransitManagementViewProps {
  role: AccountRole;
  onStatusNotice: (message: string) => void;
  onSessionExpired: () => void;
}

type TransitTab = 'import' | 'entities';

export function TransitManagementView({
  role,
  onStatusNotice,
  onSessionExpired,
}: TransitManagementViewProps) {
  const [activeTab, setActiveTab] = useState<TransitTab>('import');
  const [health, setHealth] = useState<TransitSourceHealthSummary | null>(null);
  const [imports, setImports] = useState<readonly TransitImportRunSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadHealthAndImports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [healthRes, importsRes] = await Promise.all([
        adminApiClient.getTransitSourceHealth(),
        role === 'admin'
          ? adminApiClient.listGtfsImports()
          : Promise.resolve({ imports: [] }),
      ]);
      setHealth(healthRes.health);
      setImports(importsRes.imports);
    } catch (cause) {
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
      setError(
        cause instanceof Error
          ? cause.message
          : 'No se pudo cargar el estado de transporte e importaciones GTFS.',
      );
    } finally {
      setLoading(false);
    }
  }, [onSessionExpired, role]);

  useEffect(() => {
    void loadHealthAndImports();
  }, [loadHealthAndImports]);

  return (
    <section aria-labelledby="transit-management-title" className="section-stack">
      <div className="card">
        <div className="pagination-bar" style={{ marginTop: 0 }}>
          <div>
            <h2 id="transit-management-title" style={{ margin: 0 }}>
              Transporte e importación GTFS EMT (Sprint 11)
            </h2>
            <p className="muted-text" style={{ margin: '0.2rem 0 0' }}>
              Separación entre registros manuales, snapshot EMT de solo lectura fuente y
              desactivación administrativa local persistente.
            </p>
          </div>
          <div className="button-row" role="tablist" aria-label="Vistas de transporte">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'import'}
              className="button button-secondary"
              aria-pressed={activeTab === 'import'}
              onClick={() => setActiveTab('import')}
            >
              Salud e importación GTFS
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'entities'}
              className="button button-secondary"
              aria-pressed={activeTab === 'entities'}
              onClick={() => setActiveTab('entities')}
            >
              Paradas y líneas
            </button>
          </div>
        </div>
      </div>

      {error ? (
        <div role="alert" className="alert-error">
          {error}
        </div>
      ) : null}

      {activeTab === 'import' ? (
        <GtfsImportPanel
          role={role}
          health={health}
          imports={imports}
          loading={loading}
          onRefresh={loadHealthAndImports}
          onStatusNotice={onStatusNotice}
          onSessionExpired={onSessionExpired}
        />
      ) : (
        <TransitEntitiesPanel
          onStatusNotice={onStatusNotice}
          onSessionExpired={onSessionExpired}
          onDataChanged={loadHealthAndImports}
        />
      )}
    </section>
  );
}
