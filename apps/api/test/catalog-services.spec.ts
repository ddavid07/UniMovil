import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { AuthService, AuthenticatedUser } from '../src/auth/auth.service';
import type { DatabaseService } from '../src/database/database.service';
import type { IncidentAuditService } from '../src/incidents/incident-audit.service';
import { AccountsGovernanceService } from '../src/accounts/accounts-governance.service';
import { CatalogAccessibilityService } from '../src/catalog/catalog-accessibility.service';
import { CatalogCategoriesService } from '../src/catalog/catalog-categories.service';
import { CatalogDataHealthService } from '../src/catalog/catalog-data-health.service';
import { CatalogPlacesService } from '../src/catalog/catalog-places.service';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const MANAGER_ID = '22222222-2222-4222-8222-222222222222';
const CATEGORY_ID = '33333333-3333-4333-8333-333333333333';
const PLACE_ID = '44444444-4444-4444-8444-444444444444';
const ACCESSIBILITY_ID = '55555555-5555-4555-8555-555555555555';

const MANAGER: AuthenticatedUser = {
  id: MANAGER_ID,
  email: null,
  source: 'cookie',
  role: 'manager',
  accountStatus: 'active',
};

const ADMIN: AuthenticatedUser = {
  id: ADMIN_ID,
  email: null,
  source: 'cookie',
  role: 'admin',
  accountStatus: 'active',
};

function makeMocks(handlers: {
  runtimeQuery?: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
  txQuery?: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
}) {
  const auditSuccess: Array<Record<string, unknown>> = [];
  const auditRejected: Array<Record<string, unknown>> = [];

  const database = {
    runtimeQuery: async (sql: string, params?: unknown[]) =>
      handlers.runtimeQuery ? handlers.runtimeQuery(sql, params) : { rows: [] },
    withServerTransaction: async (
      callback: (client: {
        query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
      }) => Promise<unknown>,
    ) =>
      callback({
        query: async (sql: string, params?: unknown[]) =>
          handlers.txQuery ? handlers.txQuery(sql, params) : { rows: [] },
      }),
  } as unknown as DatabaseService;

  const audit = {
    recordEvent: async (entry: Record<string, unknown>) => {
      auditSuccess.push(entry);
    },
    recordRejectedAttempt: async (entry: Record<string, unknown>) => {
      auditRejected.push(entry);
    },
  } as unknown as IncidentAuditService;

  return { database, audit, auditSuccess, auditRejected };
}

