import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import {
  normalizeCategoryNameKey,
  type AdminCatalogCategory,
  type AdminCategoryQuery,
  type CatalogCategorySnapshot,
  type CatalogIconKey,
  type CatalogWorkflowStatus,
  type CreateCatalogCategoryInput,
  type PublicCatalogCategory,
  type UpdateCatalogCategoryInput,
} from '@unimovil/contracts';
import type { AuthenticatedUser } from '../auth/auth.service';
import { DatabaseService } from '../database/database.service';
import { IncidentAuditService } from '../incidents/incident-audit.service';
import {
  assertUuid,
  rejectedNotFound,
  RejectedGovernanceActionError,
  runAuditedMutation,
  toIsoTimestamp,
  toOptionalIsoTimestamp,
} from './catalog-helpers';

interface AdminCategoryRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  iconKey: CatalogIconKey | null;
  iconText: string;
  displayOrder: number;
  status: CatalogWorkflowStatus;
  hasPendingChanges: boolean;
  publishedSnapshot: CatalogCategorySnapshot | null;
  reviewedBy: string | null;
  reviewedAt: Date | string | null;
  publishedBy: string | null;
  publishedAt: Date | string | null;
  deactivatedBy: string | null;
  deactivatedAt: Date | string | null;
  deactivationReason: string | null;
  activePlaceCount: number;
  revision: number;
  publishedRevision: number | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

const ADMIN_CATEGORY_SELECT = `
  SELECT c.id,
         c.code,
         c.name,
         c.description,
         c.icon_key AS "iconKey",
         c.icon_text AS "iconText",
         c.display_order AS "displayOrder",
         c.status,
         c.has_pending_changes AS "hasPendingChanges",
         c.published_snapshot AS "publishedSnapshot",
         c.reviewed_by AS "reviewedBy",
         c.reviewed_at AS "reviewedAt",
         c.published_by AS "publishedBy",
         c.published_at AS "publishedAt",
         c.deactivated_by AS "deactivatedBy",
         c.deactivated_at AS "deactivatedAt",
         c.deactivation_reason AS "deactivationReason",
         (
           SELECT count(*)::integer
           FROM unimovil.catalog_places p
           WHERE p.status <> 'deactivated'
             AND (p.category_id = c.id OR p.published_snapshot->>'categoryId' = c.id::text)
         ) AS "activePlaceCount",
         c.revision,
         c.published_revision AS "publishedRevision",
         c.created_at AS "createdAt",
         c.updated_at AS "updatedAt"
  FROM unimovil.catalog_categories c`;

