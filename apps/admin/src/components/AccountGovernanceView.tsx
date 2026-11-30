import { useCallback, useEffect, useState } from 'react';
import {
  accountRoles,
  accountStatuses,
  type AccountRole,
  type AccountStatus,
  type AdminAccountSummary,
} from '@unimovil/contracts';
import { AdminApiError, adminApiClient } from '../api/admin-client';
import { ACCOUNT_STATUS_LABELS } from '../domain/catalog-admin';
import { ROLE_LABELS, formatLocalDateTime } from '../domain/incident-admin';

interface AccountGovernanceViewProps {
  currentUserId: string;
  onStatusNotice: (message: string) => void;
  onSessionExpired: () => void;
}

export function AccountGovernanceView({
  currentUserId,
  onStatusNotice,
  onSessionExpired,
}: AccountGovernanceViewProps) {
  const [queryText, setQueryText] = useState('');
  const [roleFilter, setRoleFilter] = useState<AccountRole | ''>('');
  const [statusFilter, setStatusFilter] = useState<AccountStatus | ''>('');
  const [page, setPage] = useState(1);

  const [accounts, setAccounts] = useState<readonly AdminAccountSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<AccountRole>('user');
  const [displayLabel, setDisplayLabel] = useState('');
  const [targetStatus, setTargetStatus] = useState<AccountStatus>('active');
  const [statusReason, setStatusReason] = useState('');
  const [confirmCriticalChange, setConfirmCriticalChange] = useState(false);
  const [actionError, setActionError] = useState('');
  const [busyAction, setBusyAction] = useState('');

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await adminApiClient.listAdminAccounts({
        query: queryText.trim() || undefined,
        role: roleFilter || undefined,
        accountStatus: statusFilter || undefined,
        page,
        limit: 25,
      });
      setAccounts(response.accounts);
      setTotal(response.total);
    } catch (cause) {
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
      setError(
        cause instanceof Error
          ? cause.message
          : 'No se pudo consultar el directorio de cuentas.',
      );
      setAccounts([]);
    } finally {
      setLoading(false);
    }
  }, [onSessionExpired, page, queryText, roleFilter, statusFilter]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const selectedAccount =
    accounts.find((item) => item.userId === selectedUserId) ?? null;

  function selectAccount(account: AdminAccountSummary) {
    setSelectedUserId(account.userId);
    setSelectedRole(account.role);
    setDisplayLabel(account.displayLabel ?? '');
    setTargetStatus(account.accountStatus);
    setStatusReason('');
    setConfirmCriticalChange(false);
    setActionError('');
  }

  async function handleSaveRole() {
    if (!selectedAccount) return;
    setActionError('');
    if (
      selectedAccount.role === 'admin' &&
      selectedRole !== 'admin' &&
      !confirmCriticalChange
    ) {
      setActionError(
        'Confirma explícitamente antes de retirar el rol de administrador (el servidor protegerá al último administrador activo).',
      );
      return;
    }

    setBusyAction('role');
    try {
      const response = await adminApiClient.updateAdminAccountRole(
        selectedAccount.userId,
        {
          expectedRevision: selectedAccount.revision,
          role: selectedRole,
          displayLabel: displayLabel.trim() || null,
        },
      );
      selectAccount(response.account);
      onStatusNotice(
        `Rol actualizado a «${ROLE_LABELS[response.account.role]}» y registrado en auditoría.`,
      );
      await loadAccounts();
    } catch (cause) {
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
      setActionError(
        cause instanceof Error
          ? cause.message
          : 'No se pudo actualizar el rol de la cuenta.',
      );
    } finally {
      setBusyAction('');
    }
  }

  async function handleSaveStatus() {
    if (!selectedAccount) return;
    setActionError('');
    if (statusReason.trim().length < 3) {
      setActionError('Debes indicar un motivo obligatorio para cambiar el estado.');
      return;
    }
    if (
      selectedAccount.role === 'admin' &&
      targetStatus !== 'active' &&
      !confirmCriticalChange
    ) {
      setActionError(
        'Confirma explícitamente antes de bloquear o desactivar una cuenta administradora.',
      );
      return;
    }

    setBusyAction('status');
    try {
      const response = await adminApiClient.updateAdminAccountStatus(
        selectedAccount.userId,
        {
          expectedRevision: selectedAccount.revision,
          accountStatus: targetStatus,
          reason: statusReason.trim(),
        },
      );
      selectAccount(response.account);
      onStatusNotice(
        `Estado de cuenta actualizado a «${ACCOUNT_STATUS_LABELS[response.account.accountStatus]}».`,
      );
      await loadAccounts();
    } catch (cause) {
      if (cause instanceof AdminApiError && cause.status === 401) {
        onSessionExpired();
      }
      setActionError(
        cause instanceof Error
          ? cause.message
          : 'No se pudo actualizar el estado de la cuenta.',
      );
    } finally {
      setBusyAction('');
    }
  }

  return (
    <section aria-labelledby="accounts-governance-title" className="queue-layout">
      <div className="card">
        <div
          className="pagination-bar"
          style={{ marginTop: 0, marginBottom: '0.75rem' }}
        >
          <div>
            <h2 id="accounts-governance-title" style={{ margin: 0 }}>
              Cuentas y roles (HU-076)
            </h2>
            <p className="muted-text" style={{ margin: '0.2rem 0 0' }}>
              Gestión reservada a administradores. El servidor impide retirar o bloquear
              al último administrador activo incluso ante peticiones simultáneas.
            </p>
          </div>
          <button
            type="button"
            className="button button-secondary"
            disabled={loading}
            onClick={() => void loadAccounts()}
          >
            Recargar
          </button>
        </div>

        <div className="filters-grid">
          <div className="field">
            <label htmlFor="acc-gov-query">Localizar cuenta</label>
            <input
              id="acc-gov-query"
              type="search"
              value={queryText}
              placeholder="Correo, etiqueta o ID"
              onChange={(event) => {
                setQueryText(event.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="field">
            <label htmlFor="acc-gov-role">Rol</label>
            <select
              id="acc-gov-role"
              value={roleFilter}
              onChange={(event) => {
                setRoleFilter(event.target.value as AccountRole | '');
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              {accountRoles.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="acc-gov-status">Estado</label>
            <select
              id="acc-gov-status"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as AccountStatus | '');
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              {accountStatuses.map((status) => (
                <option key={status} value={status}>
                  {ACCOUNT_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error ? (
          <div role="alert" className="alert-error">
            <p style={{ margin: '0 0 0.5rem' }}>{error}</p>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => void loadAccounts()}
            >
              Reintentar
            </button>
          </div>
        ) : null}

        {loading ? (
          <p aria-live="polite" className="muted-text">
            Consultando directorio de cuentas...
          </p>
        ) : accounts.length === 0 ? (
          <div className="alert-info">
            No hay cuentas que coincidan con los criterios de búsqueda.
          </div>
        ) : (
          <div className="queue-list">
            {accounts.map((account) => (
              <button
                key={account.userId}
                type="button"
                className="queue-item-button"
                aria-current={selectedUserId === account.userId ? 'true' : undefined}
                onClick={() => selectAccount(account)}
              >
                <div className="badge-row" style={{ justifyContent: 'space-between' }}>
                  <strong>{account.displayLabel || account.accountHint}</strong>
                  <span className="badge">{ROLE_LABELS[account.role]}</span>
                </div>
                <div className="badge-row">
                  <span
                    className={`badge ${
                      account.accountStatus === 'active'
                        ? 'badge-success'
                        : 'badge-danger'
                    }`}
                  >
                    {ACCOUNT_STATUS_LABELS[account.accountStatus]}
                  </span>
                  {account.userId === currentUserId ? (
                    <span className="badge">Tu sesión actual</span>
                  ) : null}
                </div>
                <div className="muted-text">
                  Indicio mínimo: {account.accountHint} · Rev. {account.revision}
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
        {!selectedAccount ? (
          <p className="muted-text">
            Selecciona una cuenta para revisar sus privilegios, asignar o retirar roles
            de gestor/administrador, o bloquear/reactivar su acceso operativo.
          </p>
        ) : (
          <div className="section-stack">
            <div>
              <h3 style={{ margin: 0 }}>
                {selectedAccount.displayLabel || selectedAccount.accountHint}
              </h3>
              <p className="muted-text" style={{ margin: '0.2rem 0 0' }}>
                ID: {selectedAccount.userId} · Indicio: {selectedAccount.accountHint}
              </p>
            </div>

            <dl className="meta-grid">
              <div>
                <dt>Rol asignado en servidor</dt>
                <dd>{ROLE_LABELS[selectedAccount.role]}</dd>
              </div>
              <div>
                <dt>Estado operativo</dt>
                <dd>{ACCOUNT_STATUS_LABELS[selectedAccount.accountStatus]}</dd>
              </div>
              <div>
                <dt>Último cambio</dt>
                <dd>{formatLocalDateTime(selectedAccount.updatedAt)}</dd>
              </div>
              <div>
                <dt>Motivo vigente</dt>
                <dd>{selectedAccount.statusReason ?? '—'}</dd>
              </div>
            </dl>

            {actionError ? (
              <div role="alert" className="alert-error">
                {actionError}
              </div>
            ) : null}

            <div className="alert-info">
              <h4 style={{ margin: '0 0 0.5rem' }}>Asignación de rol (solo admin)</h4>
              <div className="filters-grid">
                <div className="field">
                  <label htmlFor="acc-edit-role">Rol de plataforma</label>
                  <select
                    id="acc-edit-role"
                    value={selectedRole}
                    onChange={(event) =>
                      setSelectedRole(event.target.value as AccountRole)
                    }
                  >
                    {accountRoles.map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABELS[role]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="acc-edit-label">Etiqueta visible en gestión</label>
                  <input
                    id="acc-edit-label"
                    type="text"
                    value={displayLabel}
                    placeholder="Ej.: Gestor de catálogo Moncloa"
                    onChange={(event) => setDisplayLabel(event.target.value)}
                  />
                </div>
              </div>
              <button
                type="button"
                className="button button-primary"
                style={{ marginTop: '0.6rem' }}
                disabled={busyAction !== ''}
                onClick={() => void handleSaveRole()}
              >
                Guardar rol asignado
              </button>
            </div>

            <div className="alert-info">
              <h4 style={{ margin: '0 0 0.5rem' }}>Estado de la cuenta</h4>
              <p className="muted-text" style={{ margin: '0 0 0.5rem' }}>
                Bloquear o desactivar impide nuevas operaciones administrativas al
                instante, conservando historial y auditoría sin borrar la cuenta.
              </p>
              <div className="filters-grid">
                <div className="field">
                  <label htmlFor="acc-edit-status">Estado destino</label>
                  <select
                    id="acc-edit-status"
                    value={targetStatus}
                    onChange={(event) =>
                      setTargetStatus(event.target.value as AccountStatus)
                    }
                  >
                    {accountStatuses.map((status) => (
                      <option key={status} value={status}>
                        {ACCOUNT_STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="acc-edit-status-reason">Motivo obligatorio *</label>
                  <input
                    id="acc-edit-status-reason"
                    type="text"
                    value={statusReason}
                    placeholder="Motivo auditable del cambio de estado"
                    onChange={(event) => setStatusReason(event.target.value)}
                  />
                </div>
              </div>

              {selectedAccount.role === 'admin' ? (
                <label
                  className="checkbox-field"
                  htmlFor="acc-confirm-admin-change"
                  style={{ marginTop: '0.5rem' }}
                >
                  <input
                    id="acc-confirm-admin-change"
                    type="checkbox"
                    checked={confirmCriticalChange}
                    onChange={(event) => setConfirmCriticalChange(event.target.checked)}
                  />
                  Confirmo el cambio sobre una cuenta con rol de administrador
                </label>
              ) : null}

              <button
                type="button"
                className="button button-danger"
                style={{ marginTop: '0.6rem' }}
                disabled={busyAction !== ''}
                onClick={() => void handleSaveStatus()}
              >
                Aplicar estado de cuenta
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