describe('Sprint 10 governance & catalog services', () => {
  it('rejects duplicate normalized category names and protects in-use categories on deactivation (HU-071)', async () => {
    const duplicateMocks = makeMocks({
      txQuery: async (sql) => {
        if (
          sql.includes('FROM unimovil.catalog_categories') &&
          sql.includes('LIMIT 1')
        ) {
          return { rows: [{ id: CATEGORY_ID, code: 'service', name: 'Servicios' }] };
        }
        return { rows: [] };
      },
    });
    const categoriesService = new CatalogCategoriesService(
      duplicateMocks.database,
      duplicateMocks.audit,
    );

    await assert.rejects(
      categoriesService.createCategory(MANAGER, {
        code: 'servicios_dup',
        name: '  servicios ',
        iconText: 'S',
        displayOrder: 50,
      }),
      ConflictException,
    );
    assert.equal(
      duplicateMocks.auditRejected[0]?.reasonCode,
      'DUPLICATE_CATEGORY_NAME',
    );

    const inUseMocks = makeMocks({
      txQuery: async (sql) => {
        if (sql.includes('FOR UPDATE')) {
          return { rows: [{ id: CATEGORY_ID, status: 'published', revision: 2 }] };
        }
        if (sql.includes('FROM unimovil.catalog_places')) {
          return { rows: [{ total: 3 }] };
        }
        return { rows: [] };
      },
    });
    const inUseService = new CatalogCategoriesService(
      inUseMocks.database,
      inUseMocks.audit,
    );

    await assert.rejects(
      inUseService.deactivateCategory(MANAGER, CATEGORY_ID, 2, 'Categoría retirada.'),
      ConflictException,
    );
    assert.equal(inUseMocks.auditRejected[0]?.reasonCode, 'CATEGORY_IN_USE');
  });

  it('prevents publishing a place while its category is still draft and rejects future checkedAt (HU-070)', async () => {
    const mocks = makeMocks({
      txQuery: async (sql) => {
        if (sql.includes('FOR UPDATE OF p')) {
          return {
            rows: [
              { id: PLACE_ID, status: 'draft', categoryStatus: 'draft', revision: 1 },
            ],
          };
        }
        return { rows: [] };
      },
    });
    const places = new CatalogPlacesService(mocks.database, mocks.audit);

    await assert.rejects(
      places.createPlace(MANAGER, {
        categoryId: CATEGORY_ID,
        name: 'Aulario Norte',
        aliases: [],
        coordinates: { latitude: 40.4486, longitude: -3.7262 },
        sourceName: 'Revisión UniMovil',
        checkedAt: '2099-01-01T00:00:00.000Z',
      }),
      BadRequestException,
    );

    await assert.rejects(places.publishPlace(MANAGER, PLACE_ID, 1), ConflictException);
    assert.equal(mocks.auditRejected[0]?.reasonCode, 'CATEGORY_INACTIVE');
  });

  it('blocks promoting/updating accessibility to confirmed with OSM source or missing evidence (HU-073)', async () => {
    const mocks = makeMocks({
      txQuery: async (sql) => {
        if (sql.includes('FOR UPDATE')) {
          return {
            rows: [
              {
                id: ACCESSIBILITY_ID,
                placeId: PLACE_ID,
                resourceType: 'ramp',
                title: 'Rampa sur',
                affectedScope: 'Acceso sur',
                operationalNote: null,
                latitude: 40.4486,
                longitude: -3.7262,
                certaintyStatus: 'unknown',
                sourceName: 'OpenStreetMap',
                sourceKind: 'community_osm',
                evidenceReference: null,
                sourceReference: null,
                sourceLicense: 'ODbL-1.0',
                checkedAt: '2026-11-28T10:00:00.000Z',
                sourceExpiresAt: null,
                restrictionSummary: null,
                restrictionStartsAt: null,
                restrictionExpiresAt: null,
                syncErrorMessage: null,
                lastSyncErrorAt: null,
                status: 'draft',
                revision: 1,
              },
            ],
          };
        }
        return { rows: [] };
      },
    });
    const accessibility = new CatalogAccessibilityService(mocks.database, mocks.audit);

    await assert.rejects(
      accessibility.updateAccessibilityResource(MANAGER, ACCESSIBILITY_ID, {
        expectedRevision: 1,
        certaintyStatus: 'confirmed',
        evidenceReference: 'osm-node-123',
      }),
      BadRequestException,
    );
    assert.equal(mocks.auditRejected[0]?.reasonCode, 'OSM_INSUFFICIENT_FOR_CONFIRMED');
  });

  it('computes dataset and record health metrics including overdue accessibility fallback (HU-075)', async () => {
    const mocks = makeMocks({
      runtimeQuery: async (sql) => {
        if (sql.includes('FROM unimovil.catalog_data_sources')) {
          return {
            rows: [
              {
                datasetKey: 'catalog_accessibility',
                displayName: 'Recursos de accesibilidad',
                domain: 'accessibility',
                sourceName: 'Revisión UniMovil',
                acquisitionMethod: 'manual_editorial',
                license: 'Revisión interna UniMovil',
                validityDays: 90,
                lastUpdatedAt: '2026-08-01T00:00:00.000Z',
                lastCheckedAt: '2026-08-01T00:00:00.000Z',
                syncStatus: 'error',
                lastErrorSummary: 'Fallo controlado en verificación de lote.',
                lastErrorAt: '2026-11-29T10:00:00.000Z',
                revision: 2,
              },
            ],
          };
        }
        if (sql.includes('"overdueCount"')) {
          return {
            rows: [
              {
                domain: 'accessibility',
                totalCount: 1,
                publishedCount: 1,
                overdueCount: 1,
                errorCount: 1,
              },
            ],
          };
        }
        if (sql.includes('SELECT count(*)::integer AS total')) {
          return { rows: [{ total: 1 }] };
        }
        return {
          rows: [
            {
              domain: 'accessibility',
              recordId: ACCESSIBILITY_ID,
              publicId: 'acc-1',
              title: 'Ascensor A',
              status: 'published',
              sourceName: 'Revisión UniMovil',
              acquisitionMethod: 'internal_review',
              updatedAt: '2026-11-01T00:00:00.000Z',
              checkedAt: '2026-01-01T00:00:00.000Z',
              sourceExpiresAt: null,
              certaintyStatus: 'confirmed',
              restrictionExpiresAt: null,
              syncErrorMessage: 'Pendiente de revisión en campo',
              lastSyncErrorAt: '2026-11-29T00:00:00.000Z',
            },
          ],
        };
      },
    });
    const health = new CatalogDataHealthService(mocks.database, mocks.audit);
    const result = await health.getDataHealth({ page: 1, limit: 25 });

    assert.equal(result.datasets[0]?.isOverdue, true);
    assert.equal(result.datasets[0]?.overdueCount, 1);
    assert.equal(result.records[0]?.isOverdue, true);
    assert.equal(result.records[0]?.effectiveCertaintyStatus, 'unknown');
    assert.equal(result.records[0]?.healthState, 'error');
  });

  it('atomically blocks demoting or blocking the last active admin and records role/status audits (HU-076)', async () => {
    const auth = {
      listAuthDirectoryUsers: async () => [
        { id: ADMIN_ID, email: 'admin@ucm.example' },
        { id: MANAGER_ID, email: 'gestor@ucm.example' },
      ],
      getAuthUserById: async (userId: string) =>
        userId === ADMIN_ID
          ? { id: ADMIN_ID, email: 'admin@ucm.example' }
          : { id: MANAGER_ID, email: 'gestor@ucm.example' },
    } as unknown as AuthService;

    const singleAdminMocks = makeMocks({
      txQuery: async (sql) => {
        if (sql.includes('FROM unimovil.account_roles') && sql.includes('FOR UPDATE')) {
          return {
            rows: [
              {
                userId: ADMIN_ID,
                role: 'admin',
                displayLabel: 'Admin principal',
                grantedBy: null,
                accountStatus: 'active',
                statusReason: null,
                statusChangedBy: null,
                statusChangedAt: null,
                revision: 1,
                updatedAt: '2026-11-30T10:00:00.000Z',
              },
            ],
          };
        }
        return { rows: [] };
      },
    });

    const accounts = new AccountsGovernanceService(
      singleAdminMocks.database,
      singleAdminMocks.audit,
      auth,
    );

    await assert.rejects(
      accounts.updateAccountRole(ADMIN, ADMIN_ID, {
        expectedRevision: 1,
        role: 'manager',
      }),
      ConflictException,
    );
    assert.equal(singleAdminMocks.auditRejected[0]?.reasonCode, 'LAST_ADMIN_PROTECTED');

    await assert.rejects(
      accounts.updateAccountStatus(ADMIN, ADMIN_ID, {
        expectedRevision: 1,
        accountStatus: 'blocked',
        reason: 'Intento sobre el último administrador',
      }),
      ConflictException,
    );
    assert.equal(singleAdminMocks.auditRejected[1]?.reasonCode, 'LAST_ADMIN_PROTECTED');

    const twoAdminMocks = makeMocks({
      txQuery: async (sql) => {
        if (sql.includes('FROM unimovil.account_roles') && sql.includes('FOR UPDATE')) {
          return {
            rows: [
              {
                userId: ADMIN_ID,
                role: 'admin',
                displayLabel: 'Admin 1',
                grantedBy: null,
                accountStatus: 'active',
                statusReason: null,
                statusChangedBy: null,
                statusChangedAt: null,
                revision: 1,
                updatedAt: '2026-11-30T10:00:00.000Z',
              },
              {
                userId: MANAGER_ID,
                role: 'admin',
                displayLabel: 'Admin 2',
                grantedBy: ADMIN_ID,
                accountStatus: 'active',
                statusReason: null,
                statusChangedBy: null,
                statusChangedAt: null,
                revision: 1,
                updatedAt: '2026-11-30T10:00:00.000Z',
              },
            ],
          };
        }
        if (sql.includes('INSERT INTO unimovil.account_roles')) {
          return {
            rows: [
              {
                userId: MANAGER_ID,
                role: 'admin',
                displayLabel: 'Admin 2',
                grantedBy: ADMIN_ID,
                accountStatus: 'blocked',
                statusReason: 'Fin de turno temporal',
                statusChangedBy: ADMIN_ID,
                statusChangedAt: '2026-11-30T11:00:00.000Z',
                revision: 2,
                updatedAt: '2026-11-30T11:00:00.000Z',
              },
            ],
          };
        }
        return { rows: [] };
      },
    });
    const twoAdminService = new AccountsGovernanceService(
      twoAdminMocks.database,
      twoAdminMocks.audit,
      auth,
    );

    const updated = await twoAdminService.updateAccountStatus(ADMIN, MANAGER_ID, {
      expectedRevision: 1,
      accountStatus: 'blocked',
      reason: 'Fin de turno temporal',
    });
    assert.equal(updated.accountStatus, 'blocked');
    assert.equal(twoAdminMocks.auditSuccess[0]?.action, 'update_account_status');
  });
});
