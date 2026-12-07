import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { PoolClient } from 'pg';
import {
  getNoticeEffectiveState,
  sortPublicNotices,
  validateNoticeRoutingImpact,
  validateNoticeValidityWindow,
  type AdminNoticeQueueQuery,
  type AdminNoticeSummary,
  type AuditAction,
  type AuditFieldChange,
  type AuditReasonCode,
  type CreateAdminNoticeInput,
  type NoticeCategory,
  type NoticeCoordinates,
  type NoticePriority,
  type NoticeStatus,
  type PublicNotice,
  type PublicNoticeQuery,
  type PublishAdminNoticeInput,
  type UpdateAdminNoticeInput,
  type WithdrawAdminNoticeInput,
} from '@unimovil/contracts';
import type { AuthenticatedUser } from '../auth/auth.service';
import { DatabaseService } from '../database/database.service';
import { IncidentAuditService } from '../incidents/incident-audit.service';
import { NotificationEventsService } from '../notifications/notification-events.service';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(value: string): string {
  if (!UUID_PATTERN.test(value)) {
    throw new BadRequestException('El identificador del aviso no es válido.');
  }
  return value;
}

function toIsoTimestamp(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function toOptionalIsoTimestamp(value: Date | string | null): string | null {
  return value === null ? null : toIsoTimestamp(value);
}

function toOptionalCoordinates(
  latitude: number | string | null,
  longitude: number | string | null,
): NoticeCoordinates | null {
  if (latitude === null || longitude === null) return null;
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
  return { latitude: lat, longitude: lng };
}

class RejectedNoticeActionError extends Error {
  constructor(
    readonly reasonCode: AuditReasonCode,
    readonly httpError: Error,
    readonly noticeRevision: number | null = null,
  ) {
    super(httpError.message);
  }
}

interface PublicNoticeRow {
  publicId: string;
  title: string;
  summary: string;
  body: string;
  category: NoticeCategory;
  priority: NoticePriority;
  affectedZone: string;
  placeId: string | null;
  transitLine: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  startsAt: Date | string;
  expiresAt: Date | string | null;
  updatedAt: Date | string;
  sourceName: string;
  isRestriction: boolean;
  affectsRouting: boolean;
  routeImpactNote: string | null;
}

interface AdminNoticeRow extends PublicNoticeRow {
  id: string;
  status: NoticeStatus;
  sourceReference: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  publishedBy: string | null;
  publishedAt: Date | string | null;
  withdrawnBy: string | null;
  withdrawnAt: Date | string | null;
  withdrawalReason: string | null;
  revision: number;
  createdAt: Date | string;
}

const ADMIN_NOTICE_SELECT = `SELECT id,
       public_id AS "publicId",
       title,
       summary,
       body,
       category,
       priority,
       status,
       affected_zone AS "affectedZone",
       place_id AS "placeId",
       transit_line AS "transitLine",
       CASE
         WHEN location IS NULL THEN NULL
         ELSE extensions.ST_Y(location::extensions.geometry)::double precision
       END AS latitude,
       CASE
         WHEN location IS NULL THEN NULL
         ELSE extensions.ST_X(location::extensions.geometry)::double precision
       END AS longitude,
       source_name AS "sourceName",
       source_reference AS "sourceReference",
       is_restriction AS "isRestriction",
       affects_routing AS "affectsRouting",
       route_impact_note AS "routeImpactNote",
       starts_at AS "startsAt",
       expires_at AS "expiresAt",
       created_by AS "createdBy",
       updated_by AS "updatedBy",
       published_by AS "publishedBy",
       published_at AS "publishedAt",
       withdrawn_by AS "withdrawnBy",
       withdrawn_at AS "withdrawnAt",
       withdrawal_reason AS "withdrawalReason",
       revision,
       created_at AS "createdAt",
       updated_at AS "updatedAt"
FROM unimovil.notices`;

function mapPublicNotice(row: PublicNoticeRow): PublicNotice {
  return {
    publicId: row.publicId,
    title: row.title,
    summary: row.summary,
    body: row.body,
    category: row.category,
    priority: row.priority,
    affectedZone: row.affectedZone,
    placeId: row.placeId,
    transitLine: row.transitLine,
    coordinates: toOptionalCoordinates(row.latitude, row.longitude),
    startsAt: toIsoTimestamp(row.startsAt),
    expiresAt: toOptionalIsoTimestamp(row.expiresAt),
    updatedAt: toIsoTimestamp(row.updatedAt),
    sourceName: row.sourceName,
    isRestriction: row.isRestriction,
    affectsRouting: row.affectsRouting,
    routeImpactNote: row.routeImpactNote,
  };
}

function mapAdminNotice(row: AdminNoticeRow): AdminNoticeSummary {
  const startsAt = toIsoTimestamp(row.startsAt);
  const expiresAt = toOptionalIsoTimestamp(row.expiresAt);
  return {
    id: row.id,
    publicId: row.publicId,
    title: row.title,
    summary: row.summary,
    body: row.body,
    category: row.category,
    priority: row.priority,
    status: row.status,
    effectiveState: getNoticeEffectiveState({
      status: row.status,
      startsAt,
      expiresAt,
    }),
    affectedZone: row.affectedZone,
    placeId: row.placeId,
    transitLine: row.transitLine,
    coordinates: toOptionalCoordinates(row.latitude, row.longitude),
    sourceName: row.sourceName,
    sourceReference: row.sourceReference,
    isRestriction: row.isRestriction,
    affectsRouting: row.affectsRouting,
    routeImpactNote: row.routeImpactNote,
    startsAt,
    expiresAt,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    publishedBy: row.publishedBy,
    publishedAt: toOptionalIsoTimestamp(row.publishedAt),
    withdrawnBy: row.withdrawnBy,
    withdrawnAt: toOptionalIsoTimestamp(row.withdrawnAt),
    withdrawalReason: row.withdrawalReason,
    revision: row.revision,
    createdAt: toIsoTimestamp(row.createdAt),
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

@Injectable()
export class NoticesService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(IncidentAuditService) private readonly audit: IncidentAuditService,
    @Optional()
    @Inject(NotificationEventsService)
    private readonly notificationEvents?: NotificationEventsService,
  ) {}

  async listPublic(
    query: PublicNoticeQuery = {},
  ): Promise<{ items: PublicNotice[]; fetchedAt: string }> {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (query.category) {
      values.push(query.category);
      conditions.push(`category = $${values.length}`);
    }
    if (query.isRestriction !== undefined) {
      values.push(query.isRestriction);
      conditions.push(`is_restriction = $${values.length}`);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await this.database.runtimeQuery<PublicNoticeRow>(
      `SELECT public_id AS "publicId",
              title,
              summary,
              body,
              category,
              priority,
              affected_zone AS "affectedZone",
              place_id AS "placeId",
              transit_line AS "transitLine",
              latitude,
              longitude,
              starts_at AS "startsAt",
              expires_at AS "expiresAt",
              updated_at AS "updatedAt",
              source_name AS "sourceName",
              is_restriction AS "isRestriction",
              affects_routing AS "affectsRouting",
              route_impact_note AS "routeImpactNote"
       FROM unimovil.public_notices
       ${whereClause}`,
      values,
    );

    const items = sortPublicNotices(result.rows.map(mapPublicNotice));
    return { items, fetchedAt: new Date().toISOString() };
  }

  async getPublicById(publicId: string): Promise<PublicNotice> {
    const trimmed = publicId.trim();
    if (!trimmed) {
      throw new NotFoundException('El aviso consultado no está disponible.');
    }
    const result = await this.database.runtimeQuery<PublicNoticeRow>(
      `SELECT public_id AS "publicId",
              title,
              summary,
              body,
              category,
              priority,
              affected_zone AS "affectedZone",
              place_id AS "placeId",
              transit_line AS "transitLine",
              latitude,
              longitude,
              starts_at AS "startsAt",
              expires_at AS "expiresAt",
              updated_at AS "updatedAt",
              source_name AS "sourceName",
              is_restriction AS "isRestriction",
              affects_routing AS "affectsRouting",
              route_impact_note AS "routeImpactNote"
       FROM unimovil.public_notices
       WHERE public_id = $1`,
      [trimmed],
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException(
        'El aviso consultado no está disponible o ha caducado.',
      );
    }
    return mapPublicNotice(row);
  }

  async listAdminNotices(query: AdminNoticeQueueQuery): Promise<{
    notices: AdminNoticeSummary[];
    page: number;
    limit: number;
    total: number;
  }> {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (query.status) {
      values.push(query.status);
      conditions.push(`status = $${values.length}`);
    }
    if (query.category) {
      values.push(query.category);
      conditions.push(`category = $${values.length}`);
    }
    if (query.priority) {
      values.push(query.priority);
      conditions.push(`priority = $${values.length}`);
    }
    if (query.isRestriction !== undefined) {
      values.push(query.isRestriction === 'true');
      conditions.push(`is_restriction = $${values.length}`);
    }
    if (query.effectiveState) {
      switch (query.effectiveState) {
        case 'draft':
          conditions.push(`status = 'draft'`);
          break;
        case 'withdrawn':
          conditions.push(`status = 'withdrawn'`);
          break;
        case 'scheduled':
          conditions.push(`status = 'published' AND starts_at > now()`);
          break;
        case 'active':
          conditions.push(
            `status = 'published' AND starts_at <= now() AND (expires_at IS NULL OR expires_at > now())`,
          );
          break;
        case 'expired':
          conditions.push(
            `status = 'published' AND expires_at IS NOT NULL AND expires_at <= now()`,
          );
          break;
      }
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (query.page - 1) * query.limit;

    const countResult = await this.database.runtimeQuery<{ total: number }>(
      `SELECT count(*)::integer AS total FROM unimovil.notices ${whereClause}`,
      values,
    );
    const total = countResult.rows[0]?.total ?? 0;

    const listResult = await this.database.runtimeQuery<AdminNoticeRow>(
      `${ADMIN_NOTICE_SELECT}
       ${whereClause}
       ORDER BY
         CASE priority WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END DESC,
         updated_at DESC,
         created_at DESC
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.limit, offset],
    );

    return {
      notices: listResult.rows.map(mapAdminNotice),
      page: query.page,
      limit: query.limit,
      total,
    };
  }

  async getAdminNoticeDetail(
    noticeId: string,
    client?: PoolClient,
  ): Promise<AdminNoticeSummary> {
    assertUuid(noticeId);
    const sql = `${ADMIN_NOTICE_SELECT} WHERE id = $1`;
    const result = client
      ? await client.query<AdminNoticeRow>(sql, [noticeId])
      : await this.database.runtimeQuery<AdminNoticeRow>(sql, [noticeId]);
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('No existe el aviso solicitado.');
    }
    return mapAdminNotice(row);
  }

  async createNotice(
    actor: AuthenticatedUser,
    input: CreateAdminNoticeInput,
  ): Promise<AdminNoticeSummary> {
    const publicId = `notice-${randomBytes(6).toString('hex')}`;
    return this.database.withServerTransaction(async (client) => {
      const hasCoordinates =
        input.coordinates !== undefined && input.coordinates !== null;
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO unimovil.notices (
           public_id, title, summary, body, category, priority, status,
           affected_zone, place_id, transit_line, location,
           source_name, source_reference, is_restriction, affects_routing, route_impact_note,
           starts_at, expires_at, created_by, updated_by
         ) VALUES (
           $1, $2, $3, $4, $5, $6, 'draft',
           $7, $8, $9,
           CASE
             WHEN $10::double precision IS NULL OR $11::double precision IS NULL THEN NULL::extensions.geography
             ELSE extensions.ST_SetSRID(extensions.ST_MakePoint($11::double precision, $10::double precision), 4326)::extensions.geography
           END,
           $12, $13, $14, $15, $16,
           $17::timestamptz, $18::timestamptz, $19, $19
         )
         RETURNING id`,
        [
          publicId,
          input.title,
          input.summary,
          input.body,
          input.category,
          input.priority,
          input.affectedZone,
          input.placeId ?? null,
          input.transitLine ?? null,
          hasCoordinates ? input.coordinates!.latitude : null,
          hasCoordinates ? input.coordinates!.longitude : null,
          input.sourceName,
          input.sourceReference ?? null,
          input.isRestriction,
          input.affectsRouting,
          input.routeImpactNote ?? null,
          input.startsAt,
          input.expiresAt ?? null,
          actor.id,
        ],
      );

      const createdId = inserted.rows[0]?.id;
      if (!createdId) {
        throw new Error('No se pudo obtener el identificador del aviso creado.');
      }
      await this.audit.recordEvent(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'create_notice',
          outcome: 'success',
          entityType: 'notice',
          entityId: createdId,
          incidentRevision: 1,
          changes: {
            status: { before: null, after: 'draft' },
            category: { before: null, after: input.category },
            priority: { before: null, after: input.priority },
            isRestriction: { before: null, after: input.isRestriction },
            affectsRouting: { before: null, after: input.affectsRouting },
          },
        },
        client,
      );

      return this.getAdminNoticeDetail(createdId, client);
    });
  }

  async updateNotice(
    actor: AuthenticatedUser,
    noticeId: string,
    input: UpdateAdminNoticeInput,
  ): Promise<AdminNoticeSummary> {
    assertUuid(noticeId);
    return this.executeAuditedMutation(
      actor,
      'update_notice',
      noticeId,
      async (client, existing) => {
        if (existing.status === 'withdrawn') {
          throw new RejectedNoticeActionError(
            'ALREADY_WITHDRAWN',
            new ConflictException(
              'Un aviso retirado conserva trazabilidad de solo lectura y no puede modificarse.',
            ),
            existing.revision,
          );
        }

        const nextTitle = input.title ?? existing.title;
        const nextSummary = input.summary ?? existing.summary;
        const nextBody = input.body ?? existing.body;
        const nextCategory = input.category ?? existing.category;
        const nextPriority = input.priority ?? existing.priority;
        const nextZone = input.affectedZone ?? existing.affectedZone;
        const nextPlaceId =
          input.placeId === undefined ? existing.placeId : input.placeId;
        const nextTransitLine =
          input.transitLine === undefined ? existing.transitLine : input.transitLine;
        const nextCoordinates =
          input.coordinates === undefined
            ? (existing.coordinates ?? null)
            : input.coordinates;
        const nextSourceName = input.sourceName ?? existing.sourceName;
        const nextSourceReference =
          input.sourceReference === undefined
            ? existing.sourceReference
            : input.sourceReference;
        const nextIsRestriction =
          input.isRestriction === undefined
            ? existing.isRestriction
            : input.isRestriction;
        const nextAffectsRouting =
          input.affectsRouting === undefined
            ? existing.affectsRouting
            : input.affectsRouting;
        const nextRouteImpactNote =
          input.routeImpactNote === undefined
            ? (existing.routeImpactNote ?? null)
            : input.routeImpactNote;
        const nextStartsAt = input.startsAt ?? existing.startsAt;
        const nextExpiresAt =
          input.expiresAt === undefined ? existing.expiresAt : input.expiresAt;

        this.assertValidWindowAndRouting(
          {
            startsAt: nextStartsAt,
            expiresAt: nextExpiresAt,
            isRestriction: nextIsRestriction,
            affectsRouting: nextAffectsRouting,
            placeId: nextPlaceId,
            coordinates: nextCoordinates,
            routeImpactNote: nextRouteImpactNote,
          },
          existing.revision,
        );

        const nextRevision = existing.revision + 1;
        await client.query(
          `UPDATE unimovil.notices
           SET title = $1,
               summary = $2,
               body = $3,
               category = $4,
               priority = $5,
               affected_zone = $6,
               place_id = $7,
               transit_line = $8,
               location = CASE
                 WHEN $9::double precision IS NULL OR $10::double precision IS NULL THEN NULL::extensions.geography
                 ELSE extensions.ST_SetSRID(extensions.ST_MakePoint($10::double precision, $9::double precision), 4326)::extensions.geography
               END,
               source_name = $11,
               source_reference = $12,
               is_restriction = $13,
               affects_routing = $14,
               route_impact_note = $15,
               starts_at = $16::timestamptz,
               expires_at = $17::timestamptz,
               updated_by = $18,
               revision = $19,
               updated_at = now()
           WHERE id = $20`,
          [
            nextTitle,
            nextSummary,
            nextBody,
            nextCategory,
            nextPriority,
            nextZone,
            nextPlaceId,
            nextTransitLine,
            nextCoordinates ? nextCoordinates.latitude : null,
            nextCoordinates ? nextCoordinates.longitude : null,
            nextSourceName,
            nextSourceReference,
            nextIsRestriction,
            nextAffectsRouting,
            nextRouteImpactNote,
            nextStartsAt,
            nextExpiresAt,
            actor.id,
            nextRevision,
            existing.id,
          ],
        );

        const changes: Record<string, AuditFieldChange> = {};
        if (
          nextTitle !== existing.title ||
          nextSummary !== existing.summary ||
          nextBody !== existing.body
        ) {
          changes.contentChanged = { before: false, after: true };
        }
        if (
          nextPlaceId !== (existing.placeId ?? null) ||
          nextTransitLine !== (existing.transitLine ?? null) ||
          nextCoordinates?.latitude !== existing.coordinates?.latitude ||
          nextCoordinates?.longitude !== existing.coordinates?.longitude
        ) {
          changes.locationChanged = { before: false, after: true };
        }
        if (nextSourceReference !== (existing.sourceReference ?? null)) {
          changes.sourceReferenceChanged = { before: false, after: true };
        }
        if (nextRouteImpactNote !== (existing.routeImpactNote ?? null)) {
          changes.routeImpactChanged = { before: false, after: true };
        }
        if (nextCategory !== existing.category) {
          changes.category = { before: existing.category, after: nextCategory };
        }
        if (nextPriority !== existing.priority) {
          changes.priority = { before: existing.priority, after: nextPriority };
        }
        if (nextZone !== existing.affectedZone) {
          changes.affectedZone = { before: existing.affectedZone, after: nextZone };
        }
        if (nextSourceName !== existing.sourceName) {
          changes.sourceName = { before: existing.sourceName, after: nextSourceName };
        }
        if (nextIsRestriction !== existing.isRestriction) {
          changes.isRestriction = {
            before: existing.isRestriction,
            after: nextIsRestriction,
          };
        }
        if (nextAffectsRouting !== existing.affectsRouting) {
          changes.affectsRouting = {
            before: existing.affectsRouting,
            after: nextAffectsRouting,
          };
        }
        if (nextStartsAt !== existing.startsAt) {
          changes.startsAt = { before: existing.startsAt, after: nextStartsAt };
        }
        if (nextExpiresAt !== existing.expiresAt) {
          changes.expiresAt = { before: existing.expiresAt, after: nextExpiresAt };
        }

        await this.audit.recordEvent(
          {
            actorId: actor.id,
            actorRole: actor.role,
            action: 'update_notice',
            outcome: 'success',
            entityType: 'notice',
            entityId: existing.id,
            incidentRevision: nextRevision,
            changes,
          },
          client,
        );

        if (existing.status === 'published') {
          await this.notificationEvents?.emitNoticePublishedEvents(
            {
              id: existing.id,
              publicId: existing.publicId,
              title: nextTitle,
              summary: nextSummary,
              affectedZone: nextZone,
              placeId: nextPlaceId,
              transitLine: nextTransitLine,
              startsAt: nextStartsAt,
              expiresAt: nextExpiresAt,
              revision: nextRevision,
            },
            { client },
          );
        }
      },
      input.expectedRevision,
    );
  }

  async publishNotice(
    actor: AuthenticatedUser,
    noticeId: string,
    input: PublishAdminNoticeInput,
  ): Promise<AdminNoticeSummary> {
    assertUuid(noticeId);
    return this.executeAuditedMutation(
      actor,
      'publish_notice',
      noticeId,
      async (client, existing) => {
        if (existing.status === 'withdrawn') {
          throw new RejectedNoticeActionError(
            'ALREADY_WITHDRAWN',
            new ConflictException('Un aviso retirado no puede volver a publicarse.'),
            existing.revision,
          );
        }

        const nextStartsAt = input.startsAt ?? existing.startsAt;
        const nextExpiresAt =
          input.expiresAt === undefined ? existing.expiresAt : input.expiresAt;

        this.assertValidWindowAndRouting(
          {
            startsAt: nextStartsAt,
            expiresAt: nextExpiresAt,
            isRestriction: existing.isRestriction,
            affectsRouting: existing.affectsRouting,
            placeId: existing.placeId,
            coordinates: existing.coordinates,
            routeImpactNote: existing.routeImpactNote,
          },
          existing.revision,
        );

        const nextRevision = existing.revision + 1;
        await client.query(
          `UPDATE unimovil.notices
           SET status = 'published',
               starts_at = $1::timestamptz,
               expires_at = $2::timestamptz,
               published_by = $3,
               published_at = COALESCE(published_at, now()),
               updated_by = $3,
               revision = $4,
               updated_at = now()
           WHERE id = $5`,
          [nextStartsAt, nextExpiresAt, actor.id, nextRevision, existing.id],
        );

        await this.audit.recordEvent(
          {
            actorId: actor.id,
            actorRole: actor.role,
            action: 'publish_notice',
            outcome: 'success',
            entityType: 'notice',
            entityId: existing.id,
            incidentRevision: nextRevision,
            changes: {
              status: { before: existing.status, after: 'published' },
              startsAt: { before: existing.startsAt, after: nextStartsAt },
              expiresAt: { before: existing.expiresAt, after: nextExpiresAt },
            },
          },
          client,
        );

        await this.notificationEvents?.emitNoticePublishedEvents(
          {
            id: existing.id,
            publicId: existing.publicId,
            title: existing.title,
            summary: existing.summary,
            affectedZone: existing.affectedZone,
            placeId: existing.placeId ?? null,
            transitLine: existing.transitLine ?? null,
            startsAt: nextStartsAt,
            expiresAt: nextExpiresAt,
            revision: nextRevision,
          },
          { client },
        );
      },
      input.expectedRevision,
    );
  }

  async withdrawNotice(
    actor: AuthenticatedUser,
    noticeId: string,
    input: WithdrawAdminNoticeInput,
  ): Promise<AdminNoticeSummary> {
    assertUuid(noticeId);
    return this.executeAuditedMutation(
      actor,
      'withdraw_notice',
      noticeId,
      async (client, existing) => {
        if (existing.status === 'withdrawn') {
          throw new RejectedNoticeActionError(
            'ALREADY_WITHDRAWN',
            new ConflictException('El aviso ya estaba retirado.'),
            existing.revision,
          );
        }

        const nextRevision = existing.revision + 1;
        await client.query(
          `UPDATE unimovil.notices
           SET status = 'withdrawn',
               withdrawn_by = $1,
               withdrawn_at = now(),
               withdrawal_reason = $2,
               updated_by = $1,
               revision = $3,
               updated_at = now()
           WHERE id = $4`,
          [actor.id, input.reason, nextRevision, existing.id],
        );

        await this.audit.recordEvent(
          {
            actorId: actor.id,
            actorRole: actor.role,
            action: 'withdraw_notice',
            outcome: 'success',
            entityType: 'notice',
            entityId: existing.id,
            incidentRevision: nextRevision,
            changes: {
              status: { before: existing.status, after: 'withdrawn' },
            },
          },
          client,
        );
      },
      input.expectedRevision,
    );
  }

  private assertValidWindowAndRouting(
    candidate: {
      startsAt: string;
      expiresAt: string | null;
      isRestriction: boolean;
      affectsRouting: boolean;
      placeId?: string | null;
      coordinates?: NoticeCoordinates | null;
      routeImpactNote?: string | null;
    },
    revision: number,
  ): void {
    const windowCheck = validateNoticeValidityWindow(
      candidate.startsAt,
      candidate.expiresAt,
    );
    if (!windowCheck.ok) {
      throw new RejectedNoticeActionError(
        'INVALID_VALIDITY_WINDOW',
        new BadRequestException(windowCheck.message),
        revision,
      );
    }
    const routingCheck = validateNoticeRoutingImpact(candidate);
    if (!routingCheck.ok) {
      throw new RejectedNoticeActionError(
        'INVALID_ROUTING_IMPACT',
        new BadRequestException(routingCheck.message),
        revision,
      );
    }
  }

  private async executeAuditedMutation(
    actor: AuthenticatedUser,
    action: AuditAction,
    noticeId: string,
    expectedRevisionOrCallback:
      ((client: PoolClient, existing: AdminNoticeSummary) => Promise<void>) | undefined,
    expectedRevision: number,
  ): Promise<AdminNoticeSummary> {
    try {
      return await this.database.withServerTransaction(async (client) => {
        const locked = await client.query<AdminNoticeRow>(
          `${ADMIN_NOTICE_SELECT} WHERE id = $1 FOR UPDATE`,
          [noticeId],
        );
        const row = locked.rows[0];
        if (!row) {
          throw new RejectedNoticeActionError(
            'NOT_FOUND',
            new NotFoundException('No existe el aviso solicitado.'),
          );
        }
        const existing = mapAdminNotice(row);
        if (existing.revision !== expectedRevision) {
          throw new RejectedNoticeActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'El aviso fue actualizado por otra sesión. Recarga el detalle antes de guardar.',
            ),
            existing.revision,
          );
        }

        if (expectedRevisionOrCallback) {
          await expectedRevisionOrCallback(client, existing);
        }
        return this.getAdminNoticeDetail(existing.id, client);
      });
    } catch (error) {
      if (error instanceof RejectedNoticeActionError) {
        await this.audit.recordRejectedAttempt({
          actorId: actor.id,
          actorRole: actor.role,
          action,
          reasonCode: error.reasonCode,
          entityType: 'notice',
          entityId: noticeId,
          incidentRevision: error.noticeRevision,
        });
        throw error.httpError;
      }
      throw error;
    }
  }
}