@Injectable()
export class CatalogCategoriesService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(IncidentAuditService) private readonly audit: IncidentAuditService,
  ) {}

  async listPublicCategories(): Promise<{ items: PublicCatalogCategory[] }> {
    const result = await this.database.runtimeQuery<{
      code: string;
      name: string;
      description: string | null;
      iconKey: CatalogIconKey | null;
      iconText: string;
      displayOrder: number;
      updatedAt: Date | string;
    }>(
      `SELECT code,
              name,
              description,
              icon_key AS "iconKey",
              icon_text AS "iconText",
              display_order AS "displayOrder",
              updated_at AS "updatedAt"
       FROM unimovil.public_catalog_categories
       ORDER BY display_order ASC, lower(name) ASC`,
    );

    return {
      items: result.rows.map((row) => ({
        code: row.code,
        name: row.name,
        description: row.description,
        iconKey: row.iconKey,
        iconText: row.iconText,
        displayOrder: Number(row.displayOrder),
        updatedAt: toIsoTimestamp(row.updatedAt),
      })),
    };
  }

  async listAdminCategories(query: AdminCategoryQuery): Promise<{
    categories: AdminCatalogCategory[];
    page: number;
    limit: number;
    total: number;
  }> {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (query.status) {
      values.push(query.status);
      conditions.push(`c.status = $${values.length}`);
    }
    if (query.search) {
      values.push(`%${query.search}%`);
      conditions.push(
        `(c.name ILIKE $${values.length} OR c.code ILIKE $${values.length})`,
      );
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (query.page - 1) * query.limit;

    const countResult = await this.database.runtimeQuery<{ total: number }>(
      `SELECT count(*)::integer AS total
       FROM unimovil.catalog_categories c
       ${whereClause}`,
      values,
    );

    const rowsResult = await this.database.runtimeQuery<AdminCategoryRow>(
      `${ADMIN_CATEGORY_SELECT}
       ${whereClause}
       ORDER BY c.display_order ASC, lower(c.name) ASC
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.limit, offset],
    );

    return {
      categories: rowsResult.rows.map((row) => this.mapAdminRow(row)),
      page: query.page,
      limit: query.limit,
      total: countResult.rows[0]?.total ?? 0,
    };
  }

  async createCategory(
    actor: AuthenticatedUser,
    input: CreateCatalogCategoryInput,
  ): Promise<AdminCatalogCategory> {
    const normalizedNameKey = normalizeCategoryNameKey(input.name);
    if (!normalizedNameKey) {
      throw new BadRequestException('El nombre de la categoría es obligatorio.');
    }

    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'create_category',
      entityType: 'catalog_category',
      entityId: input.code,
      operation: async (client) => {
        const duplicate = await client.query<{
          id: string;
          code: string;
          name: string;
        }>(
          `SELECT id, code, name
           FROM unimovil.catalog_categories
           WHERE status <> 'deactivated'
             AND (code = $1 OR lower(btrim(regexp_replace(name, '\\s+', ' ', 'g'))) = $2)
           LIMIT 1`,
          [input.code, normalizedNameKey],
        );
        if (duplicate.rows.length > 0) {
          throw new RejectedGovernanceActionError(
            'DUPLICATE_CATEGORY_NAME',
            new ConflictException(
              'Ya existe una categoría activa o en borrador con ese nombre o código.',
            ),
          );
        }

        const inserted = await client.query<{ id: string }>(
          `INSERT INTO unimovil.catalog_categories
             (code, name, description, icon_key, icon_text, display_order,
              status, has_pending_changes, reviewed_by, reviewed_at, revision)
           VALUES ($1, $2, $3, $4, $5, $6, 'draft', true, $7, now(), 1)
           RETURNING id`,
          [
            input.code,
            input.name.trim(),
            input.description ?? null,
            input.iconKey ?? null,
            input.iconText.trim(),
            input.displayOrder,
            actor.id,
          ],
        );
        const categoryId = inserted.rows[0]?.id;
        if (!categoryId) {
          throw new ConflictException('No se pudo crear la categoría.');
        }

        const detail = await this.loadAdminCategoryById(categoryId, client);
        return {
          result: detail,
          entityId: categoryId,
          revision: detail.revision,
          changes: {
            code: { before: null, after: detail.code },
            name: { before: null, after: detail.name },
            displayOrder: { before: null, after: detail.displayOrder },
            status: { before: null, after: detail.status },
          },
        };
      },
    });
  }

  async updateCategory(
    actor: AuthenticatedUser,
    categoryId: string,
    input: UpdateCatalogCategoryInput,
  ): Promise<AdminCatalogCategory> {
    const safeId = assertUuid(categoryId, 'categoría');

    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'update_category',
      entityType: 'catalog_category',
      entityId: safeId,
      operation: async (client) => {
        const lock = await client.query<{
          id: string;
          name: string;
          description: string | null;
          iconKey: CatalogIconKey | null;
          iconText: string;
          displayOrder: number;
          status: CatalogWorkflowStatus;
          revision: number;
        }>(
          `SELECT id, name, description, icon_key AS "iconKey", icon_text AS "iconText",
                  display_order AS "displayOrder", status, revision
           FROM unimovil.catalog_categories
           WHERE id = $1
           FOR UPDATE`,
          [safeId],
        );
        const current = lock.rows[0];
        if (!current) {
          throw rejectedNotFound('No se ha encontrado la categoría indicada.');
        }
        if (current.status === 'deactivated') {
          throw new RejectedGovernanceActionError(
            'ALREADY_DEACTIVATED',
            new ConflictException(
              'Una categoría desactivada conserva su historial en modo solo lectura.',
            ),
            current.revision,
          );
        }
        if (current.revision !== input.expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'La categoría ha sido modificada por otro gestor. Recarga los datos antes de guardar.',
            ),
            current.revision,
          );
        }

        const nextName = input.name !== undefined ? input.name.trim() : current.name;
        const normalizedKey = normalizeCategoryNameKey(nextName);
        if (input.name !== undefined) {
          const duplicate = await client.query<{ id: string }>(
            `SELECT id
             FROM unimovil.catalog_categories
             WHERE id <> $1
               AND status <> 'deactivated'
               AND lower(btrim(regexp_replace(name, '\\s+', ' ', 'g'))) = $2
             LIMIT 1`,
            [safeId, normalizedKey],
          );
          if (duplicate.rows.length > 0) {
            throw new RejectedGovernanceActionError(
              'DUPLICATE_CATEGORY_NAME',
              new ConflictException(
                'Ya existe otra categoría activa o en borrador con ese nombre visible.',
              ),
              current.revision,
            );
          }
        }

        const nextDescription =
          input.description !== undefined ? input.description : current.description;
        const nextIconKey =
          input.iconKey !== undefined ? input.iconKey : current.iconKey;
        const nextIconText =
          input.iconText !== undefined ? input.iconText.trim() : current.iconText;
        const nextDisplayOrder =
          input.displayOrder !== undefined ? input.displayOrder : current.displayOrder;
        const nextRevision = current.revision + 1;

        await client.query(
          `UPDATE unimovil.catalog_categories
           SET name = $2,
               description = $3,
               icon_key = $4,
               icon_text = $5,
               display_order = $6,
               has_pending_changes = true,
               reviewed_by = $7,
               reviewed_at = now(),
               revision = $8,
               updated_at = now()
           WHERE id = $1`,
          [
            safeId,
            nextName,
            nextDescription,
            nextIconKey,
            nextIconText,
            nextDisplayOrder,
            actor.id,
            nextRevision,
          ],
        );

        const updated = await this.loadAdminCategoryById(safeId, client);
        return {
          result: updated,
          revision: nextRevision,
          changes: {
            name: { before: current.name, after: nextName },
            displayOrder: { before: current.displayOrder, after: nextDisplayOrder },
            iconKey: { before: current.iconKey, after: nextIconKey },
          },
        };
      },
    });
  }

  async publishCategory(
    actor: AuthenticatedUser,
    categoryId: string,
    expectedRevision: number,
  ): Promise<AdminCatalogCategory> {
    const safeId = assertUuid(categoryId, 'categoría');

    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'publish_category',
      entityType: 'catalog_category',
      entityId: safeId,
      operation: async (client) => {
        const lock = await client.query<{
          id: string;
          code: string;
          name: string;
          description: string | null;
          iconKey: CatalogIconKey | null;
          iconText: string;
          displayOrder: number;
          status: CatalogWorkflowStatus;
          revision: number;
        }>(
          `SELECT id, code, name, description, icon_key AS "iconKey", icon_text AS "iconText",
                  display_order AS "displayOrder", status, revision
           FROM unimovil.catalog_categories
           WHERE id = $1
           FOR UPDATE`,
          [safeId],
        );
        const current = lock.rows[0];
        if (!current) {
          throw rejectedNotFound('No se ha encontrado la categoría indicada.');
        }
        if (current.status === 'deactivated') {
          throw new RejectedGovernanceActionError(
            'ALREADY_DEACTIVATED',
            new ConflictException('No se puede publicar una categoría desactivada.'),
            current.revision,
          );
        }
        if (current.revision !== expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'La categoría ha cambiado en otra sesión. Recarga antes de publicar.',
            ),
            current.revision,
          );
        }

        const nextRevision = current.revision + 1;
        const snapshot: CatalogCategorySnapshot = {
          id: current.id,
          code: current.code,
          name: current.name,
          description: current.description,
          iconKey: current.iconKey,
          iconText: current.iconText,
          displayOrder: current.displayOrder,
        };

        await client.query(
          `UPDATE unimovil.catalog_categories
           SET status = 'published',
               has_pending_changes = false,
               published_snapshot = $2::jsonb,
               published_revision = $3,
               published_by = $4,
               published_at = now(),
               reviewed_by = $4,
               reviewed_at = now(),
               revision = $3,
               updated_at = now()
           WHERE id = $1`,
          [safeId, JSON.stringify(snapshot), nextRevision, actor.id],
        );

        await client.query(
          `UPDATE unimovil.catalog_places
           SET published_snapshot = jsonb_set(published_snapshot, '{categoryName}', to_jsonb($2::text)),
               updated_at = now()
           WHERE status = 'published'
             AND published_snapshot IS NOT NULL
             AND published_snapshot->>'categoryId' = $1::text`,
          [safeId, current.name],
        );

        const published = await this.loadAdminCategoryById(safeId, client);
        return {
          result: published,
          revision: nextRevision,
          changes: {
            status: { before: current.status, after: 'published' },
            publishedRevision: { before: null, after: nextRevision },
            displayOrder: { before: current.displayOrder, after: current.displayOrder },
          },
        };
      },
    });
  }

  async deactivateCategory(
    actor: AuthenticatedUser,
    categoryId: string,
    expectedRevision: number,
    reason: string,
  ): Promise<AdminCatalogCategory> {
    const safeId = assertUuid(categoryId, 'categoría');

    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'deactivate_category',
      entityType: 'catalog_category',
      entityId: safeId,
      operation: async (client) => {
        const lock = await client.query<{
          id: string;
          status: CatalogWorkflowStatus;
          revision: number;
        }>(
          `SELECT id, status, revision
           FROM unimovil.catalog_categories
           WHERE id = $1
           FOR UPDATE`,
          [safeId],
        );
        const current = lock.rows[0];
        if (!current) {
          throw rejectedNotFound('No se ha encontrado la categoría indicada.');
        }
        if (current.status === 'deactivated') {
          throw new RejectedGovernanceActionError(
            'ALREADY_DEACTIVATED',
            new ConflictException('La categoría ya se encuentra desactivada.'),
            current.revision,
          );
        }
        if (current.revision !== expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'La categoría ha sido actualizada en otra sesión. Recarga antes de desactivar.',
            ),
            current.revision,
          );
        }

        const dependentPlaces = await client.query<{ total: number }>(
          `SELECT count(*)::integer AS total
           FROM unimovil.catalog_places
           WHERE status <> 'deactivated'
             AND (category_id = $1 OR published_snapshot->>'categoryId' = $1::text)`,
          [safeId],
        );
        const activeCount = dependentPlaces.rows[0]?.total ?? 0;
        if (activeCount > 0) {
          throw new RejectedGovernanceActionError(
            'CATEGORY_IN_USE',
            new ConflictException(
              `No se puede desactivar la categoría mientras tenga ${activeCount} lugar(es) activos o pendientes de publicar. Reasigna o desactiva esos lugares primero.`,
            ),
            current.revision,
          );
        }

        const nextRevision = current.revision + 1;
        await client.query(
          `UPDATE unimovil.catalog_categories
           SET status = 'deactivated',
               has_pending_changes = false,
               published_snapshot = NULL,
               deactivated_by = $2,
               deactivated_at = now(),
               deactivation_reason = $3,
               revision = $4,
               updated_at = now()
           WHERE id = $1`,
          [safeId, actor.id, reason.trim(), nextRevision],
        );

        const deactivated = await this.loadAdminCategoryById(safeId, client);
        return {
          result: deactivated,
          revision: nextRevision,
          changes: {
            status: { before: current.status, after: 'deactivated' },
          },
        };
      },
    });
  }

  private async loadAdminCategoryById(
    categoryId: string,
    client?: import('pg').PoolClient,
  ): Promise<AdminCatalogCategory> {
    const sql = `${ADMIN_CATEGORY_SELECT} WHERE c.id = $1`;
    const result = client
      ? await client.query<AdminCategoryRow>(sql, [categoryId])
      : await this.database.runtimeQuery<AdminCategoryRow>(sql, [categoryId]);
    const row = result.rows[0];
    if (!row) {
      throw rejectedNotFound('No se ha encontrado la categoría indicada.');
    }
    return this.mapAdminRow(row);
  }

  private mapAdminRow(row: AdminCategoryRow): AdminCatalogCategory {
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      description: row.description,
      iconKey: row.iconKey,
      iconText: row.iconText,
      displayOrder: Number(row.displayOrder),
      status: row.status,
      hasPendingChanges: row.hasPendingChanges,
      publishedSnapshot: row.publishedSnapshot,
      reviewedBy: row.reviewedBy,
      reviewedAt: toOptionalIsoTimestamp(row.reviewedAt),
      publishedBy: row.publishedBy,
      publishedAt: toOptionalIsoTimestamp(row.publishedAt),
      deactivatedBy: row.deactivatedBy,
      deactivatedAt: toOptionalIsoTimestamp(row.deactivatedAt),
      deactivationReason: row.deactivationReason,
      activePlaceCount: Number(row.activePlaceCount),
      revision: Number(row.revision),
      publishedRevision:
        row.publishedRevision === null ? null : Number(row.publishedRevision),
      createdAt: toIsoTimestamp(row.createdAt),
      updatedAt: toIsoTimestamp(row.updatedAt),
    };
  }
}
