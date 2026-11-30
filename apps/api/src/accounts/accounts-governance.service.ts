import { ConflictException, Inject, Injectable } from '@nestjs/common';
import {
  formatAccountHint,
  type AccountRole,
  type AccountStatus,
  type AdminAccountQuery,
  type AdminAccountSummary,
  type UpdateAccountRoleInput,
  type UpdateAccountStatusInput,
} from '@unimovil/contracts';
import { AuthService, type AuthenticatedUser } from '../auth/auth.service';
import { DatabaseService } from '../database/database.service';
import { IncidentAuditService } from '../incidents/incident-audit.service';
import {
  assertUuid,
  rejectedNotFound,
  RejectedGovernanceActionError,
  runAuditedMutation,
  toOptionalIsoTimestamp,
} from '../catalog/catalog-helpers';

const ACCOUNT_GOVERNANCE_LOCK_KEY = 76001;

interface AccountRoleRow {
  userId: string;
  role: AccountRole;
  displayLabel: string | null;
  grantedBy: string | null;
  accountStatus: AccountStatus;
  statusReason: string | null;
  statusChangedBy: string | null;
  statusChangedAt: Date | string | null;
  revision: number;
  updatedAt: Date | string;
}

@Injectable()
export class AccountsGovernanceService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(IncidentAuditService) private readonly audit: IncidentAuditService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  async listAccounts(query: AdminAccountQuery): Promise<{
    accounts: AdminAccountSummary[];
    page: number;
    limit: number;
    total: number;
  }> {
    const [directoryUsers, roleRowsResult] = await Promise.all([
      this.auth.listAuthDirectoryUsers(),
      this.database.runtimeQuery<AccountRoleRow>(
        `SELECT user_id AS "userId",
                role,
                display_label AS "displayLabel",
                granted_by AS "grantedBy",
                account_status AS "accountStatus",
                status_reason AS "statusReason",
                status_changed_by AS "statusChangedBy",
                status_changed_at AS "statusChangedAt",
                revision,
                updated_at AS "updatedAt"
         FROM unimovil.account_roles`,
      ),
    ]);

    const governanceByUser = new Map<string, AccountRoleRow>();
    for (const row of roleRowsResult.rows) {
      governanceByUser.set(row.userId, row);
    }

    const search = query.query?.trim().toLowerCase() ?? '';
    const summaries: AdminAccountSummary[] = [];

    for (const user of directoryUsers) {
      const gov = governanceByUser.get(user.id);
      const role: AccountRole = gov?.role ?? 'user';
      const accountStatus: AccountStatus = gov?.accountStatus ?? 'active';
      const accountHint = formatAccountHint(user.email, user.id);

      if (query.role && role !== query.role) continue;
      if (query.accountStatus && accountStatus !== query.accountStatus) continue;
      if (search) {
        const matchesUserId = user.id.toLowerCase().includes(search);
        const matchesEmail = (user.email ?? '').toLowerCase().includes(search);
        const matchesLabel = (gov?.displayLabel ?? '').toLowerCase().includes(search);
        const matchesHint = accountHint.toLowerCase().includes(search);
        if (!matchesUserId && !matchesEmail && !matchesLabel && !matchesHint) continue;
      }

      summaries.push({
        userId: user.id,
        accountHint,
        displayLabel: gov?.displayLabel ?? null,
        role,
        accountStatus,
        statusReason: gov?.statusReason ?? null,
        grantedBy: gov?.grantedBy ?? null,
        statusChangedBy: gov?.statusChangedBy ?? null,
        statusChangedAt: toOptionalIsoTimestamp(gov?.statusChangedAt ?? null),
        revision: gov ? Number(gov.revision) : 1,
        updatedAt: gov ? toOptionalIsoTimestamp(gov.updatedAt) : null,
      });
    }

    summaries.sort((first, second) => {
      const roleOrder = { admin: 0, manager: 1, user: 2 };
      if (roleOrder[first.role] !== roleOrder[second.role]) {
        return roleOrder[first.role] - roleOrder[second.role];
      }
      return first.accountHint.localeCompare(second.accountHint, 'es');
    });

    const total = summaries.length;
    const offset = (query.page - 1) * query.limit;
    return {
      accounts: summaries.slice(offset, offset + query.limit),
      page: query.page,
      limit: query.limit,
      total,
    };
  }

  async updateAccountRole(
    actor: AuthenticatedUser,
    targetUserId: string,
    input: UpdateAccountRoleInput,
  ): Promise<AdminAccountSummary> {
    const safeUserId = assertUuid(targetUserId, 'cuenta');
    const authUser = await this.auth.getAuthUserById(safeUserId);
    if (!authUser) {
      throw rejectedNotFound(
        'No existe ninguna cuenta registrada con ese identificador.',
      );
    }

    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'update_account_role',
      entityType: 'account',
      entityId: safeUserId,
      operation: async (client) => {
        await client.query('SELECT pg_advisory_xact_lock($1)', [
          ACCOUNT_GOVERNANCE_LOCK_KEY,
        ]);
        const lockedRows = await client.query<AccountRoleRow>(
          `SELECT user_id AS "userId",
                  role,
                  display_label AS "displayLabel",
                  granted_by AS "grantedBy",
                  account_status AS "accountStatus",
                  status_reason AS "statusReason",
                  status_changed_by AS "statusChangedBy",
                  status_changed_at AS "statusChangedAt",
                  revision,
                  updated_at AS "updatedAt"
           FROM unimovil.account_roles
           WHERE user_id = $1 OR (role = 'admin' AND account_status = 'active')
           FOR UPDATE`,
          [safeUserId],
        );

        const current = lockedRows.rows.find((row) => row.userId === safeUserId);
        const currentRole: AccountRole = current?.role ?? 'user';
        const currentStatus: AccountStatus = current?.accountStatus ?? 'active';
        const currentRevision = current ? Number(current.revision) : 1;

        if (currentRevision !== input.expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'La cuenta ha sido modificada por otra sesión. Recarga la lista antes de guardar.',
            ),
            currentRevision,
          );
        }

        const otherActiveAdmins = lockedRows.rows.filter(
          (row) =>
            row.userId !== safeUserId &&
            row.role === 'admin' &&
            row.accountStatus === 'active',
        ).length;

        if (
          currentRole === 'admin' &&
          currentStatus === 'active' &&
          input.role !== 'admin' &&
          otherActiveAdmins === 0
        ) {
          throw new RejectedGovernanceActionError(
            'LAST_ADMIN_PROTECTED',
            new ConflictException(
              'No puedes retirar el rol al último administrador activo. Antes debe existir otro administrador activo.',
            ),
            currentRevision,
          );
        }

        const nextRevision = current ? currentRevision + 1 : 2;
        const nextLabel =
          input.displayLabel !== undefined
            ? input.displayLabel
            : (current?.displayLabel ?? null);

        const saved = await client.query<AccountRoleRow>(
          `INSERT INTO unimovil.account_roles
             (user_id, role, display_label, granted_by, account_status, status_reason,
              status_changed_by, status_changed_at, revision, updated_at)
           VALUES ($1, $2, $3, $4, 'active', NULL, NULL, NULL, $5, now())
           ON CONFLICT (user_id) DO UPDATE SET
             role = EXCLUDED.role,
             display_label = EXCLUDED.display_label,
             granted_by = EXCLUDED.granted_by,
             revision = EXCLUDED.revision,
             updated_at = now()
           RETURNING user_id AS "userId",
                     role,
                     display_label AS "displayLabel",
                     granted_by AS "grantedBy",
                     account_status AS "accountStatus",
                     status_reason AS "statusReason",
                     status_changed_by AS "statusChangedBy",
                     status_changed_at AS "statusChangedAt",
                     revision,
                     updated_at AS "updatedAt"`,
          [safeUserId, input.role, nextLabel, actor.id, nextRevision],
        );

        const row = saved.rows[0]!;
        return {
          result: {
            userId: row.userId,
            accountHint: formatAccountHint(authUser.email, row.userId),
            displayLabel: row.displayLabel,
            role: row.role,
            accountStatus: row.accountStatus,
            statusReason: row.statusReason,
            grantedBy: row.grantedBy,
            statusChangedBy: row.statusChangedBy,
            statusChangedAt: toOptionalIsoTimestamp(row.statusChangedAt),
            revision: Number(row.revision),
            updatedAt: toOptionalIsoTimestamp(row.updatedAt),
          },
          revision: Number(row.revision),
          changes: {
            role: { before: currentRole, after: row.role },
            displayLabelChanged: {
              before:
                current?.displayLabel !== null && current?.displayLabel !== undefined,
              after: input.displayLabel !== undefined,
            },
          },
        };
      },
    });
  }

  async updateAccountStatus(
    actor: AuthenticatedUser,
    targetUserId: string,
    input: UpdateAccountStatusInput,
  ): Promise<AdminAccountSummary> {
    const safeUserId = assertUuid(targetUserId, 'cuenta');
    const authUser = await this.auth.getAuthUserById(safeUserId);
    if (!authUser) {
      throw rejectedNotFound(
        'No existe ninguna cuenta registrada con ese identificador.',
      );
    }

    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'update_account_status',
      entityType: 'account',
      entityId: safeUserId,
      operation: async (client) => {
        await client.query('SELECT pg_advisory_xact_lock($1)', [
          ACCOUNT_GOVERNANCE_LOCK_KEY,
        ]);
        const lockedRows = await client.query<AccountRoleRow>(
          `SELECT user_id AS "userId",
                  role,
                  display_label AS "displayLabel",
                  granted_by AS "grantedBy",
                  account_status AS "accountStatus",
                  status_reason AS "statusReason",
                  status_changed_by AS "statusChangedBy",
                  status_changed_at AS "statusChangedAt",
                  revision,
                  updated_at AS "updatedAt"
           FROM unimovil.account_roles
           WHERE user_id = $1 OR (role = 'admin' AND account_status = 'active')
           FOR UPDATE`,
          [safeUserId],
        );

        const current = lockedRows.rows.find((row) => row.userId === safeUserId);
        const currentRole: AccountRole = current?.role ?? 'user';
        const currentStatus: AccountStatus = current?.accountStatus ?? 'active';
        const currentRevision = current ? Number(current.revision) : 1;

        if (currentRevision !== input.expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'El estado de la cuenta ha cambiado en otra sesión. Recarga antes de guardar.',
            ),
            currentRevision,
          );
        }

        const otherActiveAdmins = lockedRows.rows.filter(
          (row) =>
            row.userId !== safeUserId &&
            row.role === 'admin' &&
            row.accountStatus === 'active',
        ).length;

        if (
          currentRole === 'admin' &&
          currentStatus === 'active' &&
          input.accountStatus !== 'active' &&
          otherActiveAdmins === 0
        ) {
          throw new RejectedGovernanceActionError(
            'LAST_ADMIN_PROTECTED',
            new ConflictException(
              'No puedes bloquear ni desactivar al último administrador activo. Antes debe existir otro administrador activo.',
            ),
            currentRevision,
          );
        }

        const nextRevision = current ? currentRevision + 1 : 2;
        const storedReason = input.reason.trim();

        const saved = await client.query<AccountRoleRow>(
          `INSERT INTO unimovil.account_roles
             (user_id, role, display_label, granted_by, account_status, status_reason,
              status_changed_by, status_changed_at, revision, updated_at)
           VALUES ($1, $2, NULL, NULL, $3, $4, $5, now(), $6, now())
           ON CONFLICT (user_id) DO UPDATE SET
             account_status = EXCLUDED.account_status,
             status_reason = EXCLUDED.status_reason,
             status_changed_by = EXCLUDED.status_changed_by,
             status_changed_at = now(),
             revision = EXCLUDED.revision,
             updated_at = now()
           RETURNING user_id AS "userId",
                     role,
                     display_label AS "displayLabel",
                     granted_by AS "grantedBy",
                     account_status AS "accountStatus",
                     status_reason AS "statusReason",
                     status_changed_by AS "statusChangedBy",
                     status_changed_at AS "statusChangedAt",
                     revision,
                     updated_at AS "updatedAt"`,
          [
            safeUserId,
            currentRole,
            input.accountStatus,
            storedReason,
            actor.id,
            nextRevision,
          ],
        );

        const row = saved.rows[0]!;
        return {
          result: {
            userId: row.userId,
            accountHint: formatAccountHint(authUser.email, row.userId),
            displayLabel: row.displayLabel,
            role: row.role,
            accountStatus: row.accountStatus,
            statusReason: row.statusReason,
            grantedBy: row.grantedBy,
            statusChangedBy: row.statusChangedBy,
            statusChangedAt: toOptionalIsoTimestamp(row.statusChangedAt),
            revision: Number(row.revision),
            updatedAt: toOptionalIsoTimestamp(row.updatedAt),
          },
          revision: Number(row.revision),
          changes: {
            accountStatus: { before: currentStatus, after: row.accountStatus },
            role: { before: currentRole, after: row.role },
          },
        };
      },
    });
  }
}
