import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  computeReviewHealth,
  validateAccessibilityCertaintyRules,
  type AccessibilityCertaintyStatus,
  type AccessibilityResourceSnapshot,
  type AccessibilityResourceType,
  type AdminAccessibilityQuery,
  type AdminAccessibilityResource,
  type CatalogCoordinates,
  type CatalogSourceKind,
  type CatalogWorkflowStatus,
  type CreateAccessibilityResourceInput,
  type PublicAccessibilityQuery,
  type PublicAccessibilityResource,
  type UpdateAccessibilityResourceInput,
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
  toOptionalCoordinates,
  toOptionalIsoTimestamp,
} from './catalog-helpers';

const PUBLIC_AUTHORITY_NOTICE =
  'Información revisada dentro de UniMovil; no constituye certificación institucional de la UCM.';

interface PublicAccessibilityRow {
  publicId: string;
  placePublicId: string | null;
  placeName: string | null;
  resourceType: AccessibilityResourceType;
  title: string;
  affectedScope: string;
  operationalNote: string | null;
  latitude: number | null;
  longitude: number | null;
  certaintyStatus: AccessibilityCertaintyStatus;
  isVerifiedAccessible: boolean;
  sourceName: string;
  sourceKind: CatalogSourceKind;
  sourceReference: string | null;
  sourceLicense: string | null;
  checkedAt: Date | string;
  reviewDueAt: Date | string;
  isOutdated: boolean;
  restrictionSummary: string | null;
  restrictionStartsAt: Date | string | null;
  restrictionExpiresAt: Date | string | null;
  updatedAt: Date | string;
}

