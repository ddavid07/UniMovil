import { confirmNavigation } from './components/useDraftGuard';
import { adminFailure } from './api/admin-client';
import { useCallback, useEffect, useState } from 'react';
import type {
  AdminIncidentDetail,
  AdminIncidentSummary,
  ManagerSummary,
} from '@unimovil/contracts';
import { adminApiClient, AdminApiError, type SessionUser } from './api/admin-client';
import { AccessibilityManagementView } from './components/AccessibilityManagementView';
import { AccountGovernanceView } from './components/AccountGovernanceView';
import { AuditLogView } from './components/AuditLogView';
import { CatalogManagementView } from './components/CatalogManagementView';
import { DataHealthView } from './components/DataHealthView';
import { IncidentDetailPanel } from './components/IncidentDetailPanel';
import {
  IncidentQueueView,
  type QueueFiltersState,
} from './components/IncidentQueueView';
import { NoticesManagementView } from './components/NoticesManagementView';
import { SignInView } from './components/SignInView';
import { TransitManagementView } from './components/TransitManagementView';
import { ACCOUNT_STATUS_LABELS } from './domain/catalog-admin';
import {
  ROLE_LABELS,
  canAccessAuditLog,
  canOperateManagementQueue,
} from './domain/incident-admin';

type ActiveSection =
  | 'queue'
  | 'notices'
  | 'catalog'
  | 'accessibility'
  | 'health'
  | 'transit'
  | 'accounts'
  | 'audit';

const INITIAL_FILTERS: QueueFiltersState = {
  status: '',
  category: '',
  assignedTo: '',
  visibility: '',
  includeClosedOrResolved: false,
  page: 1,
};

