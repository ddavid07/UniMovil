import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import {
  EMT_GTFS_DATASET_URL,
  EMT_GTFS_LICENSE_NAME,
  EMT_GTFS_LICENSE_URL,
  EMT_GTFS_SOURCE_NAME,
  evaluateGtfsServiceValidity,
  parseGtfsTimeSeconds,
  type AdminTransitEntitiesQuery,
  type AdminTransitLine,
  type AdminTransitStop,
  type CreateManualTransitLineInput,
  type CreateManualTransitStopInput,
  type GtfsValidationIssue,
  type ManualTransitPatternInput,
  type ManualTransitQualityStatus,
  type RecordTransitSourceCheckInput,
  type SetTransitLocalStatusInput,
  type TransitImportRunStatus,
  type TransitSourceHealthSummary,
  type TransitSourceKind,
  type UpdateManualTransitLineInput,
  type UpdateManualTransitStopInput,
} from '@unimovil/contracts';
import type { AuthenticatedUser } from '../auth/auth.service';
import {
  assertUuid,
  RejectedGovernanceActionError,
  rejectedNotFound,
  runAuditedMutation,
  toIsoTimestamp,
  toOptionalCoordinates,
  toOptionalIsoTimestamp,
} from '../catalog/catalog-helpers';
import { DatabaseService } from '../database/database.service';
import { IncidentAuditService } from '../incidents/incident-audit.service';

interface AdminStopRow {
  id: string;
  externalStopId: string;
  sourceKind: TransitSourceKind;
  name: string;
  reference: string;
  latitude: number | string;
  longitude: number | string;
  sourceUrl: string | null;
  manualQualityStatus: ManualTransitQualityStatus | null;
  localDeactivated: boolean;
  localDeactivationReason: string | null;
  localDeactivatedAt: Date | string | null;
  sourceMissingInLatestSnapshot: boolean;
  revision: number;
  updatedAt: Date | string;
}

interface StoredLinePattern {
  id: string;
  directionId: string;
  headsign: string;
  stopIds: string[];
  shapeDistances?: (number | null)[];
  shapes?: [number, number][][];
  trips: Array<{
    serviceId: string;
    arrivals: number[];
    departures: number[];
  }>;
}

interface StoredServiceDef {
  id: string;
  startDate: string;
  endDate: string;
  weekdays: [boolean, boolean, boolean, boolean, boolean, boolean, boolean];
}

interface AdminLineRow {
  id: string;
  externalLineId: string;
  sourceKind: TransitSourceKind;
  reference: string;
  name: string;
  color: string;
  textColor: string;
  sourceUrl: string | null;
  patterns: StoredLinePattern[] | null;
  services: StoredServiceDef[] | null;
  manualQualityStatus: ManualTransitQualityStatus | null;
  localDeactivated: boolean;
  localDeactivationReason: string | null;
  localDeactivatedAt: Date | string | null;
  sourceMissingInLatestSnapshot: boolean;
  revision: number;
  updatedAt: Date | string;
}

interface ActiveSnapshotRow {
  singletonKey: string;
  activeImportRunId: string | null;
  archiveSha256: string | null;
  sourceName: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  providerUpdatedAt: Date | string | null;
  lastImportedAt: Date | string | null;
  lastCheckedAt: Date | string | null;
  declaredServiceStart: Date | string | null;
  declaredServiceEnd: Date | string | null;
  revision: number;
}

interface LatestImportAttemptRow {
  id: string;
  status: TransitImportRunStatus;
  createdAt: Date | string;
  issues: GtfsValidationIssue[] | null;
}

interface HealthCountsRow {
  manualStops: number;
  gtfsStops: number;
  manualLines: number;
  gtfsLines: number;
  locallyDeactivatedStops: number;
  locallyDeactivatedLines: number;
}

function toOptionalIsoDateString(
  value: Date | string | null | undefined,
): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString().slice(0, 10);
}

function secondsToGtfsTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function compactOrIsoToIsoDate(value: string): string {
  if (/^\d{8}$/.test(value)) {
    return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
  }
  return value.slice(0, 10);
}

function isoToCompactDate(value: string): string {
  return value.replace(/-/g, '');
}

function serializeManualPatternsForStorage(
  patterns: readonly ManualTransitPatternInput[],
): {
  patternsJson: StoredLinePattern[];
  servicesJson: StoredServiceDef[];
} {
  const servicesMap = new Map<string, StoredServiceDef>();
  const patternsJson: StoredLinePattern[] = patterns.map((pattern) => {
    servicesMap.set(pattern.serviceId, {
      id: pattern.serviceId,
      startDate: isoToCompactDate(pattern.startDate),
      endDate: isoToCompactDate(pattern.endDate),
      weekdays: [...pattern.weekdays] as StoredServiceDef['weekdays'],
    });
    const trips = pattern.departures.map((dep) => {
      const baseSec = parseGtfsTimeSeconds(dep) ?? 0;
      const arrivals = pattern.stopIds.map((_, stopIndex) => baseSec + stopIndex * 60);
      return {
        serviceId: pattern.serviceId,
        arrivals,
        departures: arrivals,
      };
    });
    return {
      id: pattern.id,
      directionId: pattern.directionId,
      headsign: pattern.headsign,
      stopIds: [...pattern.stopIds],
      shapeDistances: pattern.stopIds.map(() => null),
      shapes: [],
      trips,
    };
  });
  return { patternsJson, servicesJson: [...servicesMap.values()] };
}

