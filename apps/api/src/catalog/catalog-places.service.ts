import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  computeReviewHealth,
  type AdminCatalogPlace,
  type AdminPlaceQuery,
  type CatalogPlaceSnapshot,
  type CatalogWorkflowStatus,
  type CreateCatalogPlaceInput,
  type PublicCatalogPlace,
  type PublicPlaceQuery,
  type UpdateCatalogPlaceInput,
} from '@unimovil/contracts';
import type { AuthenticatedUser } from '../auth/auth.service';
import { DatabaseService } from '../database/database.service';
import { IncidentAuditService } from '../incidents/incident-audit.service';
import {
  assertCheckedAtNotInFuture,
  assertUuid,
  rejectedNotFound,
  RejectedGovernanceActionError,
  runAuditedMutation,
  toIsoTimestamp,
  toOptionalIsoTimestamp,
} from './catalog-helpers';

interface PublicPlaceRow {
  publicId: string;
  categoryCode: string;
  categoryName: string;
  name: string;
  description: string | null;
  aliases: string[] | null;
  accessNotes: string | null;
  latitude: number;
  longitude: number;
  sourceName: string;
  sourceReference: string | null;
  sourceLicense: string | null;
  checkedAt: Date | string;
  reviewDueAt: Date | string;
  isOutdated: boolean;
  updatedAt: Date | string;
}