interface AdminAccessibilityRow {
  id: string;
  publicId: string;
  placeId: string | null;
  placePublicId: string | null;
  placeName: string | null;
  resourceType: AccessibilityResourceType;
  title: string;
  affectedScope: string;
  operationalNote: string | null;
  latitude: number | null;
  longitude: number | null;
  certaintyStatus: AccessibilityCertaintyStatus;
  sourceName: string;
  sourceKind: CatalogSourceKind;
  evidenceReference: string | null;
  sourceReference: string | null;
  sourceLicense: string | null;
  checkedAt: Date | string;
  sourceExpiresAt: Date | string | null;
  restrictionSummary: string | null;
  restrictionStartsAt: Date | string | null;
  restrictionExpiresAt: Date | string | null;
  status: CatalogWorkflowStatus;
  hasPendingChanges: boolean;
  publishedSnapshot: AccessibilityResourceSnapshot | null;
  syncErrorMessage: string | null;
  lastSyncErrorAt: Date | string | null;
  reviewedBy: string | null;
  reviewedAt: Date | string | null;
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

const ADMIN_ACCESSIBILITY_SELECT = `
  SELECT a.id,
         a.public_id AS "publicId",
         a.place_id AS "placeId",
         p.public_id AS "placePublicId",
         p.name AS "placeName",
         a.resource_type AS "resourceType",
         a.title,
         a.affected_scope AS "affectedScope",
         a.operational_note AS "operationalNote",
         CASE WHEN a.location IS NULL THEN NULL ELSE extensions.ST_Y(a.location::extensions.geometry) END AS latitude,
         CASE WHEN a.location IS NULL THEN NULL ELSE extensions.ST_X(a.location::extensions.geometry) END AS longitude,
         a.certainty_status AS "certaintyStatus",
         a.source_name AS "sourceName",
         a.source_kind AS "sourceKind",
         a.evidence_reference AS "evidenceReference",
         a.source_reference AS "sourceReference",
         a.source_license AS "sourceLicense",
         a.checked_at AS "checkedAt",
         a.source_expires_at AS "sourceExpiresAt",
         a.restriction_summary AS "restrictionSummary",
         a.restriction_starts_at AS "restrictionStartsAt",
         a.restriction_expires_at AS "restrictionExpiresAt",
         a.status,
         a.has_pending_changes AS "hasPendingChanges",
         a.published_snapshot AS "publishedSnapshot",
         a.sync_error_message AS "syncErrorMessage",
         a.last_sync_error_at AS "lastSyncErrorAt",
         a.reviewed_by AS "reviewedBy",
         a.reviewed_at AS "reviewedAt",
         a.published_by AS "publishedBy",
         a.published_at AS "publishedAt",
         a.deactivated_by AS "deactivatedBy",
         a.deactivated_at AS "deactivatedAt",
         a.deactivation_reason AS "deactivationReason",
         a.revision,
         a.published_revision AS "publishedRevision",
         a.created_at AS "createdAt",
         a.updated_at AS "updatedAt"
  FROM unimovil.accessibility_resources a
  LEFT JOIN unimovil.catalog_places p ON p.id = a.place_id`;

@Injectable()
export class CatalogAccessibilityService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(IncidentAuditService) private readonly audit: IncidentAuditService,
  ) {}

  async listPublicAccessibility(
    query: PublicAccessibilityQuery,
  ): Promise<{ items: PublicAccessibilityResource[] }> {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (query.placePublicId) {
      values.push(query.placePublicId);
      conditions.push(`place_public_id = $${values.length}`);
    }
    if (query.certaintyStatus) {
      values.push(query.certaintyStatus);
      conditions.push(`certainty_status = $${values.length}`);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await this.database.runtimeQuery<PublicAccessibilityRow>(
      `SELECT public_id AS "publicId",
              place_public_id AS "placePublicId",
              place_name AS "placeName",
              resource_type AS "resourceType",
              title,
              affected_scope AS "affectedScope",
              operational_note AS "operationalNote",
              latitude,
              longitude,
              certainty_status AS "certaintyStatus",
              is_verified_accessible AS "isVerifiedAccessible",
              source_name AS "sourceName",
              source_kind AS "sourceKind",
              source_reference AS "sourceReference",
              source_license AS "sourceLicense",
              checked_at AS "checkedAt",
              review_due_at AS "reviewDueAt",
              is_outdated AS "isOutdated",
              restriction_summary AS "restrictionSummary",
              restriction_starts_at AS "restrictionStartsAt",
              restriction_expires_at AS "restrictionExpiresAt",
              updated_at AS "updatedAt"
       FROM unimovil.public_accessibility_resources
       ${whereClause}
       ORDER BY lower(title) ASC`,
      values,
    );

    return {
      items: result.rows.map((row) => ({
        publicId: row.publicId,
        placePublicId: row.placePublicId,
        placeName: row.placeName,
        resourceType: row.resourceType,
        title: row.title,
        affectedScope: row.affectedScope,
        operationalNote: row.operationalNote,
        coordinates: toOptionalCoordinates(row.latitude, row.longitude),
        certaintyStatus: row.certaintyStatus,
        isVerifiedAccessible:
          row.certaintyStatus === 'confirmed' &&
          !row.isOutdated &&
          row.isVerifiedAccessible,
        sourceName: row.sourceName,
        sourceKind: row.sourceKind,
        sourceReference: row.sourceReference,
        sourceLicense: row.sourceLicense,
        checkedAt: toIsoTimestamp(row.checkedAt),
        reviewDueAt: toIsoTimestamp(row.reviewDueAt),
        isOutdated: Boolean(row.isOutdated),
        restrictionSummary: row.restrictionSummary,
        restrictionStartsAt: toOptionalIsoTimestamp(row.restrictionStartsAt),
        restrictionExpiresAt: toOptionalIsoTimestamp(row.restrictionExpiresAt),
        authorityNotice: PUBLIC_AUTHORITY_NOTICE,
        updatedAt: toIsoTimestamp(row.updatedAt),
      })),
    };
  }

  async listAdminAccessibility(query: AdminAccessibilityQuery): Promise<{
    resources: AdminAccessibilityResource[];
    page: number;
    limit: number;
    total: number;
  }> {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (query.status) {
      values.push(query.status);
      conditions.push(`a.status = $${values.length}`);
    }
    if (query.certaintyStatus) {
      values.push(query.certaintyStatus);
      conditions.push(`a.certainty_status = $${values.length}`);
    }
    if (query.placeId) {
      values.push(query.placeId);
      conditions.push(`a.place_id = $${values.length}`);
    }
    const dueExpr = `LEAST(
      a.checked_at + interval '90 days',
      COALESCE(a.source_expires_at, 'infinity'::timestamptz),
      CASE
        WHEN a.certainty_status = 'affected'
          THEN COALESCE(a.restriction_expires_at, 'infinity'::timestamptz)
        ELSE 'infinity'::timestamptz
      END
    )`;
    if (query.overdueOnly === 'true') {
      conditions.push(`now() >= ${dueExpr}`);
    } else if (query.overdueOnly === 'false') {
      conditions.push(`now() < ${dueExpr}`);
    }
    if (query.search) {
      values.push(`%${query.search}%`);
      conditions.push(
        `(a.title ILIKE $${values.length} OR a.affected_scope ILIKE $${values.length} OR a.public_id ILIKE $${values.length})`,
      );
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (query.page - 1) * query.limit;

    const countResult = await this.database.runtimeQuery<{ total: number }>(
      `SELECT count(*)::integer AS total
       FROM unimovil.accessibility_resources a
       ${whereClause}`,
      values,
    );

    const rowsResult = await this.database.runtimeQuery<AdminAccessibilityRow>(
      `${ADMIN_ACCESSIBILITY_SELECT}
       ${whereClause}
       ORDER BY a.updated_at DESC, lower(a.title) ASC
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.limit, offset],
    );

    return {
      resources: rowsResult.rows.map((row) => this.mapAdminRow(row)),
      page: query.page,
      limit: query.limit,
      total: countResult.rows[0]?.total ?? 0,
    };
  }

  async getAdminAccessibilityDetail(
    resourceId: string,
  ): Promise<AdminAccessibilityResource> {
    const safeId = assertUuid(resourceId, 'recurso de accesibilidad');
    return this.loadAdminAccessibilityById(safeId);
  }

  async createAccessibilityResource(
    actor: AuthenticatedUser,
    input: CreateAccessibilityResourceInput,
  ): Promise<AdminAccessibilityResource> {
    const dates = assertCheckedAtNotInFuture(
      input.checkedAt,
      input.sourceExpiresAt ?? null,
    );
    const publicId = `acc-${randomBytes(5).toString('hex')}`;

    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'create_accessibility_resource',
      entityType: 'accessibility_resource',
      entityId: publicId,
      operation: async (client) => {
        if (input.placeId) {
          const place = await client.query<{ status: CatalogWorkflowStatus }>(
            `SELECT status FROM unimovil.catalog_places WHERE id = $1`,
            [input.placeId],
          );
          if (!place.rows[0] || place.rows[0].status === 'deactivated') {
            throw new RejectedGovernanceActionError(
              'VALIDATION_ERROR',
              new BadRequestException(
                'El lugar vinculado no existe o se encuentra desactivado.',
              ),
            );
          }
        }

        const inserted = await client.query<{ id: string }>(
          `INSERT INTO unimovil.accessibility_resources
             (public_id, place_id, resource_type, title, affected_scope, operational_note,
              location, certainty_status, source_name, source_kind, source_reference,
              source_license, checked_at, source_expires_at, status, has_pending_changes,
              reviewed_by, reviewed_at, revision)
           VALUES (
             $1, $2, $3, $4, $5, $6,
             CASE WHEN $7::double precision IS NULL OR $8::double precision IS NULL THEN NULL::extensions.geography
               ELSE extensions.ST_SetSRID(extensions.ST_MakePoint($7::double precision, $8::double precision), 4326)::extensions.geography
             END,
             'unknown', $9, $10, $11, $12, $13::timestamptz, $14::timestamptz, 'draft', true, $15, now(), 1
           )
           RETURNING id`,
          [
            publicId,
            input.placeId ?? null,
            input.resourceType,
            input.title.trim(),
            input.affectedScope.trim(),
            input.operationalNote ?? null,
            input.coordinates?.longitude ?? null,
            input.coordinates?.latitude ?? null,
            input.sourceName.trim(),
            input.sourceKind,
            input.sourceReference ?? null,
            input.sourceLicense ?? 'Revisión interna UniMovil',
            dates.checkedAt,
            dates.sourceExpiresAt,
            actor.id,
          ],
        );
        const resourceId = inserted.rows[0]?.id;
        if (!resourceId) {
          throw new ConflictException('No se pudo crear el recurso de accesibilidad.');
        }

        const detail = await this.loadAdminAccessibilityById(resourceId, client);
        return {
          result: detail,
          entityId: resourceId,
          revision: detail.revision,
          changes: {
            resourceType: { before: null, after: detail.resourceType },
            certaintyStatus: { before: null, after: 'unknown' },
            sourceKind: { before: null, after: detail.sourceKind },
            checkedAt: { before: null, after: detail.checkedAt },
          },
        };
      },
    });
  }

  async updateAccessibilityResource(
    actor: AuthenticatedUser,
    resourceId: string,
    input: UpdateAccessibilityResourceInput,
  ): Promise<AdminAccessibilityResource> {
    const safeId = assertUuid(resourceId, 'recurso de accesibilidad');

    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'update_accessibility_resource',
      entityType: 'accessibility_resource',
      entityId: safeId,
      operation: async (client) => {
        const lock = await client.query<{
          id: string;
          placeId: string | null;
          resourceType: AccessibilityResourceType;
          title: string;
          affectedScope: string;
          operationalNote: string | null;
          latitude: number | null;
          longitude: number | null;
          certaintyStatus: AccessibilityCertaintyStatus;
          sourceName: string;
          sourceKind: CatalogSourceKind;
          evidenceReference: string | null;
          sourceReference: string | null;
          sourceLicense: string | null;
          checkedAt: Date | string;
          sourceExpiresAt: Date | string | null;
          restrictionSummary: string | null;
          restrictionStartsAt: Date | string | null;
          restrictionExpiresAt: Date | string | null;
          syncErrorMessage: string | null;
          lastSyncErrorAt: Date | string | null;
          status: CatalogWorkflowStatus;
          revision: number;
        }>(
          `SELECT id, place_id AS "placeId", resource_type AS "resourceType", title,
                  affected_scope AS "affectedScope", operational_note AS "operationalNote",
                  CASE WHEN location IS NULL THEN NULL ELSE extensions.ST_Y(location::extensions.geometry) END AS latitude,
                  CASE WHEN location IS NULL THEN NULL ELSE extensions.ST_X(location::extensions.geometry) END AS longitude,
                  certainty_status AS "certaintyStatus",
                  source_name AS "sourceName", source_kind AS "sourceKind",
                  evidence_reference AS "evidenceReference",
                  source_reference AS "sourceReference", source_license AS "sourceLicense",
                  checked_at AS "checkedAt", source_expires_at AS "sourceExpiresAt",
                  restriction_summary AS "restrictionSummary",
                  restriction_starts_at AS "restrictionStartsAt",
                  restriction_expires_at AS "restrictionExpiresAt",
                  sync_error_message AS "syncErrorMessage",
                  last_sync_error_at AS "lastSyncErrorAt",
                  status, revision
           FROM unimovil.accessibility_resources
           WHERE id = $1
           FOR UPDATE`,
          [safeId],
        );
        const current = lock.rows[0];
        if (!current) {
          throw rejectedNotFound('No se ha encontrado el recurso de accesibilidad.');
        }
        if (current.status === 'deactivated') {
          throw new RejectedGovernanceActionError(
            'ALREADY_DEACTIVATED',
            new ConflictException(
              'Un recurso desactivado conserva su historial en modo solo lectura.',
            ),
            current.revision,
          );
        }
        if (current.revision !== input.expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'El recurso ha sido actualizado por otro gestor. Recarga antes de guardar.',
            ),
            current.revision,
          );
        }

        const nextPlaceId =
          input.placeId !== undefined ? input.placeId : current.placeId;
        if (input.placeId) {
          const place = await client.query<{ status: CatalogWorkflowStatus }>(
            `SELECT status FROM unimovil.catalog_places WHERE id = $1`,
            [input.placeId],
          );
          if (!place.rows[0] || place.rows[0].status === 'deactivated') {
            throw new RejectedGovernanceActionError(
              'VALIDATION_ERROR',
              new BadRequestException(
                'El lugar vinculado no existe o se encuentra desactivado.',
              ),
              current.revision,
            );
          }
        }

        const nextCertainty = input.certaintyStatus ?? current.certaintyStatus;
        const nextSourceKind = input.sourceKind ?? current.sourceKind;
        const nextEvidenceRef =
          input.evidenceReference !== undefined
            ? input.evidenceReference
            : current.evidenceReference;
        const nextRestrictionSummary =
          input.restrictionSummary !== undefined
            ? input.restrictionSummary
            : current.restrictionSummary;
        const nextRestrictionStartsAt =
          input.restrictionStartsAt !== undefined
            ? input.restrictionStartsAt
            : toOptionalIsoTimestamp(current.restrictionStartsAt);
        const nextRestrictionExpiresAt =
          input.restrictionExpiresAt !== undefined
            ? input.restrictionExpiresAt
            : toOptionalIsoTimestamp(current.restrictionExpiresAt);

        const certaintyValidation = validateAccessibilityCertaintyRules({
          certaintyStatus: nextCertainty,
          sourceKind: nextSourceKind,
          evidenceReference: nextEvidenceRef,
          restrictionSummary: nextRestrictionSummary,
          restrictionStartsAt: nextRestrictionStartsAt,
          restrictionExpiresAt: nextRestrictionExpiresAt,
        });
        if (!certaintyValidation.ok) {
          throw new RejectedGovernanceActionError(
            certaintyValidation.reasonCode,
            new BadRequestException(certaintyValidation.message),
            current.revision,
          );
        }

        const currentCheckedAt = toIsoTimestamp(current.checkedAt);
        const currentSourceExpiresAt = toOptionalIsoTimestamp(current.sourceExpiresAt);
        const nextDates = assertCheckedAtNotInFuture(
          input.checkedAt ?? currentCheckedAt,
          input.sourceExpiresAt !== undefined
            ? input.sourceExpiresAt
            : currentSourceExpiresAt,
        );

        const nextCoordinates: CatalogCoordinates | null =
          input.coordinates !== undefined
            ? input.coordinates
            : toOptionalCoordinates(current.latitude, current.longitude);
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
          `UPDATE unimovil.accessibility_resources
           SET place_id = $2,
               resource_type = $3,
               title = $4,
               affected_scope = $5,
               operational_note = $6,
               location = CASE
                 WHEN $7::double precision IS NULL OR $8::double precision IS NULL THEN NULL::extensions.geography
                 ELSE extensions.ST_SetSRID(extensions.ST_MakePoint($7::double precision, $8::double precision), 4326)::extensions.geography
               END,
               certainty_status = $9,
               source_name = $10,
               source_kind = $11,
               evidence_reference = $12,
               source_reference = $13,
               source_license = $14,
               checked_at = $15::timestamptz,
               source_expires_at = $16::timestamptz,
               restriction_summary = $17,
               restriction_starts_at = $18::timestamptz,
               restriction_expires_at = $19::timestamptz,
               sync_error_message = $20,
               last_sync_error_at = $21::timestamptz,
               has_pending_changes = true,
               reviewed_by = $22,
               reviewed_at = now(),
               revision = $23,
               updated_at = now()
           WHERE id = $1`,
          [
            safeId,
            nextPlaceId,
            input.resourceType ?? current.resourceType,
            input.title !== undefined ? input.title.trim() : current.title,
            input.affectedScope !== undefined
              ? input.affectedScope.trim()
              : current.affectedScope,
            input.operationalNote !== undefined
              ? input.operationalNote
              : current.operationalNote,
            nextCoordinates?.longitude ?? null,
            nextCoordinates?.latitude ?? null,
            nextCertainty,
            input.sourceName !== undefined
              ? input.sourceName.trim()
              : current.sourceName,
            nextSourceKind,
            nextEvidenceRef,
            input.sourceReference !== undefined
              ? input.sourceReference
              : current.sourceReference,
            input.sourceLicense !== undefined
              ? input.sourceLicense
              : current.sourceLicense,
            nextDates.checkedAt,
            nextDates.sourceExpiresAt,
            nextRestrictionSummary,
            nextRestrictionStartsAt,
            nextRestrictionExpiresAt,
            nextSyncError,
            nextSyncErrorAt,
            actor.id,
            nextRevision,
          ],
        );

        const updated = await this.loadAdminAccessibilityById(safeId, client);
        return {
          result: updated,
          revision: nextRevision,
          changes: {
            certaintyStatus: { before: current.certaintyStatus, after: nextCertainty },
            sourceKind: { before: current.sourceKind, after: nextSourceKind },
            checkedAt: { before: currentCheckedAt, after: nextDates.checkedAt },
            evidenceProvided: {
              before: Boolean(current.evidenceReference),
              after: Boolean(nextEvidenceRef),
            },
            hasSyncError: {
              before: Boolean(current.syncErrorMessage),
              after: Boolean(nextSyncError),
            },
          },
        };
      },
    });
  }

  async publishAccessibilityResource(
    actor: AuthenticatedUser,
    resourceId: string,
    expectedRevision: number,
  ): Promise<AdminAccessibilityResource> {
    const safeId = assertUuid(resourceId, 'recurso de accesibilidad');

    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'publish_accessibility_resource',
      entityType: 'accessibility_resource',
      entityId: safeId,
      operation: async (client) => {
        const current = await this.loadAdminAccessibilityById(safeId, client);
        if (current.status === 'deactivated') {
          throw new RejectedGovernanceActionError(
            'ALREADY_DEACTIVATED',
            new ConflictException(
              'No se puede publicar un recurso de accesibilidad desactivado.',
            ),
            current.revision,
          );
        }
        if (current.revision !== expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'El recurso ha sido actualizado por otro gestor. Recarga antes de publicar.',
            ),
            current.revision,
          );
        }

        const validation = validateAccessibilityCertaintyRules({
          certaintyStatus: current.certaintyStatus,
          sourceKind: current.sourceKind,
          evidenceReference: current.evidenceReference,
          restrictionSummary: current.restrictionSummary,
          restrictionStartsAt: current.restrictionStartsAt,
          restrictionExpiresAt: current.restrictionExpiresAt,
        });
        if (!validation.ok) {
          throw new RejectedGovernanceActionError(
            validation.reasonCode,
            new BadRequestException(validation.message),
            current.revision,
          );
        }

        const snapshot: AccessibilityResourceSnapshot = {
          publicId: current.publicId,
          placeId: current.placeId,
          placePublicId: current.placePublicId,
          placeName: current.placeName,
          resourceType: current.resourceType,
          title: current.title,
          affectedScope: current.affectedScope,
          operationalNote: current.operationalNote,
          coordinates: current.coordinates,
          certaintyStatus: current.certaintyStatus,
          sourceName: current.sourceName,
          sourceKind: current.sourceKind,
          evidenceReference: current.evidenceReference,
          sourceReference: current.sourceReference,
          sourceLicense: current.sourceLicense,
          checkedAt: current.checkedAt,
          sourceExpiresAt: current.sourceExpiresAt,
          restrictionSummary: current.restrictionSummary,
          restrictionStartsAt: current.restrictionStartsAt,
          restrictionExpiresAt: current.restrictionExpiresAt,
        };

        const nextRevision = current.revision + 1;
        await client.query(
          `UPDATE unimovil.accessibility_resources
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

        const published = await this.loadAdminAccessibilityById(safeId, client);
        return {
          result: published,
          revision: nextRevision,
          changes: {
            status: { before: current.status, after: 'published' },
            certaintyStatus: {
              before: current.certaintyStatus,
              after: published.certaintyStatus,
            },
            publishedRevision: { before: null, after: nextRevision },
          },
        };
      },
    });
  }

  async deactivateAccessibilityResource(
    actor: AuthenticatedUser,
    resourceId: string,
    expectedRevision: number,
    reason: string,
  ): Promise<AdminAccessibilityResource> {
    const safeId = assertUuid(resourceId, 'recurso de accesibilidad');

    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'deactivate_accessibility_resource',
      entityType: 'accessibility_resource',
      entityId: safeId,
      operation: async (client) => {
        const lock = await client.query<{
          id: string;
          status: CatalogWorkflowStatus;
          revision: number;
        }>(
          `SELECT id, status, revision
           FROM unimovil.accessibility_resources
           WHERE id = $1
           FOR UPDATE`,
          [safeId],
        );
        const current = lock.rows[0];
        if (!current) {
          throw rejectedNotFound('No se ha encontrado el recurso de accesibilidad.');
        }
        if (current.status === 'deactivated') {
          throw new RejectedGovernanceActionError(
            'ALREADY_DEACTIVATED',
            new ConflictException('El recurso ya está desactivado.'),
            current.revision,
          );
        }
        if (current.revision !== expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'El recurso ha sido actualizado en otra sesión. Recarga antes de desactivar.',
            ),
            current.revision,
          );
        }

        const nextRevision = current.revision + 1;
        await client.query(
          `UPDATE unimovil.accessibility_resources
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

        const deactivated = await this.loadAdminAccessibilityById(safeId, client);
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

  private async loadAdminAccessibilityById(
    resourceId: string,
    client?: import('pg').PoolClient,
  ): Promise<AdminAccessibilityResource> {
    const sql = `${ADMIN_ACCESSIBILITY_SELECT} WHERE a.id = $1`;
    const result = client
      ? await client.query<AdminAccessibilityRow>(sql, [resourceId])
      : await this.database.runtimeQuery<AdminAccessibilityRow>(sql, [resourceId]);
    const row = result.rows[0];
    if (!row) {
      throw rejectedNotFound('No se ha encontrado el recurso de accesibilidad.');
    }
    return this.mapAdminRow(row);
  }

  private mapAdminRow(row: AdminAccessibilityRow): AdminAccessibilityResource {
    const checkedAt = toIsoTimestamp(row.checkedAt);
    const sourceExpiresAt = toOptionalIsoTimestamp(row.sourceExpiresAt);
    const restrictionExpiresAt = toOptionalIsoTimestamp(row.restrictionExpiresAt);
    const health = computeReviewHealth({
      kind: 'accessibility',
      checkedAt,
      sourceExpiresAt,
      certaintyStatus: row.certaintyStatus,
      restrictionExpiresAt,
      syncErrorMessage: row.syncErrorMessage,
    });

    return {
      id: row.id,
      publicId: row.publicId,
      placeId: row.placeId,
      placePublicId: row.placePublicId,
      placeName: row.placeName,
      resourceType: row.resourceType,
      title: row.title,
      affectedScope: row.affectedScope,
      operationalNote: row.operationalNote,
      coordinates: toOptionalCoordinates(row.latitude, row.longitude),
      certaintyStatus: row.certaintyStatus,
      effectiveCertaintyStatus: health.effectiveCertaintyStatus ?? row.certaintyStatus,
      sourceName: row.sourceName,
      sourceKind: row.sourceKind,
      evidenceReference: row.evidenceReference,
      sourceReference: row.sourceReference,
      sourceLicense: row.sourceLicense,
      checkedAt,
      sourceExpiresAt,
      restrictionSummary: row.restrictionSummary,
      restrictionStartsAt: toOptionalIsoTimestamp(row.restrictionStartsAt),
      restrictionExpiresAt,
      status: row.status,
      hasPendingChanges: row.hasPendingChanges,
      publishedSnapshot: row.publishedSnapshot,
      reviewDueAt: health.reviewDueAt ?? checkedAt,
      isOverdue: health.isOverdue,
      healthState: health.healthState,
      syncErrorMessage: row.syncErrorMessage,
      lastSyncErrorAt: toOptionalIsoTimestamp(row.lastSyncErrorAt),
      reviewedBy: row.reviewedBy,
      reviewedAt: toOptionalIsoTimestamp(row.reviewedAt),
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
