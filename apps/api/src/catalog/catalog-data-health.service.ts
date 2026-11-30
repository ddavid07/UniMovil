import { ConflictException, Inject, Injectable } from '@nestjs/common';
import {
  ACCESSIBILITY_MAX_REVIEW_AGE_DAYS,
  computeReviewHealth,
  PLACE_MAX_REVIEW_AGE_DAYS,
  type AccessibilityCertaintyStatus,
  type AdminDataHealthQuery,
  type AdminDataHealthRecord,
  type AdminDataSourceSummary,
  type CatalogWorkflowStatus,
  type DataHealthDomain,
  type DataSourceSyncStatus,
  type UpdateDataSourceStatusInput,
} from '@unimovil/contracts';
import type { AuthenticatedUser } from '../auth/auth.service';
import { DatabaseService } from '../database/database.service';
import { IncidentAuditService } from '../incidents/incident-audit.service';
import {
  rejectedNotFound,
  RejectedGovernanceActionError,
  runAuditedMutation,
  toIsoTimestamp,
  toOptionalIsoTimestamp,
} from './catalog-helpers';

interface DataSourceRow {
  datasetKey: string;
  displayName: string;
  domain: DataHealthDomain;
  sourceName: string;
  acquisitionMethod: string;
  license: string | null;
  validityDays: number | null;
  lastUpdatedAt: Date | string;
  lastCheckedAt: Date | string | null;
  syncStatus: DataSourceSyncStatus;
  lastErrorSummary: string | null;
  lastErrorAt: Date | string | null;
  revision: number;
}

interface UnifiedHealthRow {
  domain: DataHealthDomain;
  recordId: string;
  publicId: string;
  title: string;
  status: CatalogWorkflowStatus;
  sourceName: string;
  acquisitionMethod: string;
  updatedAt: Date | string;
  checkedAt: Date | string;
  sourceExpiresAt: Date | string | null;
  certaintyStatus: AccessibilityCertaintyStatus | null;
  restrictionExpiresAt: Date | string | null;
  syncErrorMessage: string | null;
  lastSyncErrorAt: Date | string | null;
}

interface DomainStatsRow {
  domain: DataHealthDomain;
  totalCount: number;
  publishedCount: number;
  overdueCount: number;
  errorCount: number;
}