export function App() {
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [section, setSection] = useState<ActiveSection>('queue');
  const [filters, setFilters] = useState<QueueFiltersState>(INITIAL_FILTERS);
  const [incidents, setIncidents] = useState<readonly AdminIncidentSummary[]>([]);
  const [totalIncidents, setTotalIncidents] = useState(0);
  const [managers, setManagers] = useState<readonly ManagerSummary[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [queueError, setQueueError] = useState<ReturnType<typeof adminFailure> | null>(
    null,
  );
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminIncidentDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<ReturnType<
    typeof adminFailure
  > | null>(null);
  const [notice, setNotice] = useState('');

  const loadSession = useCallback(async () => {
    setCheckingSession(true);
    try {
      const response = await adminApiClient.getSession();
      setSessionUser(response.user);
    } catch {
      setSessionUser(null);
    } finally {
      setCheckingSession(false);
    }
  }, []);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const loadManagers = useCallback(async () => {
    if (!sessionUser || !canOperateManagementQueue(sessionUser.role)) return;
    try {
      const response = await adminApiClient.listManagers();
      setManagers(response.managers);
    } catch {
      setManagers([]);
    }
  }, [sessionUser]);

  const loadQueue = useCallback(async () => {
    if (!sessionUser || !canOperateManagementQueue(sessionUser.role)) return;
    setLoadingQueue(true);
    setQueueError(null);
    try {
      const response = await adminApiClient.listIncidents({
        status: filters.status || undefined,
        category: filters.category || undefined,
        assignedTo: filters.assignedTo || undefined,
        visibility: filters.visibility || undefined,
        includeClosedOrResolved: filters.includeClosedOrResolved ? 'true' : 'false',
        page: filters.page,
        limit: 25,
      });
      setIncidents(response.incidents);
      setTotalIncidents(response.total);
    } catch (cause) {
      if (cause instanceof AdminApiError && cause.status === 401) {
        setSessionUser(null);
      }
      setQueueError(adminFailure(cause));
      setIncidents([]);
    } finally {
      setLoadingQueue(false);
    }
  }, [filters, sessionUser]);

  const loadDetail = useCallback(
    async (incidentId: string) => {
      if (!sessionUser || !canOperateManagementQueue(sessionUser.role)) return;
      setLoadingDetail(true);
      setDetailError(null);
      try {
        const response = await adminApiClient.getIncidentDetail(incidentId);
        setDetail(response.incident);
      } catch (cause) {
        setDetailError(adminFailure(cause));
        setDetail(null);
      } finally {
        setLoadingDetail(false);
      }
    },
    [sessionUser],
  );

  useEffect(() => {
    void loadManagers();
  }, [loadManagers]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (selectedIncidentId) {
      void loadDetail(selectedIncidentId);
    } else {
      setDetail(null);
    }
  }, [loadDetail, selectedIncidentId]);

  async function handleSignOut() {
    await adminApiClient.signOut().catch(() => undefined);
    setSessionUser(null);
    setSelectedIncidentId(null);
    setDetail(null);
    setIncidents([]);
    setNotice('');
  }

  return (
    <>
      <a className="skip-link" href="#admin-main">
        Saltar al contenido principal
      </a>
      <header className="admin-header">
        <div className="admin-brand">
          <h1>UniMovil · Administración</h1>
          <p>
            Gestión de incidencias, avisos, catálogo, accesibilidad, salud de datos,
            cuentas y auditoría (entorno local separado del cliente público)
          </p>
        </div>

        {sessionUser ? (
          <nav className="admin-nav" aria-label="Navegación administrativa">
            <span className="badge admin-role">{ROLE_LABELS[sessionUser.role]}</span>
            {canOperateManagementQueue(sessionUser.role) &&
            (sessionUser.accountStatus ?? 'active') === 'active' ? (
              <>
                <button
                  type="button"
                  className="button button-secondary"
                  aria-pressed={section === 'queue'}
                  onClick={() => {
                    if (section !== 'queue' && confirmNavigation()) setSection('queue');
                  }}
                >
                  Cola de incidencias
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  aria-pressed={section === 'notices'}
                  onClick={() => {
                    if (section !== 'notices' && confirmNavigation())
                      setSection('notices');
                  }}
                >
                  Avisos y restricciones
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  aria-pressed={section === 'catalog'}
                  onClick={() => {
                    if (section !== 'catalog' && confirmNavigation())
                      setSection('catalog');
                  }}
                >
                  Catálogo
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  aria-pressed={section === 'accessibility'}
                  onClick={() => {
                    if (section !== 'accessibility' && confirmNavigation())
                      setSection('accessibility');
                  }}
                >
                  Accesibilidad
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  aria-pressed={section === 'health'}
                  onClick={() => {
                    if (section !== 'health' && confirmNavigation())
                      setSection('health');
                  }}
                >
                  Estado de datos
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  aria-pressed={section === 'transit'}
                  onClick={() => {
                    if (section !== 'transit' && confirmNavigation())
                      setSection('transit');
                  }}
                >
                  Transporte y GTFS
                </button>
              </>
            ) : null}
            {canAccessAuditLog(sessionUser.role) &&
            (sessionUser.accountStatus ?? 'active') === 'active' ? (
              <>
                <button
                  type="button"
                  className="button button-secondary"
                  aria-pressed={section === 'accounts'}
                  onClick={() => {
                    if (section !== 'accounts' && confirmNavigation())
                      setSection('accounts');
                  }}
                >
                  Cuentas y roles
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  aria-pressed={section === 'audit'}
                  onClick={() => {
                    if (section !== 'audit' && confirmNavigation()) setSection('audit');
                  }}
                >
                  Auditoría administrativa
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="button button-secondary sign-out"
              onClick={() => {
                if (confirmNavigation()) void handleSignOut();
              }}
            >
              Cerrar sesión
            </button>
          </nav>
        ) : null}
      </header>

      <main id="admin-main" className="admin-main" tabIndex={-1}>
        {checkingSession ? (
          <p aria-live="polite" className="muted-text">
            Comprobando sesión...
          </p>
        ) : !sessionUser ? (
          <SignInView
            onSignedIn={(user) => {
              setSessionUser(user);
              setSection('queue');
              setNotice('');
            }}
          />
        ) : (sessionUser.accountStatus ?? 'active') !== 'active' ? (
          <section className="card" role="alert">
            <h2 style={{ marginTop: 0 }}>Cuenta sin acceso operativo</h2>
            <p>
              Tu cuenta se encuentra en estado «
              {ACCOUNT_STATUS_LABELS[sessionUser.accountStatus ?? 'blocked']}» y no
              puede realizar operaciones administrativas.
            </p>
          </section>
        ) : !canOperateManagementQueue(sessionUser.role) ? (
          <section className="card" role="alert">
            <h2 style={{ marginTop: 0 }}>Acceso restringido</h2>
            <p>
              Tu cuenta tiene el rol «{ROLE_LABELS[sessionUser.role]}». Solo las cuentas
              con rol de gestor o administrador asignado desde servidor pueden acceder a
              la gestión administrativa.
            </p>
          </section>
        ) : (
          <>
            {notice ? (
              <div role="status" aria-live="polite" className="alert-success">
                {notice}
              </div>
            ) : null}

            {section === 'audit' && canAccessAuditLog(sessionUser.role) ? (
              <AuditLogView />
            ) : section === 'accounts' && canAccessAuditLog(sessionUser.role) ? (
              <AccountGovernanceView
                currentUserId={sessionUser.id}
                onStatusNotice={setNotice}
                onSessionExpired={() => setSessionUser(null)}
              />
            ) : section === 'catalog' ? (
              <CatalogManagementView
                onStatusNotice={setNotice}
                onSessionExpired={() => setSessionUser(null)}
              />
            ) : section === 'accessibility' ? (
              <AccessibilityManagementView
                onStatusNotice={setNotice}
                onSessionExpired={() => setSessionUser(null)}
              />
            ) : section === 'health' ? (
              <DataHealthView
                onStatusNotice={setNotice}
                onSessionExpired={() => setSessionUser(null)}
              />
            ) : section === 'transit' ? (
              <TransitManagementView
                role={sessionUser.role}
                onStatusNotice={setNotice}
                onSessionExpired={() => setSessionUser(null)}
              />
            ) : section === 'notices' ? (
              <NoticesManagementView
                onStatusNotice={setNotice}
                onSessionExpired={() => setSessionUser(null)}
              />
            ) : (
              <div className="queue-layout">
                <IncidentQueueView
                  incidents={incidents}
                  managers={managers}
                  filters={filters}
                  selectedIncidentId={selectedIncidentId}
                  total={totalIncidents}
                  loading={loadingQueue}
                  error={queueError}
                  onFiltersChange={setFilters}
                  onSelectIncident={(id) => {
                    setNotice('');
                    setSelectedIncidentId(id);
                  }}
                  onRetry={() => void loadQueue()}
                />
                <IncidentDetailPanel
                  incident={detail}
                  managers={managers}
                  loading={loadingDetail}
                  error={detailError}
                  onReload={() => {
                    if (selectedIncidentId) void loadDetail(selectedIncidentId);
                  }}
                  onIncidentUpdated={(updated, message) => {
                    setDetail(updated);
                    setNotice(message);
                    void loadQueue();
                  }}
                />
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