function mapStopRow(row: AdminStopRow): AdminTransitStop {
  return {
    id: row.id,
    externalStopId: row.externalStopId,
    sourceKind: row.sourceKind,
    name: row.name,
    reference: row.reference,
    coordinates: toOptionalCoordinates(row.latitude, row.longitude) ?? {
      latitude: 0,
      longitude: 0,
    },
    sourceUrl: row.sourceUrl,
    manualQualityStatus: row.manualQualityStatus,
    localDeactivated: row.localDeactivated,
    localDeactivationReason: row.localDeactivationReason,
    localDeactivatedAt: toOptionalIsoTimestamp(row.localDeactivatedAt),
    sourceMissingInLatestSnapshot: row.sourceMissingInLatestSnapshot,
    isEffectivelyActive: !row.localDeactivated && !row.sourceMissingInLatestSnapshot,
    revision: row.revision,
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

function mapLineRow(row: AdminLineRow): AdminTransitLine {
  const storedPatterns = Array.isArray(row.patterns) ? row.patterns : [];
  const storedServices = new Map(
    (Array.isArray(row.services) ? row.services : []).map((svc) => [svc.id, svc]),
  );
  const stopSet = new Set<string>();
  let tripsCount = 0;

  const patterns: ManualTransitPatternInput[] = storedPatterns.map((pattern) => {
    for (const stopId of pattern.stopIds ?? []) stopSet.add(stopId);
    const trips = pattern.trips ?? [];
    tripsCount += trips.length;
    const firstServiceId = trips[0]?.serviceId ?? 'manual-default';
    const serviceDef = storedServices.get(firstServiceId);
    return {
      id: pattern.id,
      directionId: pattern.directionId,
      headsign: pattern.headsign,
      stopIds: [...(pattern.stopIds ?? [])],
      departures: trips.map((trip) => secondsToGtfsTime(trip.departures[0] ?? 0)),
      serviceId: firstServiceId,
      startDate: serviceDef
        ? compactOrIsoToIsoDate(serviceDef.startDate)
        : '2026-01-01',
      endDate: serviceDef ? compactOrIsoToIsoDate(serviceDef.endDate) : '2026-12-31',
      weekdays: serviceDef?.weekdays ?? [true, true, true, true, true, false, false],
    };
  });

  return {
    id: row.id,
    externalLineId: row.externalLineId,
    sourceKind: row.sourceKind,
    reference: row.reference,
    name: row.name,
    color: row.color,
    textColor: row.textColor,
    sourceUrl: row.sourceUrl,
    manualQualityStatus: row.manualQualityStatus,
    localDeactivated: row.localDeactivated,
    localDeactivationReason: row.localDeactivationReason,
    localDeactivatedAt: toOptionalIsoTimestamp(row.localDeactivatedAt),
    sourceMissingInLatestSnapshot: row.sourceMissingInLatestSnapshot,
    isEffectivelyActive: !row.localDeactivated && !row.sourceMissingInLatestSnapshot,
    stopIds: [...stopSet],
    patternsCount: storedPatterns.length,
    tripsCount,
    patterns,
    revision: row.revision,
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

@Injectable()
export class TransitManagementService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(IncidentAuditService) private readonly audit: IncidentAuditService,
  ) {}

  async getPublicTransitDataset() {
    const [snapshotRes, stopsRes, linesRes] = await Promise.all([
      this.database.runtimeQuery<ActiveSnapshotRow>(
        `SELECT singleton_key AS "singletonKey",
                active_import_run_id AS "activeImportRunId",
                archive_sha256 AS "archiveSha256",
                source_name AS "sourceName",
                source_url AS "sourceUrl",
                license,
                license_url AS "licenseUrl",
                provider_updated_at AS "providerUpdatedAt",
                last_imported_at AS "lastImportedAt",
                last_checked_at AS "lastCheckedAt",
                declared_service_start AS "declaredServiceStart",
                declared_service_end AS "declaredServiceEnd",
                revision
         FROM unimovil.transit_active_snapshot
         WHERE singleton_key = 'emt_gtfs'`,
      ),
      this.database.runtimeQuery<{
        id: string;
        sourceKind: TransitSourceKind;
        name: string;
        reference: string;
        latitude: number;
        longitude: number;
        sourceUrl: string | null;
        manualQualityStatus: ManualTransitQualityStatus | null;
      }>(
        `SELECT id,
                source_kind AS "sourceKind",
                name,
                reference,
                latitude,
                longitude,
                source_url AS "sourceUrl",
                manual_quality_status AS "manualQualityStatus"
         FROM unimovil.public_transit_stops
         ORDER BY reference ASC, id ASC`,
      ),
      this.database.runtimeQuery<{
        id: string;
        sourceKind: TransitSourceKind;
        reference: string;
        name: string;
        color: string;
        textColor: string;
        sourceUrl: string | null;
        patterns: StoredLinePattern[];
        services: StoredServiceDef[];
        serviceExceptions: Array<{ serviceId: string; date: string; active: boolean }>;
        manualQualityStatus: ManualTransitQualityStatus | null;
      }>(
        `SELECT id,
                source_kind AS "sourceKind",
                reference,
                name,
                color,
                text_color AS "textColor",
                source_url AS "sourceUrl",
                patterns,
                services,
                service_exceptions AS "serviceExceptions",
                manual_quality_status AS "manualQualityStatus"
         FROM unimovil.public_transit_lines
         ORDER BY reference ASC, id ASC`,
      ),
    ]);

    const snapshot = snapshotRes.rows[0];
    const declaredServiceStart = toOptionalIsoDateString(
      snapshot?.declaredServiceStart,
    );
    const declaredServiceEnd = toOptionalIsoDateString(snapshot?.declaredServiceEnd);
    const validityState = evaluateGtfsServiceValidity(
      declaredServiceStart,
      declaredServiceEnd,
    );

    const servicesMap = new Map<string, StoredServiceDef>();
    const exceptionsMap = new Map<
      string,
      { serviceId: string; date: string; active: boolean }
    >();
    const stopsById = new Set(stopsRes.rows.map((stop) => stop.id));

    const lines = linesRes.rows.flatMap((line) => {
      const lineStops = new Set<string>();
      const patterns = (line.patterns ?? []).flatMap((pattern) => {
        const rawStopIds = pattern.stopIds ?? [];
        const keptIndices: number[] = [];
        const activeStopIds: string[] = [];
        rawStopIds.forEach((id, idx) => {
          if (stopsById.has(id)) {
            keptIndices.push(idx);
            activeStopIds.push(id);
            lineStops.add(id);
          }
        });
        if (activeStopIds.length === 0) {
          return [];
        }
        const rawShapeDistances = pattern.shapeDistances ?? [];
        const shapeDistances = keptIndices.map((idx) => rawShapeDistances[idx] ?? null);
        const trips = (pattern.trips ?? []).map((trip) => ({
          ...trip,
          arrivals: keptIndices.map((idx) => trip.arrivals[idx] ?? 0),
          departures: keptIndices.map((idx) => trip.departures[idx] ?? 0),
        }));
        return [
          {
            ...pattern,
            stopIds: activeStopIds,
            shapeDistances,
            trips,
          },
        ];
      });
      if (patterns.length === 0) {
        return [];
      }
      for (const svc of line.services ?? []) servicesMap.set(svc.id, svc);
      for (const exc of line.serviceExceptions ?? []) {
        exceptionsMap.set(`${exc.serviceId}:${exc.date}`, exc);
      }
      return [
        {
          id: line.id,
          sourceKind: line.sourceKind,
          reference: line.reference,
          name: line.name,
          url: line.sourceUrl ?? '',
          color: line.color,
          textColor: line.textColor,
          manualQualityStatus: line.manualQualityStatus,
          stopIds: [...lineStops],
          patterns,
        },
      ];
    });

    return {
      source: {
        name: snapshot?.sourceName ?? EMT_GTFS_SOURCE_NAME,
        datasetUrl: snapshot?.sourceUrl ?? EMT_GTFS_DATASET_URL,
        license: snapshot?.license ?? EMT_GTFS_LICENSE_NAME,
        licenseUrl: snapshot?.licenseUrl ?? EMT_GTFS_LICENSE_URL,
        checkedAt: toOptionalIsoTimestamp(snapshot?.lastCheckedAt ?? null),
        updatedAt: toOptionalIsoTimestamp(snapshot?.providerUpdatedAt ?? null),
        lastImportedAt: toOptionalIsoTimestamp(snapshot?.lastImportedAt ?? null),
        declaredServiceStart,
        declaredServiceEnd,
        validityState,
        timeZone: 'Europe/Madrid',
        archiveSha256: snapshot?.archiveSha256 ?? null,
        schedulesAreRealtime: false as const,
      },
      services: [...servicesMap.values()],
      serviceExceptions: [...exceptionsMap.values()],
      lines,
      stops: stopsRes.rows.map((stop) => ({
        id: stop.id,
        sourceKind: stop.sourceKind,
        name: stop.name,
        reference: stop.reference,
        coordinates: {
          latitude: Number(stop.latitude),
          longitude: Number(stop.longitude),
        },
        url: stop.sourceUrl ?? '',
        manualQualityStatus: stop.manualQualityStatus,
      })),
    };
  }

  async getSourceHealth(): Promise<TransitSourceHealthSummary> {
    const [snapshotRes, attemptRes, countsRes] = await Promise.all([
      this.database.runtimeQuery<ActiveSnapshotRow>(
        `SELECT singleton_key AS "singletonKey",
                active_import_run_id AS "activeImportRunId",
                archive_sha256 AS "archiveSha256",
                source_name AS "sourceName",
                source_url AS "sourceUrl",
                license,
                license_url AS "licenseUrl",
                provider_updated_at AS "providerUpdatedAt",
                last_imported_at AS "lastImportedAt",
                last_checked_at AS "lastCheckedAt",
                declared_service_start AS "declaredServiceStart",
                declared_service_end AS "declaredServiceEnd",
                revision
         FROM unimovil.transit_active_snapshot
         WHERE singleton_key = 'emt_gtfs'`,
      ),
      this.database.runtimeQuery<LatestImportAttemptRow>(
        `SELECT id,
                status,
                created_at AS "createdAt",
                issues
         FROM unimovil.transit_import_runs
         ORDER BY created_at DESC
         LIMIT 1`,
      ),
      this.database.runtimeQuery<HealthCountsRow>(
        `SELECT (SELECT count(*)::integer FROM unimovil.transit_stops WHERE source_kind = 'manual') AS "manualStops",
                (SELECT count(*)::integer FROM unimovil.transit_stops WHERE source_kind = 'gtfs_emt' AND source_missing_in_latest_snapshot = false) AS "gtfsStops",
                (SELECT count(*)::integer FROM unimovil.transit_lines WHERE source_kind = 'manual') AS "manualLines",
                (SELECT count(*)::integer FROM unimovil.transit_lines WHERE source_kind = 'gtfs_emt' AND source_missing_in_latest_snapshot = false) AS "gtfsLines",
                (SELECT count(*)::integer FROM unimovil.transit_stops WHERE local_deactivated = true) AS "locallyDeactivatedStops",
                (SELECT count(*)::integer FROM unimovil.transit_lines WHERE local_deactivated = true) AS "locallyDeactivatedLines"`,
      ),
    ]);

    const snapshot = snapshotRes.rows[0];
    const latestAttempt = attemptRes.rows[0];
    const counts = countsRes.rows[0] ?? {
      manualStops: 0,
      gtfsStops: 0,
      manualLines: 0,
      gtfsLines: 0,
      locallyDeactivatedStops: 0,
      locallyDeactivatedLines: 0,
    };

    const declaredServiceStart = toOptionalIsoDateString(
      snapshot?.declaredServiceStart,
    );
    const declaredServiceEnd = toOptionalIsoDateString(snapshot?.declaredServiceEnd);
    const validityState = evaluateGtfsServiceValidity(
      declaredServiceStart,
      declaredServiceEnd,
    );
    const latestFailed =
      latestAttempt?.status === 'preview_blocked' || latestAttempt?.status === 'failed';

    return {
      datasetKey: 'emt_gtfs',
      sourceName: snapshot?.sourceName ?? EMT_GTFS_SOURCE_NAME,
      sourceUrl: snapshot?.sourceUrl ?? EMT_GTFS_DATASET_URL,
      license: snapshot?.license ?? EMT_GTFS_LICENSE_NAME,
      licenseUrl: snapshot?.licenseUrl ?? EMT_GTFS_LICENSE_URL,
      activeSnapshotId: snapshot?.activeImportRunId ?? null,
      activeSnapshotSha256: snapshot?.archiveSha256 ?? null,
      activeSnapshotRevision: snapshot?.revision ?? 0,
      providerUpdatedAt: toOptionalIsoTimestamp(snapshot?.providerUpdatedAt ?? null),
      lastImportedAt: toOptionalIsoTimestamp(snapshot?.lastImportedAt ?? null),
      lastCheckedAt: toOptionalIsoTimestamp(snapshot?.lastCheckedAt ?? null),
      declaredServiceStart,
      declaredServiceEnd,
      validityState,
      hasPendingRetry: latestFailed,
      lastAttemptId: latestAttempt?.id ?? null,
      lastAttemptStatus: latestAttempt?.status ?? null,
      lastAttemptAt: toOptionalIsoTimestamp(latestAttempt?.createdAt ?? null),
      lastBlockingIssues: latestFailed
        ? (latestAttempt?.issues ?? []).filter((issue) => issue.severity === 'blocking')
        : [],
      counts,
    };
  }

  async recordSourceCheck(
    actor: AuthenticatedUser,
    input: RecordTransitSourceCheckInput,
  ): Promise<TransitSourceHealthSummary> {
    await runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'check_transit_source_health',
      entityType: 'transit_import',
      entityId: 'emt_gtfs',
      operation: async (client) => {
        const current = await client.query<{
          revision: number;
          providerUpdatedAt: Date | string | null;
        }>(
          `SELECT revision, provider_updated_at AS "providerUpdatedAt"
           FROM unimovil.transit_active_snapshot
           WHERE singleton_key = 'emt_gtfs'
           FOR UPDATE`,
        );

        if (current.rows.length === 0) {
          if (input.expectedRevision !== 0) {
            throw new RejectedGovernanceActionError(
              'CONFLICT_REVISION',
              new ConflictException(
                'El estado de la fuente cambió; recarga los datos.',
              ),
            );
          }
          await client.query(
            `INSERT INTO unimovil.transit_active_snapshot
               (singleton_key, provider_updated_at, last_checked_at)
             VALUES ('emt_gtfs', $1::timestamptz, now())`,
            [input.providerUpdatedAt ?? null],
          );
          return {
            result: true,
            revision: 1,
            changes: {
              providerUpdatedAt: {
                before: null,
                after: input.providerUpdatedAt ?? null,
              },
            },
          };
        }

        const row = current.rows[0]!;
        if (row.revision !== input.expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'El estado de la fuente de transporte cambió mientras lo consultabas.',
            ),
            row.revision,
          );
        }

        const nextProviderUpdated =
          input.providerUpdatedAt === undefined
            ? row.providerUpdatedAt
            : input.providerUpdatedAt;
        const updated = await client.query<{ revision: number }>(
          `UPDATE unimovil.transit_active_snapshot
           SET last_checked_at = now(),
               provider_updated_at = $1::timestamptz,
               revision = revision + 1,
               updated_at = now()
           WHERE singleton_key = 'emt_gtfs'
           RETURNING revision`,
          [nextProviderUpdated],
        );

        return {
          result: true,
          revision: updated.rows[0]?.revision ?? row.revision + 1,
          changes: {
            providerUpdatedAt: {
              before: toOptionalIsoTimestamp(row.providerUpdatedAt),
              after: toOptionalIsoTimestamp(nextProviderUpdated),
            },
          },
        };
      },
    });

    return this.getSourceHealth();
  }

  async listAdminStops(query: AdminTransitEntitiesQuery) {
    const { clause, values, nextIndex } = this.buildAdminEntityWhere(
      query,
      'external_stop_id',
    );
    const offset = (query.page - 1) * query.limit;

    const [rowsResult, countResult] = await Promise.all([
      this.database.runtimeQuery<AdminStopRow>(
        `SELECT id,
                external_stop_id AS "externalStopId",
                source_kind AS "sourceKind",
                name,
                reference,
                extensions.ST_Y(location::extensions.geometry) AS latitude,
                extensions.ST_X(location::extensions.geometry) AS longitude,
                source_url AS "sourceUrl",
                manual_quality_status AS "manualQualityStatus",
                local_deactivated AS "localDeactivated",
                local_deactivation_reason AS "localDeactivationReason",
                local_deactivated_at AS "localDeactivatedAt",
                source_missing_in_latest_snapshot AS "sourceMissingInLatestSnapshot",
                revision,
                updated_at AS "updatedAt"
         FROM unimovil.transit_stops
         ${clause}
         ORDER BY source_kind ASC, reference ASC, external_stop_id ASC
         LIMIT $${nextIndex} OFFSET $${nextIndex + 1}`,
        [...values, query.limit, offset],
      ),
      this.database.runtimeQuery<{ total: number }>(
        `SELECT count(*)::integer AS total FROM unimovil.transit_stops ${clause}`,
        values,
      ),
    ]);

    return {
      stops: rowsResult.rows.map(mapStopRow),
      total: countResult.rows[0]?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async createManualStop(
    actor: AuthenticatedUser,
    input: CreateManualTransitStopInput,
  ): Promise<AdminTransitStop> {
    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'create_transit_stop',
      entityType: 'transit_stop',
      entityId: input.externalStopId,
      operation: async (client) => {
        const existing = await client.query<{ id: string }>(
          `SELECT id
           FROM unimovil.transit_stops
           WHERE source_kind = 'manual' AND external_stop_id = $1
           LIMIT 1`,
          [input.externalStopId],
        );
        if (existing.rows.length > 0) {
          throw new RejectedGovernanceActionError(
            'VALIDATION_ERROR',
            new ConflictException(
              `Ya existe una parada manual con código «${input.externalStopId}».`,
            ),
          );
        }

        const inserted = await client.query<AdminStopRow>(
          `INSERT INTO unimovil.transit_stops
             (source_kind, external_stop_id, name, reference, location, source_url, manual_quality_status)
           VALUES (
             'manual', $1, $2, $3,
             extensions.ST_SetSRID(extensions.ST_MakePoint($4::double precision, $5::double precision), 4326)::extensions.geography,
             $6, $7
           )
           RETURNING id,
                     external_stop_id AS "externalStopId",
                     source_kind AS "sourceKind",
                     name,
                     reference,
                     extensions.ST_Y(location::extensions.geometry) AS latitude,
                     extensions.ST_X(location::extensions.geometry) AS longitude,
                     source_url AS "sourceUrl",
                     manual_quality_status AS "manualQualityStatus",
                     local_deactivated AS "localDeactivated",
                     local_deactivation_reason AS "localDeactivationReason",
                     local_deactivated_at AS "localDeactivatedAt",
                     source_missing_in_latest_snapshot AS "sourceMissingInLatestSnapshot",
                     revision,
                     updated_at AS "updatedAt"`,
          [
            input.externalStopId,
            input.name,
            input.reference,
            input.coordinates.longitude,
            input.coordinates.latitude,
            input.sourceUrl ?? null,
            input.manualQualityStatus,
          ],
        );

        const row = inserted.rows[0]!;
        return {
          result: mapStopRow(row),
          entityId: row.id,
          revision: row.revision,
          changes: {
            sourceKind: { before: null, after: 'manual' },
            externalId: { before: null, after: row.externalStopId },
            manualQualityStatus: { before: null, after: row.manualQualityStatus },
          },
        };
      },
    });
  }

  async updateManualStop(
    actor: AuthenticatedUser,
    stopId: string,
    input: UpdateManualTransitStopInput,
  ): Promise<AdminTransitStop> {
    const safeId = assertUuid(stopId, 'parada');
    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'update_transit_stop',
      entityType: 'transit_stop',
      entityId: safeId,
      operation: async (client) => {
        const current = await client.query<AdminStopRow>(
          `SELECT id,
                  external_stop_id AS "externalStopId",
                  source_kind AS "sourceKind",
                  name,
                  reference,
                  extensions.ST_Y(location::extensions.geometry) AS latitude,
                  extensions.ST_X(location::extensions.geometry) AS longitude,
                  source_url AS "sourceUrl",
                  manual_quality_status AS "manualQualityStatus",
                  local_deactivated AS "localDeactivated",
                  local_deactivation_reason AS "localDeactivationReason",
                  local_deactivated_at AS "localDeactivatedAt",
                  source_missing_in_latest_snapshot AS "sourceMissingInLatestSnapshot",
                  revision,
                  updated_at AS "updatedAt"
           FROM unimovil.transit_stops
           WHERE id = $1
           FOR UPDATE`,
          [safeId],
        );

        if (current.rows.length === 0) {
          throw rejectedNotFound('No existe la parada solicitada.');
        }

        const existing = current.rows[0]!;
        if (existing.sourceKind !== 'manual') {
          throw new RejectedGovernanceActionError(
            'GTFS_IMMUTABLE_SOURCE',
            new ConflictException(
              'Los campos procedentes de EMT GTFS no pueden editarse manualmente; importa un nuevo snapshot o usa la desactivación administrativa local.',
            ),
            existing.revision,
          );
        }

        if (existing.revision !== input.expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'La parada manual se modificó mientras la consultabas. Recarga antes de guardar.',
            ),
            existing.revision,
          );
        }

        const nextCoords = input.coordinates ??
          toOptionalCoordinates(existing.latitude, existing.longitude) ?? {
            latitude: 0,
            longitude: 0,
          };
        const nextName = input.name ?? existing.name;
        const nextReference = input.reference ?? existing.reference;
        const nextSourceUrl =
          input.sourceUrl === undefined ? existing.sourceUrl : input.sourceUrl;
        const nextQuality =
          input.manualQualityStatus ?? existing.manualQualityStatus ?? 'provisional';

        const updated = await client.query<AdminStopRow>(
          `UPDATE unimovil.transit_stops
           SET name = $2,
               reference = $3,
               location = extensions.ST_SetSRID(extensions.ST_MakePoint($4::double precision, $5::double precision), 4326)::extensions.geography,
               source_url = $6,
               manual_quality_status = $7,
               revision = revision + 1,
               updated_at = now()
           WHERE id = $1
           RETURNING id,
                     external_stop_id AS "externalStopId",
                     source_kind AS "sourceKind",
                     name,
                     reference,
                     extensions.ST_Y(location::extensions.geometry) AS latitude,
                     extensions.ST_X(location::extensions.geometry) AS longitude,
                     source_url AS "sourceUrl",
                     manual_quality_status AS "manualQualityStatus",
                     local_deactivated AS "localDeactivated",
                     local_deactivation_reason AS "localDeactivationReason",
                     local_deactivated_at AS "localDeactivatedAt",
                     source_missing_in_latest_snapshot AS "sourceMissingInLatestSnapshot",
                     revision,
                     updated_at AS "updatedAt"`,
          [
            safeId,
            nextName,
            nextReference,
            nextCoords.longitude,
            nextCoords.latitude,
            nextSourceUrl,
            nextQuality,
          ],
        );

        const row = updated.rows[0]!;
        return {
          result: mapStopRow(row),
          revision: row.revision,
          changes: {
            manualQualityStatus: {
              before: existing.manualQualityStatus,
              after: row.manualQualityStatus,
            },
            coordinatesChanged: {
              before: false,
              after: Boolean(input.coordinates),
            },
          },
        };
      },
    });
  }

  async setStopLocalStatus(
    actor: AuthenticatedUser,
    stopId: string,
    input: SetTransitLocalStatusInput,
  ): Promise<AdminTransitStop> {
    const safeId = assertUuid(stopId, 'parada');
    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'set_transit_local_status',
      entityType: 'transit_stop',
      entityId: safeId,
      operation: async (client) => {
        const current = await client.query<AdminStopRow>(
          `SELECT id,
                  external_stop_id AS "externalStopId",
                  source_kind AS "sourceKind",
                  local_deactivated AS "localDeactivated",
                  revision
           FROM unimovil.transit_stops
           WHERE id = $1
           FOR UPDATE`,
          [safeId],
        );
        if (current.rows.length === 0) {
          throw rejectedNotFound('No existe la parada solicitada.');
        }

        const existing = current.rows[0]!;
        if (existing.revision !== input.expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'El estado de la parada cambió mientras la consultabas. Recarga antes de continuar.',
            ),
            existing.revision,
          );
        }

        const updated = await client.query<AdminStopRow>(
          `UPDATE unimovil.transit_stops
           SET local_deactivated = $2,
               local_deactivation_reason = CASE WHEN $2 THEN $3 ELSE NULL END,
               local_deactivated_by = CASE WHEN $2 THEN $4::uuid ELSE NULL END,
               local_deactivated_at = CASE WHEN $2 THEN now() ELSE NULL END,
               revision = revision + 1,
               updated_at = now()
           WHERE id = $1
           RETURNING id,
                     external_stop_id AS "externalStopId",
                     source_kind AS "sourceKind",
                     name,
                     reference,
                     extensions.ST_Y(location::extensions.geometry) AS latitude,
                     extensions.ST_X(location::extensions.geometry) AS longitude,
                     source_url AS "sourceUrl",
                     manual_quality_status AS "manualQualityStatus",
                     local_deactivated AS "localDeactivated",
                     local_deactivation_reason AS "localDeactivationReason",
                     local_deactivated_at AS "localDeactivatedAt",
                     source_missing_in_latest_snapshot AS "sourceMissingInLatestSnapshot",
                     revision,
                     updated_at AS "updatedAt"`,
          [safeId, input.deactivated, input.reason ?? null, actor.id],
        );

        const row = updated.rows[0]!;
        return {
          result: mapStopRow(row),
          revision: row.revision,
          changes: {
            sourceKind: { before: existing.sourceKind, after: existing.sourceKind },
            externalId: {
              before: existing.externalStopId,
              after: existing.externalStopId,
            },
            localDeactivated: {
              before: existing.localDeactivated,
              after: row.localDeactivated,
            },
          },
        };
      },
    });
  }

  async listAdminLines(query: AdminTransitEntitiesQuery) {
    const { clause, values, nextIndex } = this.buildAdminEntityWhere(
      query,
      'external_line_id',
    );
    const offset = (query.page - 1) * query.limit;

    const [rowsResult, countResult] = await Promise.all([
      this.database.runtimeQuery<AdminLineRow>(
        `SELECT id,
                external_line_id AS "externalLineId",
                source_kind AS "sourceKind",
                reference,
                name,
                color,
                text_color AS "textColor",
                source_url AS "sourceUrl",
                patterns,
                services,
                manual_quality_status AS "manualQualityStatus",
                local_deactivated AS "localDeactivated",
                local_deactivation_reason AS "localDeactivationReason",
                local_deactivated_at AS "localDeactivatedAt",
                source_missing_in_latest_snapshot AS "sourceMissingInLatestSnapshot",
                revision,
                updated_at AS "updatedAt"
         FROM unimovil.transit_lines
         ${clause}
         ORDER BY source_kind ASC, reference ASC, external_line_id ASC
         LIMIT $${nextIndex} OFFSET $${nextIndex + 1}`,
        [...values, query.limit, offset],
      ),
      this.database.runtimeQuery<{ total: number }>(
        `SELECT count(*)::integer AS total FROM unimovil.transit_lines ${clause}`,
        values,
      ),
    ]);

    return {
      lines: rowsResult.rows.map(mapLineRow),
      total: countResult.rows[0]?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async createManualLine(
    actor: AuthenticatedUser,
    input: CreateManualTransitLineInput,
  ): Promise<AdminTransitLine> {
    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'create_transit_line',
      entityType: 'transit_line',
      entityId: input.externalLineId,
      operation: async (client) => {
        const existing = await client.query<{ id: string }>(
          `SELECT id
           FROM unimovil.transit_lines
           WHERE source_kind = 'manual' AND external_line_id = $1
           LIMIT 1`,
          [input.externalLineId],
        );
        if (existing.rows.length > 0) {
          throw new RejectedGovernanceActionError(
            'VALIDATION_ERROR',
            new ConflictException(
              `Ya existe una línea manual con código «${input.externalLineId}».`,
            ),
          );
        }

        await this.assertReferencedStopsExist(client, input.patterns);
        const { patternsJson, servicesJson } = serializeManualPatternsForStorage(
          input.patterns,
        );

        const inserted = await client.query<AdminLineRow>(
          `INSERT INTO unimovil.transit_lines
             (source_kind, external_line_id, reference, name, color, text_color, source_url,
              patterns, services, manual_quality_status)
           VALUES (
             'manual', $1, $2, $3, $4, $5, $6,
             $7::jsonb, $8::jsonb, $9
           )
           RETURNING id,
                     external_line_id AS "externalLineId",
                     source_kind AS "sourceKind",
                     reference,
                     name,
                     color,
                     text_color AS "textColor",
                     source_url AS "sourceUrl",
                     patterns,
                     services,
                     manual_quality_status AS "manualQualityStatus",
                     local_deactivated AS "localDeactivated",
                     local_deactivation_reason AS "localDeactivationReason",
                     local_deactivated_at AS "localDeactivatedAt",
                     source_missing_in_latest_snapshot AS "sourceMissingInLatestSnapshot",
                     revision,
                     updated_at AS "updatedAt"`,
          [
            input.externalLineId,
            input.reference,
            input.name,
            input.color,
            input.textColor,
            input.sourceUrl ?? null,
            JSON.stringify(patternsJson),
            JSON.stringify(servicesJson),
            input.manualQualityStatus,
          ],
        );

        const row = inserted.rows[0]!;
        return {
          result: mapLineRow(row),
          entityId: row.id,
          revision: row.revision,
          changes: {
            sourceKind: { before: null, after: 'manual' },
            externalId: { before: null, after: row.externalLineId },
            manualQualityStatus: { before: null, after: row.manualQualityStatus },
          },
        };
      },
    });
  }

  async updateManualLine(
    actor: AuthenticatedUser,
    lineId: string,
    input: UpdateManualTransitLineInput,
  ): Promise<AdminTransitLine> {
    const safeId = assertUuid(lineId, 'línea');
    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'update_transit_line',
      entityType: 'transit_line',
      entityId: safeId,
      operation: async (client) => {
        const current = await client.query<AdminLineRow>(
          `SELECT id,
                  external_line_id AS "externalLineId",
                  source_kind AS "sourceKind",
                  reference,
                  name,
                  color,
                  text_color AS "textColor",
                  source_url AS "sourceUrl",
                  patterns,
                  services,
                  manual_quality_status AS "manualQualityStatus",
                  local_deactivated AS "localDeactivated",
                  local_deactivation_reason AS "localDeactivationReason",
                  local_deactivated_at AS "localDeactivatedAt",
                  source_missing_in_latest_snapshot AS "sourceMissingInLatestSnapshot",
                  revision,
                  updated_at AS "updatedAt"
           FROM unimovil.transit_lines
           WHERE id = $1
           FOR UPDATE`,
          [safeId],
        );

        if (current.rows.length === 0) {
          throw rejectedNotFound('No existe la línea solicitada.');
        }

        const existing = current.rows[0]!;
        if (existing.sourceKind !== 'manual') {
          throw new RejectedGovernanceActionError(
            'GTFS_IMMUTABLE_SOURCE',
            new ConflictException(
              'Los campos procedentes de EMT GTFS no pueden editarse manualmente; importa un nuevo snapshot o usa la desactivación administrativa local.',
            ),
            existing.revision,
          );
        }

        if (existing.revision !== input.expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'La línea manual se modificó mientras la consultabas. Recarga antes de guardar.',
            ),
            existing.revision,
          );
        }

        let patternsJson = existing.patterns ?? [];
        let servicesJson = existing.services ?? [];
        if (input.patterns) {
          await this.assertReferencedStopsExist(client, input.patterns);
          const serialized = serializeManualPatternsForStorage(input.patterns);
          patternsJson = serialized.patternsJson;
          servicesJson = serialized.servicesJson;
        }

        const updated = await client.query<AdminLineRow>(
          `UPDATE unimovil.transit_lines
           SET reference = $2,
               name = $3,
               color = $4,
               text_color = $5,
               source_url = $6,
               patterns = $7::jsonb,
               services = $8::jsonb,
               manual_quality_status = $9,
               revision = revision + 1,
               updated_at = now()
           WHERE id = $1
           RETURNING id,
                     external_line_id AS "externalLineId",
                     source_kind AS "sourceKind",
                     reference,
                     name,
                     color,
                     text_color AS "textColor",
                     source_url AS "sourceUrl",
                     patterns,
                     services,
                     manual_quality_status AS "manualQualityStatus",
                     local_deactivated AS "localDeactivated",
                     local_deactivation_reason AS "localDeactivationReason",
                     local_deactivated_at AS "localDeactivatedAt",
                     source_missing_in_latest_snapshot AS "sourceMissingInLatestSnapshot",
                     revision,
                     updated_at AS "updatedAt"`,
          [
            safeId,
            input.reference ?? existing.reference,
            input.name ?? existing.name,
            input.color ?? existing.color,
            input.textColor ?? existing.textColor,
            input.sourceUrl === undefined ? existing.sourceUrl : input.sourceUrl,
            JSON.stringify(patternsJson),
            JSON.stringify(servicesJson),
            input.manualQualityStatus ?? existing.manualQualityStatus ?? 'provisional',
          ],
        );

        const row = updated.rows[0]!;
        return {
          result: mapLineRow(row),
          revision: row.revision,
          changes: {
            manualQualityStatus: {
              before: existing.manualQualityStatus,
              after: row.manualQualityStatus,
            },
          },
        };
      },
    });
  }

  async setLineLocalStatus(
    actor: AuthenticatedUser,
    lineId: string,
    input: SetTransitLocalStatusInput,
  ): Promise<AdminTransitLine> {
    const safeId = assertUuid(lineId, 'línea');
    return runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action: 'set_transit_local_status',
      entityType: 'transit_line',
      entityId: safeId,
      operation: async (client) => {
        const current = await client.query<{
          id: string;
          externalLineId: string;
          sourceKind: TransitSourceKind;
          localDeactivated: boolean;
          revision: number;
        }>(
          `SELECT id,
                  external_line_id AS "externalLineId",
                  source_kind AS "sourceKind",
                  local_deactivated AS "localDeactivated",
                  revision
           FROM unimovil.transit_lines
           WHERE id = $1
           FOR UPDATE`,
          [safeId],
        );
        if (current.rows.length === 0) {
          throw rejectedNotFound('No existe la línea solicitada.');
        }

        const existing = current.rows[0]!;
        if (existing.revision !== input.expectedRevision) {
          throw new RejectedGovernanceActionError(
            'CONFLICT_REVISION',
            new ConflictException(
              'El estado de la línea cambió mientras la consultabas. Recarga antes de continuar.',
            ),
            existing.revision,
          );
        }

        const updated = await client.query<AdminLineRow>(
          `UPDATE unimovil.transit_lines
           SET local_deactivated = $2,
               local_deactivation_reason = CASE WHEN $2 THEN $3 ELSE NULL END,
               local_deactivated_by = CASE WHEN $2 THEN $4::uuid ELSE NULL END,
               local_deactivated_at = CASE WHEN $2 THEN now() ELSE NULL END,
               revision = revision + 1,
               updated_at = now()
           WHERE id = $1
           RETURNING id,
                     external_line_id AS "externalLineId",
                     source_kind AS "sourceKind",
                     reference,
                     name,
                     color,
                     text_color AS "textColor",
                     source_url AS "sourceUrl",
                     patterns,
                     services,
                     manual_quality_status AS "manualQualityStatus",
                     local_deactivated AS "localDeactivated",
                     local_deactivation_reason AS "localDeactivationReason",
                     local_deactivated_at AS "localDeactivatedAt",
                     source_missing_in_latest_snapshot AS "sourceMissingInLatestSnapshot",
                     revision,
                     updated_at AS "updatedAt"`,
          [safeId, input.deactivated, input.reason ?? null, actor.id],
        );

        const row = updated.rows[0]!;
        return {
          result: mapLineRow(row),
          revision: row.revision,
          changes: {
            sourceKind: { before: existing.sourceKind, after: existing.sourceKind },
            externalId: {
              before: existing.externalLineId,
              after: existing.externalLineId,
            },
            localDeactivated: {
              before: existing.localDeactivated,
              after: row.localDeactivated,
            },
          },
        };
      },
    });
  }

  private buildAdminEntityWhere(
    query: AdminTransitEntitiesQuery,
    externalCol: 'external_stop_id' | 'external_line_id',
  ): { clause: string; values: unknown[]; nextIndex: number } {
    const conditions: string[] = [];
    const values: unknown[] = [];
    let index = 1;

    if (query.sourceKind) {
      conditions.push(`source_kind = $${index}`);
      values.push(query.sourceKind);
      index += 1;
    }
    if (query.includeDeactivated === 'false') {
      conditions.push(`local_deactivated = false`);
    }
    if (query.includeMissing !== 'true') {
      conditions.push(`source_missing_in_latest_snapshot = false`);
    }
    if (query.search) {
      conditions.push(
        `(name ILIKE $${index} OR reference ILIKE $${index} OR ${externalCol} ILIKE $${index})`,
      );
      values.push(`%${query.search}%`);
      index += 1;
    }

    const clause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    return { clause, values, nextIndex: index };
  }

  private async assertReferencedStopsExist(
    client: { query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }> },
    patterns: readonly ManualTransitPatternInput[],
  ): Promise<void> {
    const stopIds = [...new Set(patterns.flatMap((pattern) => pattern.stopIds))];
    if (stopIds.length === 0) return;

    const result = await client.query<{ externalStopId: string }>(
      `SELECT DISTINCT external_stop_id AS "externalStopId"
       FROM unimovil.transit_stops
       WHERE external_stop_id = ANY($1::text[])
         AND source_missing_in_latest_snapshot = false`,
      [stopIds],
    );
    const found = new Set(result.rows.map((row) => row.externalStopId));
    const missing = stopIds.filter((id) => !found.has(id));
    if (missing.length > 0) {
      throw new RejectedGovernanceActionError(
        'VALIDATION_ERROR',
        new BadRequestException(
          `Las siguientes paradas referenciadas no existen en el catálogo vigente: ${missing.join(', ')}.`,
        ),
      );
    }
  }
}