@Injectable()
export class CatalogDataHealthService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(IncidentAuditService) private readonly audit: IncidentAuditService,
  ) {}

  async getDataHealth(query: AdminDataHealthQuery): Promise<{
    datasets: AdminDataSourceSummary[];
    records: AdminDataHealthRecord[];
    page: number;
    limit: number;
    total: number;
  }> {
    const [sourcesResult, statsResult] = await Promise.all([
      this.database.runtimeQuery<DataSourceRow>(
        `SELECT dataset_key AS "datasetKey",
                display_name AS "displayName",
                domain,
                source_name AS "sourceName",
                acquisition_method AS "acquisitionMethod",
                license,
                validity_days AS "validityDays",
                last_updated_at AS "lastUpdatedAt",
                last_checked_at AS "lastCheckedAt",
                sync_status AS "syncStatus",
                last_error_summary AS "lastErrorSummary",
                last_error_at AS "lastErrorAt",
                revision
         FROM unimovil.catalog_data_sources
         ORDER BY dataset_key ASC`,
      ),
      this.database.runtimeQuery<DomainStatsRow>(
        `SELECT 'places'::text AS domain,
                count(*)::integer AS "totalCount",
                count(*) FILTER (WHERE status = 'published')::integer AS "publishedCount",
                count(*) FILTER (
                  WHERE status <> 'deactivated'
                    AND now() >= LEAST(checked_at + interval '365 days', COALESCE(source_expires_at, 'infinity'::timestamptz))
                )::integer AS "overdueCount",
                count(*) FILTER (WHERE sync_error_message IS NOT NULL)::integer AS "errorCount"
         FROM unimovil.catalog_places
         UNION ALL
         SELECT 'accessibility'::text AS domain,
                count(*)::integer AS "totalCount",
                count(*) FILTER (WHERE status = 'published')::integer AS "publishedCount",
                count(*) FILTER (
                  WHERE status <> 'deactivated'
                    AND now() >= LEAST(
                      checked_at + interval '90 days',
                      COALESCE(source_expires_at, 'infinity'::timestamptz),
                      CASE WHEN certainty_status = 'affected'
                        THEN COALESCE(restriction_expires_at, 'infinity'::timestamptz)
                        ELSE 'infinity'::timestamptz
                      END
                    )
                )::integer AS "overdueCount",
                count(*) FILTER (WHERE sync_error_message IS NOT NULL)::integer AS "errorCount"
         FROM unimovil.accessibility_resources
         UNION ALL
         SELECT 'categories'::text AS domain,
                count(*)::integer AS "totalCount",
                count(*) FILTER (WHERE status = 'published')::integer AS "publishedCount",
                0::integer AS "overdueCount",
                0::integer AS "errorCount"
         FROM unimovil.catalog_categories`,
      ),
    ]);

    const statsByDomain = new Map<DataHealthDomain, DomainStatsRow>();
    for (const row of statsResult.rows) {
      statsByDomain.set(row.domain, row);
    }

    const datasets: AdminDataSourceSummary[] = sourcesResult.rows.map((row) => {
      const stats = statsByDomain.get(row.domain);
      const lastCheckedAt = toOptionalIsoTimestamp(row.lastCheckedAt);
      const defaultValidity =
        row.domain === 'places'
          ? PLACE_MAX_REVIEW_AGE_DAYS
          : row.domain === 'accessibility'
            ? ACCESSIBILITY_MAX_REVIEW_AGE_DAYS
            : null;
      const validityDays =
        row.validityDays === null ? defaultValidity : Number(row.validityDays);
      const nextReviewAt =
        lastCheckedAt && validityDays !== null
          ? new Date(
              Date.parse(lastCheckedAt) + validityDays * 86_400_000,
            ).toISOString()
          : null;
      const isOverdue =
        nextReviewAt !== null ? Date.now() >= Date.parse(nextReviewAt) : false;

      return {
        datasetKey: row.datasetKey,
        displayName: row.displayName,
        domain: row.domain,
        sourceName: row.sourceName,
        acquisitionMethod: row.acquisitionMethod,
        license: row.license,
        validityDays,
        lastUpdatedAt: toIsoTimestamp(row.lastUpdatedAt),
        lastCheckedAt,
        nextReviewAt,
        isOverdue,
        syncStatus: row.syncStatus,
        lastErrorSummary: row.lastErrorSummary,
        lastErrorAt: toOptionalIsoTimestamp(row.lastErrorAt),
        totalCount: Number(stats?.totalCount ?? 0),
        publishedCount: Number(stats?.publishedCount ?? 0),
        overdueCount: Number(stats?.overdueCount ?? 0),
        errorCount: Number(stats?.errorCount ?? 0),
        revision: Number(row.revision),
      };
    });

    const conditions: string[] = [];
    const values: unknown[] = [];

    if (query.domain) {
      values.push(query.domain);
      conditions.push(`domain = $${values.length}`);
    }
    if (query.overdueOnly === 'true') {
      conditions.push(`is_overdue = true`);
    } else if (query.overdueOnly === 'false') {
      conditions.push(`is_overdue = false`);
    }
    if (query.certaintyStatus) {
      values.push(query.certaintyStatus);
      conditions.push(`certainty_status = $${values.length}`);
    }
    if (query.hasError === 'true') {
      conditions.push(`sync_error_message IS NOT NULL`);
    } else if (query.hasError === 'false') {
      conditions.push(`sync_error_message IS NULL`);
    }
    if (query.search) {
      values.push(`%${query.search}%`);
      conditions.push(
        `(title ILIKE $${values.length} OR public_id ILIKE $${values.length} OR source_name ILIKE $${values.length})`,
      );
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (query.page - 1) * query.limit;

    const unifiedCte = `
      WITH unified AS (
        SELECT 'places'::text AS domain,
               p.id::text AS record_id,
               p.public_id,
               p.name AS title,
               p.status,
               p.source_name,
               CASE WHEN lower(p.source_name) LIKE '%openstreetmap%' THEN 'openstreetmap_odbl' ELSE 'manual_editorial' END AS acquisition_method,
               p.updated_at,
               p.checked_at,
               p.source_expires_at,
               NULL::text AS certainty_status,
               NULL::timestamptz AS restriction_expires_at,
               p.sync_error_message,
               p.last_sync_error_at,
               (p.status <> 'deactivated' AND now() >= LEAST(p.checked_at + interval '365 days', COALESCE(p.source_expires_at, 'infinity'::timestamptz))) AS is_overdue
        FROM unimovil.catalog_places p
        UNION ALL
        SELECT 'accessibility'::text AS domain,
               a.id::text AS record_id,
               a.public_id,
               a.title,
               a.status,
               a.source_name,
               a.source_kind AS acquisition_method,
               a.updated_at,
               a.checked_at,
               a.source_expires_at,
               a.certainty_status,
               a.restriction_expires_at,
               a.sync_error_message,
               a.last_sync_error_at,
               (
                 a.status <> 'deactivated' AND now() >= LEAST(
                   a.checked_at + interval '90 days',
                   COALESCE(a.source_expires_at, 'infinity'::timestamptz),
                   CASE WHEN a.certainty_status = 'affected'
                     THEN COALESCE(a.restriction_expires_at, 'infinity'::timestamptz)
                     ELSE 'infinity'::timestamptz
                   END
                 )
               ) AS is_overdue
        FROM unimovil.accessibility_resources a
        UNION ALL
        SELECT 'categories'::text AS domain,
               c.id::text AS record_id,
               c.code AS public_id,
               c.name AS title,
               c.status,
               'Revisión editorial UniMovil'::text AS source_name,
               'manual_editorial'::text AS acquisition_method,
               c.updated_at,
               COALESCE(c.reviewed_at, c.updated_at) AS checked_at,
               NULL::timestamptz AS source_expires_at,
               NULL::text AS certainty_status,
               NULL::timestamptz AS restriction_expires_at,
               NULL::text AS sync_error_message,
               NULL::timestamptz AS last_sync_error_at,
               false AS is_overdue
        FROM unimovil.catalog_categories c
      )`;

    const countResult = await this.database.runtimeQuery<{ total: number }>(
      `${unifiedCte}
       SELECT count(*)::integer AS total
       FROM unified
       ${whereClause}`,
      values,
    );

    const rowsResult = await this.database.runtimeQuery<UnifiedHealthRow>(
      `${unifiedCte}
       SELECT domain,
              record_id AS "recordId",
              public_id AS "publicId",
              title,
              status,
              source_name AS "sourceName",
              acquisition_method AS "acquisitionMethod",
              updated_at AS "updatedAt",
              checked_at AS "checkedAt",
              source_expires_at AS "sourceExpiresAt",
              certainty_status AS "certaintyStatus",
              restriction_expires_at AS "restrictionExpiresAt",
              sync_error_message AS "syncErrorMessage",
              last_sync_error_at AS "lastSyncErrorAt"
       FROM unified
       ${whereClause}
       ORDER BY (sync_error_message IS NOT NULL) DESC, is_overdue DESC, updated_at DESC
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.limit, offset],
    );

    const records: AdminDataHealthRecord[] = rowsResult.rows.map((row) => {
      const kind =
        row.domain === 'places'
          ? 'place'
          : row.domain === 'accessibility'
            ? 'accessibility'
            : 'category';
      const checkedAt = toIsoTimestamp(row.checkedAt);
      const health = computeReviewHealth({
        kind,
        checkedAt,
        sourceExpiresAt: toOptionalIsoTimestamp(row.sourceExpiresAt),
        certaintyStatus: row.certaintyStatus ?? undefined,
        restrictionExpiresAt: toOptionalIsoTimestamp(row.restrictionExpiresAt),
        syncErrorMessage: row.syncErrorMessage,
      });

      return {
        domain: row.domain,
        recordId: row.recordId,
        publicId: row.publicId,
        title: row.title,
        status: row.status,
        sourceName: row.sourceName,
        acquisitionMethod: row.acquisitionMethod,
        updatedAt: toIsoTimestamp(row.updatedAt),
        checkedAt,
        reviewDueAt: health.reviewDueAt,
        isOverdue: row.status === 'deactivated' ? false : health.isOverdue,
        certaintyStatus: row.certaintyStatus,
        effectiveCertaintyStatus: health.effectiveCertaintyStatus ?? null,
        syncErrorMessage: row.syncErrorMessage,
        lastSyncErrorAt: toOptionalIsoTimestamp(row.lastSyncErrorAt),
        healthState: row.status === 'deactivated' ? 'current' : health.healthState,
      };
    });

    return {
      datasets,
      records,
      page: query.page,
      limit: query.limit,
      total: countResult.rows[0]?.total ?? 0,
    };
  }

  async updateDataSourceHealth(
    actor: AuthenticatedUser,
    datasetKey: string,
    input: UpdateDataSourceStatusInput,
  ): Promise<AdminDataSourceSummary> {
    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'update_data_source_health',
      entityType: 'data_source',
      entityId: datasetKey,
      operation: async (client) => {
        const lock = await client.query<DataSourceRow>(
          `SELECT dataset_key AS "datasetKey",
                  display_name AS "displayName",
                  domain,
                  source_name AS "sourceName",
                  acquisition_method AS "acquisitionMethod",
                  license,
                  validity_days AS "validityDays",
                  last_updated_at AS "lastUpdatedAt",
                  last_checked_at AS "lastCheckedAt",
                  sync_status AS "syncStatus",
                  last_error_summary AS "lastErrorSummary",
                  last_error_at AS "lastErrorAt",
                  revision
           FROM unimovil.catalog_data_sources
           WHERE dataset_key = $1
           FOR UPDATE`,
          [datasetKey],
        );
        const current = lock.rows[0];
        if (!current) {
          throw rejectedNotFound('No se ha encontrado el conjunto de datos indicado.');
        }
        if (current.revision !== input.expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'El estado de este conjunto ha cambiado en otra sesión. Recarga antes de guardar.',
            ),
            current.revision,
          );
        }

        const nextRevision = current.revision + 1;
        const nextCheckedAt =
          input.lastCheckedAt ?? toOptionalIsoTimestamp(current.lastCheckedAt);
        const nextErrorSummary =
          input.lastErrorSummary !== undefined
            ? input.lastErrorSummary
            : input.syncStatus === 'ok'
              ? null
              : current.lastErrorSummary;

        await client.query(
          `UPDATE unimovil.catalog_data_sources
           SET sync_status = $2,
               last_checked_at = $3::timestamptz,
               last_error_summary = $4,
               last_error_at = CASE WHEN $2 = 'error' THEN now() ELSE NULL END,
               revision = $5,
               updated_by = $6,
               updated_at = now()
           WHERE dataset_key = $1`,
          [
            datasetKey,
            input.syncStatus,
            nextCheckedAt,
            nextErrorSummary,
            nextRevision,
            actor.id,
          ],
        );

        const refreshed = await this.getDataHealth({ page: 1, limit: 1 });
        const summary = refreshed.datasets.find((d) => d.datasetKey === datasetKey);
        if (!summary) {
          throw rejectedNotFound('No se ha encontrado el conjunto actualizado.');
        }

        return {
          result: summary,
          revision: nextRevision,
          changes: {
            syncStatus: { before: current.syncStatus, after: input.syncStatus },
            lastCheckedAt: {
              before: toOptionalIsoTimestamp(current.lastCheckedAt),
              after: nextCheckedAt,
            },
            hasSyncError: {
              before: Boolean(current.lastErrorSummary),
              after: Boolean(nextErrorSummary),
            },
          },
        };
      },
    });
  }
}