interface AdminPlaceRow {
  id: string;
  publicId: string;
  categoryId: string;
  categoryCode: string;
  categoryName: string;
  name: string;
  description: string | null;
  aliases: string[] | null;
  accessNotes: string | null;
  latitude: number;
  longitude: number;
  sourceName: string;
  sourceReference: string | null;
  sourceLicense: string | null;
  checkedAt: Date | string;
  sourceExpiresAt: Date | string | null;
  status: CatalogWorkflowStatus;
  hasPendingChanges: boolean;
  publishedSnapshot: CatalogPlaceSnapshot | null;
  syncErrorMessage: string | null;
  lastSyncErrorAt: Date | string | null;
  publishedBy: string | null;
  publishedAt: Date | string | null;
  deactivatedBy: string | null;
  deactivatedAt: Date | string | null;
  deactivationReason: string | null;
  revision: number;
  publishedRevision: number | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

const ADMIN_PLACE_SELECT = `
  SELECT p.id,
         p.public_id AS "publicId",
         p.category_id AS "categoryId",
         c.code AS "categoryCode",
         c.name AS "categoryName",
         p.name,
         p.description,
         p.aliases,
         p.access_notes AS "accessNotes",
         extensions.ST_Y(p.location::extensions.geometry) AS latitude,
         extensions.ST_X(p.location::extensions.geometry) AS longitude,
         p.source_name AS "sourceName",
         p.source_reference AS "sourceReference",
         p.source_license AS "sourceLicense",
         p.checked_at AS "checkedAt",
         p.source_expires_at AS "sourceExpiresAt",
         p.status,
         p.has_pending_changes AS "hasPendingChanges",
         p.published_snapshot AS "publishedSnapshot",
         p.sync_error_message AS "syncErrorMessage",
         p.last_sync_error_at AS "lastSyncErrorAt",
         p.published_by AS "publishedBy",
         p.published_at AS "publishedAt",
         p.deactivated_by AS "deactivatedBy",
         p.deactivated_at AS "deactivatedAt",
         p.deactivation_reason AS "deactivationReason",
         p.revision,
         p.published_revision AS "publishedRevision",
         p.created_at AS "createdAt",
         p.updated_at AS "updatedAt"
  FROM unimovil.catalog_places p
  JOIN unimovil.catalog_categories c ON c.id = p.category_id`;

@Injectable()
export class CatalogPlacesService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(IncidentAuditService) private readonly audit: IncidentAuditService,
  ) {}

  async listPublicPlaces(
    query: PublicPlaceQuery,
  ): Promise<{ items: PublicCatalogPlace[] }> {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (query.categoryCode) {
      values.push(query.categoryCode);
      conditions.push(`category_code = $${values.length}`);
    }
    if (query.search) {
      values.push(`%${query.search}%`);
      conditions.push(
        `(name ILIKE $${values.length} OR COALESCE(description, '') ILIKE $${values.length} OR aliases::text ILIKE $${values.length})`,
      );
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await this.database.runtimeQuery<PublicPlaceRow>(
      `SELECT public_id AS "publicId",
              category_code AS "categoryCode",
              category_name AS "categoryName",
              name,
              description,
              aliases,
              access_notes AS "accessNotes",
              latitude,
              longitude,
              source_name AS "sourceName",
              source_reference AS "sourceReference",
              source_license AS "sourceLicense",
              checked_at AS "checkedAt",
              review_due_at AS "reviewDueAt",
              is_outdated AS "isOutdated",
              updated_at AS "updatedAt"
       FROM unimovil.public_catalog_places
       ${whereClause}
       ORDER BY lower(name) ASC`,
      values,
    );

    return { items: result.rows.map((row) => this.mapPublicRow(row)) };
  }

  async getPublicPlaceById(publicId: string): Promise<PublicCatalogPlace> {
    const trimmed = publicId.trim();
    if (!trimmed) {
      throw new NotFoundException('No se ha encontrado el lugar indicado.');
    }
    const result = await this.database.runtimeQuery<PublicPlaceRow>(
      `SELECT public_id AS "publicId",
              category_code AS "categoryCode",
              category_name AS "categoryName",
              name,
              description,
              aliases,
              access_notes AS "accessNotes",
              latitude,
              longitude,
              source_name AS "sourceName",
              source_reference AS "sourceReference",
              source_license AS "sourceLicense",
              checked_at AS "checkedAt",
              review_due_at AS "reviewDueAt",
              is_outdated AS "isOutdated",
              updated_at AS "updatedAt"
       FROM unimovil.public_catalog_places
       WHERE public_id = $1`,
      [trimmed],
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException(
        'No se ha encontrado ningún lugar público con ese código.',
      );
    }
    return this.mapPublicRow(row);
  }

  async listAdminPlaces(query: AdminPlaceQuery): Promise<{
    places: AdminCatalogPlace[];
    page: number;
    limit: number;
    total: number;
  }> {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (query.status) {
      values.push(query.status);
      conditions.push(`p.status = $${values.length}`);
    }
    if (query.categoryId) {
      values.push(query.categoryId);
      conditions.push(`p.category_id = $${values.length}`);
    }
    if (query.overdueOnly === 'true') {
      conditions.push(
        `now() >= LEAST(p.checked_at + interval '365 days', COALESCE(p.source_expires_at, 'infinity'::timestamptz))`,
      );
    } else if (query.overdueOnly === 'false') {
      conditions.push(
        `now() < LEAST(p.checked_at + interval '365 days', COALESCE(p.source_expires_at, 'infinity'::timestamptz))`,
      );
    }
    if (query.search) {
      values.push(`%${query.search}%`);
      conditions.push(
        `(p.name ILIKE $${values.length} OR p.public_id ILIKE $${values.length} OR c.name ILIKE $${values.length})`,
      );
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (query.page - 1) * query.limit;

    const countResult = await this.database.runtimeQuery<{ total: number }>(
      `SELECT count(*)::integer AS total
       FROM unimovil.catalog_places p
       JOIN unimovil.catalog_categories c ON c.id = p.category_id
       ${whereClause}`,
      values,
    );

    const rowsResult = await this.database.runtimeQuery<AdminPlaceRow>(
      `${ADMIN_PLACE_SELECT}
       ${whereClause}
       ORDER BY p.updated_at DESC, lower(p.name) ASC
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.limit, offset],
    );

    return {
      places: rowsResult.rows.map((row) => this.mapAdminRow(row)),
      page: query.page,
      limit: query.limit,
      total: countResult.rows[0]?.total ?? 0,
    };
  }

  async getAdminPlaceDetail(placeId: string): Promise<AdminCatalogPlace> {
    const safeId = assertUuid(placeId, 'lugar');
    return this.loadAdminPlaceById(safeId);
  }

  async createPlace(
    actor: AuthenticatedUser,
    input: CreateCatalogPlaceInput,
  ): Promise<AdminCatalogPlace> {
    const dates = assertCheckedAtNotInFuture(
      input.checkedAt,
      input.sourceExpiresAt ?? null,
    );
    const publicId = `plc-${randomBytes(5).toString('hex')}`;

    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'create_place',
      entityType: 'catalog_place',
      entityId: publicId,
      operation: async (client) => {
        const category = await client.query<{
          id: string;
          status: CatalogWorkflowStatus;
        }>(
          `SELECT id, status
           FROM unimovil.catalog_categories
           WHERE id = $1`,
          [input.categoryId],
        );
        const categoryRow = category.rows[0];
        if (!categoryRow || categoryRow.status === 'deactivated') {
          throw new RejectedGovernanceActionError(
            'CATEGORY_INACTIVE',
            new BadRequestException(
              'La categoría seleccionada no existe o está desactivada.',
            ),
          );
        }

        const inserted = await client.query<{ id: string }>(
          `INSERT INTO unimovil.catalog_places
             (public_id, category_id, name, description, aliases, access_notes,
              location, source_name, source_reference, source_license,
              checked_at, source_expires_at, status, has_pending_changes, revision)
           VALUES (
             $1, $2, $3, $4, $5::jsonb, $6,
             extensions.ST_SetSRID(extensions.ST_MakePoint($7::double precision, $8::double precision), 4326)::extensions.geography,
             $9, $10, $11, $12::timestamptz, $13::timestamptz, 'draft', true, 1
           )
           RETURNING id`,
          [
            publicId,
            input.categoryId,
            input.name.trim(),
            input.description ?? null,
            JSON.stringify(input.aliases),
            input.accessNotes ?? null,
            input.coordinates.longitude,
            input.coordinates.latitude,
            input.sourceName.trim(),
            input.sourceReference ?? null,
            input.sourceLicense ?? 'Revisión interna UniMovil',
            dates.checkedAt,
            dates.sourceExpiresAt,
          ],
        );
        const placeId = inserted.rows[0]?.id;
        if (!placeId) {
          throw new ConflictException('No se pudo crear el borrador del lugar.');
        }

        const detail = await this.loadAdminPlaceById(placeId, client);
        return {
          result: detail,
          entityId: placeId,
          revision: detail.revision,
          changes: {
            categoryId: { before: null, after: detail.categoryId },
            name: { before: null, after: detail.name },
            sourceName: { before: null, after: detail.sourceName },
            checkedAt: { before: null, after: detail.checkedAt },
            status: { before: null, after: detail.status },
          },
        };
      },
    });
  }

  async updatePlace(
    actor: AuthenticatedUser,
    placeId: string,
    input: UpdateCatalogPlaceInput,
  ): Promise<AdminCatalogPlace> {
    const safeId = assertUuid(placeId, 'lugar');

    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'update_place',
      entityType: 'catalog_place',
      entityId: safeId,
      operation: async (client) => {
        const lock = await client.query<{
          id: string;
          categoryId: string;
          name: string;
          description: string | null;
          aliases: string[] | null;
          accessNotes: string | null;
          latitude: number;
          longitude: number;
          sourceName: string;
          sourceReference: string | null;
          sourceLicense: string | null;
          checkedAt: Date | string;
          sourceExpiresAt: Date | string | null;
          syncErrorMessage: string | null;
          lastSyncErrorAt: Date | string | null;
          status: CatalogWorkflowStatus;
          revision: number;
        }>(
          `SELECT id, category_id AS "categoryId", name, description, aliases,
                  access_notes AS "accessNotes",
                  extensions.ST_Y(location::extensions.geometry) AS latitude,
                  extensions.ST_X(location::extensions.geometry) AS longitude,
                  source_name AS "sourceName", source_reference AS "sourceReference",
                  source_license AS "sourceLicense", checked_at AS "checkedAt",
                  source_expires_at AS "sourceExpiresAt",
                  sync_error_message AS "syncErrorMessage",
                  last_sync_error_at AS "lastSyncErrorAt",
                  status, revision
           FROM unimovil.catalog_places
           WHERE id = $1
           FOR UPDATE`,
          [safeId],
        );
        const current = lock.rows[0];
        if (!current) {
          throw rejectedNotFound('No se ha encontrado el lugar indicado.');
        }
        if (current.status === 'deactivated') {
          throw new RejectedGovernanceActionError(
            'ALREADY_DEACTIVATED',
            new ConflictException(
              'Un lugar desactivado conserva su historial en modo solo lectura.',
            ),
            current.revision,
          );
        }
        if (current.revision !== input.expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'El lugar ha sido modificado por otra persona. Recarga antes de guardar.',
            ),
            current.revision,
          );
        }

        const nextCategoryId = input.categoryId ?? current.categoryId;
        if (input.categoryId !== undefined) {
          const category = await client.query<{ status: CatalogWorkflowStatus }>(
            `SELECT status FROM unimovil.catalog_categories WHERE id = $1`,
            [nextCategoryId],
          );
          if (!category.rows[0] || category.rows[0].status === 'deactivated') {
            throw new RejectedGovernanceActionError(
              'CATEGORY_INACTIVE',
              new BadRequestException(
                'La categoría de destino no existe o está desactivada.',
              ),
              current.revision,
            );
          }
        }

        const currentCheckedAt = toIsoTimestamp(current.checkedAt);
        const currentSourceExpiresAt = toOptionalIsoTimestamp(current.sourceExpiresAt);
        const nextDates = assertCheckedAtNotInFuture(
          input.checkedAt ?? currentCheckedAt,
          input.sourceExpiresAt !== undefined
            ? input.sourceExpiresAt
            : currentSourceExpiresAt,
        );
        const nextCoordinates = input.coordinates ?? {
          latitude: Number(current.latitude),
          longitude: Number(current.longitude),
        };
        const nextSyncError =
          input.syncErrorMessage !== undefined
            ? input.syncErrorMessage
            : current.syncErrorMessage;
        const nextSyncErrorAt =
          input.syncErrorMessage !== undefined
            ? input.syncErrorMessage
              ? new Date().toISOString()
              : null
            : toOptionalIsoTimestamp(current.lastSyncErrorAt);

        const nextRevision = current.revision + 1;
        await client.query(
          `UPDATE unimovil.catalog_places
           SET category_id = $2,
               name = $3,
               description = $4,
               aliases = $5::jsonb,
               access_notes = $6,
               location = extensions.ST_SetSRID(extensions.ST_MakePoint($7::double precision, $8::double precision), 4326)::extensions.geography,
               source_name = $9,
               source_reference = $10,
               source_license = $11,
               checked_at = $12::timestamptz,
               source_expires_at = $13::timestamptz,
               sync_error_message = $14,
               last_sync_error_at = $15::timestamptz,
               has_pending_changes = true,
               revision = $16,
               updated_at = now()
           WHERE id = $1`,
          [
            safeId,
            nextCategoryId,
            input.name !== undefined ? input.name.trim() : current.name,
            input.description !== undefined ? input.description : current.description,
            JSON.stringify(input.aliases ?? current.aliases ?? []),
            input.accessNotes !== undefined ? input.accessNotes : current.accessNotes,
            nextCoordinates.longitude,
            nextCoordinates.latitude,
            input.sourceName !== undefined
              ? input.sourceName.trim()
              : current.sourceName,
            input.sourceReference !== undefined
              ? input.sourceReference
              : current.sourceReference,
            input.sourceLicense !== undefined
              ? input.sourceLicense
              : current.sourceLicense,
            nextDates.checkedAt,
            nextDates.sourceExpiresAt,
            nextSyncError,
            nextSyncErrorAt,
            nextRevision,
          ],
        );

        const updated = await this.loadAdminPlaceById(safeId, client);
        return {
          result: updated,
          revision: nextRevision,
          changes: {
            categoryId: { before: current.categoryId, after: nextCategoryId },
            name: { before: current.name, after: updated.name },
            coordinatesChanged: {
              before: false,
              after: input.coordinates !== undefined,
            },
            checkedAt: { before: currentCheckedAt, after: nextDates.checkedAt },
            hasSyncError: {
              before: Boolean(current.syncErrorMessage),
              after: Boolean(nextSyncError),
            },
          },
        };
      },
    });
  }

  async publishPlace(
    actor: AuthenticatedUser,
    placeId: string,
    expectedRevision: number,
  ): Promise<AdminCatalogPlace> {
    const safeId = assertUuid(placeId, 'lugar');

    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'publish_place',
      entityType: 'catalog_place',
      entityId: safeId,
      operation: async (client) => {
        const lock = await client.query<{
          id: string;
          status: CatalogWorkflowStatus;
          categoryStatus: CatalogWorkflowStatus;
          revision: number;
        }>(
          `SELECT p.id, p.status, c.status AS "categoryStatus", p.revision
           FROM unimovil.catalog_places p
           JOIN unimovil.catalog_categories c ON c.id = p.category_id
           WHERE p.id = $1
           FOR UPDATE OF p`,
          [safeId],
        );
        const current = lock.rows[0];
        if (!current) {
          throw rejectedNotFound('No se ha encontrado el lugar indicado.');
        }
        if (current.status === 'deactivated') {
          throw new RejectedGovernanceActionError(
            'ALREADY_DEACTIVATED',
            new ConflictException('No se puede publicar un lugar ya desactivado.'),
            current.revision,
          );
        }
        if (current.revision !== expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'El lugar ha sido modificado en otra sesión. Recarga antes de publicar.',
            ),
            current.revision,
          );
        }
        if (current.categoryStatus !== 'published') {
          throw new RejectedGovernanceActionError(
            'CATEGORY_INACTIVE',
            new ConflictException(
              'La categoría asignada debe estar publicada antes de publicar el lugar.',
            ),
            current.revision,
          );
        }

        const detailBeforePublish = await this.loadAdminPlaceById(safeId, client);
        const snapshot: CatalogPlaceSnapshot = {
          publicId: detailBeforePublish.publicId,
          categoryId: detailBeforePublish.categoryId,
          categoryCode: detailBeforePublish.categoryCode,
          categoryName: detailBeforePublish.categoryName,
          name: detailBeforePublish.name,
          description: detailBeforePublish.description,
          aliases: detailBeforePublish.aliases,
          accessNotes: detailBeforePublish.accessNotes,
          coordinates: detailBeforePublish.coordinates,
          sourceName: detailBeforePublish.sourceName,
          sourceReference: detailBeforePublish.sourceReference,
          sourceLicense: detailBeforePublish.sourceLicense,
          checkedAt: detailBeforePublish.checkedAt,
          sourceExpiresAt: detailBeforePublish.sourceExpiresAt,
        };

        const nextRevision = current.revision + 1;
        await client.query(
          `UPDATE unimovil.catalog_places
           SET status = 'published',
               has_pending_changes = false,
               published_snapshot = $2::jsonb,
               published_revision = $3,
               published_by = $4,
               published_at = now(),
               revision = $3,
               updated_at = now()
           WHERE id = $1`,
          [safeId, JSON.stringify(snapshot), nextRevision, actor.id],
        );

        const published = await this.loadAdminPlaceById(safeId, client);
        return {
          result: published,
          revision: nextRevision,
          changes: {
            status: { before: current.status, after: 'published' },
            publishedRevision: { before: null, after: nextRevision },
            categoryId: { before: published.categoryId, after: published.categoryId },
          },
        };
      },
    });
  }

  async deactivatePlace(
    actor: AuthenticatedUser,
    placeId: string,
    expectedRevision: number,
    reason: string,
  ): Promise<AdminCatalogPlace> {
    const safeId = assertUuid(placeId, 'lugar');

    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'deactivate_place',
      entityType: 'catalog_place',
      entityId: safeId,
      operation: async (client) => {
        const lock = await client.query<{
          id: string;
          status: CatalogWorkflowStatus;
          revision: number;
        }>(
          `SELECT id, status, revision
           FROM unimovil.catalog_places
           WHERE id = $1
           FOR UPDATE`,
          [safeId],
        );
        const current = lock.rows[0];
        if (!current) {
          throw rejectedNotFound('No se ha encontrado el lugar indicado.');
        }
        if (current.status === 'deactivated') {
          throw new RejectedGovernanceActionError(
            'ALREADY_DEACTIVATED',
            new ConflictException('El lugar ya está desactivado.'),
            current.revision,
          );
        }
        if (current.revision !== expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'El lugar ha sido modificado en otra sesión. Recarga antes de desactivar.',
            ),
            current.revision,
          );
        }

        const nextRevision = current.revision + 1;
        await client.query(
          `UPDATE unimovil.catalog_places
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

        const deactivated = await this.loadAdminPlaceById(safeId, client);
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

  private async loadAdminPlaceById(
    placeId: string,
    client?: import('pg').PoolClient,
  ): Promise<AdminCatalogPlace> {
    const sql = `${ADMIN_PLACE_SELECT} WHERE p.id = $1`;
    const result = client
      ? await client.query<AdminPlaceRow>(sql, [placeId])
      : await this.database.runtimeQuery<AdminPlaceRow>(sql, [placeId]);
    const row = result.rows[0];
    if (!row) {
      throw rejectedNotFound('No se ha encontrado el lugar indicado.');
    }
    return this.mapAdminRow(row);
  }

  private mapPublicRow(row: PublicPlaceRow): PublicCatalogPlace {
    return {
      publicId: row.publicId,
      categoryCode: row.categoryCode,
      categoryName: row.categoryName,
      name: row.name,
      description: row.description,
      aliases: Array.isArray(row.aliases) ? row.aliases : [],
      accessNotes: row.accessNotes,
      coordinates: { latitude: Number(row.latitude), longitude: Number(row.longitude) },
      sourceName: row.sourceName,
      sourceReference: row.sourceReference,
      sourceLicense: row.sourceLicense,
      checkedAt: toIsoTimestamp(row.checkedAt),
      reviewDueAt: toIsoTimestamp(row.reviewDueAt),
      isOutdated: Boolean(row.isOutdated),
      updatedAt: toIsoTimestamp(row.updatedAt),
    };
  }

  private mapAdminRow(row: AdminPlaceRow): AdminCatalogPlace {
    const checkedAt = toIsoTimestamp(row.checkedAt);
    const sourceExpiresAt = toOptionalIsoTimestamp(row.sourceExpiresAt);
    const health = computeReviewHealth({
      kind: 'place',
      checkedAt,
      sourceExpiresAt,
      syncErrorMessage: row.syncErrorMessage,
    });

    return {
      id: row.id,
      publicId: row.publicId,
      categoryId: row.categoryId,
      categoryCode: row.categoryCode,
      categoryName: row.categoryName,
      name: row.name,
      description: row.description,
      aliases: Array.isArray(row.aliases) ? row.aliases : [],
      accessNotes: row.accessNotes,
      coordinates: { latitude: Number(row.latitude), longitude: Number(row.longitude) },
      sourceName: row.sourceName,
      sourceReference: row.sourceReference,
      sourceLicense: row.sourceLicense,
      checkedAt,
      sourceExpiresAt,
      status: row.status,
      hasPendingChanges: row.hasPendingChanges,
      publishedSnapshot: row.publishedSnapshot,
      reviewDueAt: health.reviewDueAt ?? checkedAt,
      isOverdue: health.isOverdue,
      healthState: health.healthState,
      syncErrorMessage: row.syncErrorMessage,
      lastSyncErrorAt: toOptionalIsoTimestamp(row.lastSyncErrorAt),
      publishedBy: row.publishedBy,
      publishedAt: toOptionalIsoTimestamp(row.publishedAt),
      deactivatedBy: row.deactivatedBy,
      deactivatedAt: toOptionalIsoTimestamp(row.deactivatedAt),
      deactivationReason: row.deactivationReason,
      revision: Number(row.revision),
      publishedRevision:
        row.publishedRevision === null ? null : Number(row.publishedRevision),
      createdAt: toIsoTimestamp(row.createdAt),
      updatedAt: toIsoTimestamp(row.updatedAt),
    };
  }
}
