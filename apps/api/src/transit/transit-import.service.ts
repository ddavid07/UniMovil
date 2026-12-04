import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import {
  EMT_GTFS_DATASET_URL,
  EMT_GTFS_LICENSE_NAME,
  EMT_GTFS_SOURCE_NAME,
  evaluateGtfsServiceValidity,
  GTFS_MAX_UPLOAD_BYTES,
  type ApplyGtfsImportInput,
  type AuditFieldChange,
  type GtfsImportDiffCounts,
  type GtfsValidationIssue,
  type TransitFeedValidityState,
  type TransitImportRunStatus,
  type TransitImportRunSummary,
} from '@unimovil/contracts';
import type { AuthenticatedUser } from '../auth/auth.service';
import {
  assertUuid,
  RejectedGovernanceActionError,
  rejectedNotFound,
  runAuditedMutation,
  toIsoTimestamp,
  toOptionalIsoTimestamp,
} from '../catalog/catalog-helpers';
import { DatabaseService } from '../database/database.service';
import { IncidentAuditService } from '../incidents/incident-audit.service';
import {
  validateAndStageGtfsArchive,
  type StagedTransitSnapshot,
} from './gtfs-validator';

interface ImportRunRow {
  id: string;
  sourceName: string;
  sourceUrl: string;
  license: string;
  fileName: string;
  archiveSha256: string;
  status: TransitImportRunStatus;
  providerUpdatedAt: Date | string | null;
  declaredServiceStart: Date | string | null;
  declaredServiceEnd: Date | string | null;
  validityState: TransitFeedValidityState;
  blockingCount: number;
  warningCount: number;
  issues: GtfsValidationIssue[];
  diffSummary: GtfsImportDiffCounts;
  stagedPayload?: StagedTransitSnapshot | null;
  createdBy: string | null;
  appliedBy: string | null;
  createdAt: Date | string;
  appliedAt: Date | string | null;
  expiresAt: Date | string | null;
  revision: number;
}

interface ActiveSnapshotForImportRow {
  archiveSha256: string | null;
  revision: number;
}

const EMPTY_DIFF: GtfsImportDiffCounts = {
  stopsCreated: 0,
  stopsUpdated: 0,
  stopsDeactivated: 0,
  linesCreated: 0,
  linesUpdated: 0,
  linesDeactivated: 0,
  servicesCount: 0,
  exceptionsCount: 0,
  patternsCount: 0,
  tripsCount: 0,
  unchangedSkipped: 0,
};

function toOptionalDate(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value).trim();
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : null;
}

function sanitizeFileName(raw: string | undefined): string {
  const cleaned = (raw ?? 'gtfs_emt.zip').replace(/\\/g, '/').split('/').pop()?.trim();
  return cleaned && cleaned.length > 0 ? cleaned.slice(0, 140) : 'gtfs_emt.zip';
}

function mapImportRunRow(
  row: ImportRunRow,
  activeSha256: string | null,
): TransitImportRunSummary {
  const isDuplicate = Boolean(activeSha256 && row.archiveSha256 === activeSha256);
  const declaredStart = toOptionalDate(row.declaredServiceStart);
  const declaredEnd = toOptionalDate(row.declaredServiceEnd);
  return {
    id: row.id,
    sourceName: row.sourceName,
    sourceUrl: row.sourceUrl,
    license: row.license,
    fileName: row.fileName,
    archiveSha256: row.archiveSha256,
    status: row.status,
    providerUpdatedAt: toOptionalIsoTimestamp(row.providerUpdatedAt),
    declaredServiceStart: declaredStart,
    declaredServiceEnd: declaredEnd,
    validityState:
      row.status === 'applied' || row.status === 'preview_ready'
        ? evaluateGtfsServiceValidity(declaredStart, declaredEnd)
        : row.validityState,
    isDuplicateOfActiveSnapshot: isDuplicate,
    activeSnapshotPreserved: row.status !== 'applied',
    blockingCount: row.blockingCount,
    warningCount: row.warningCount,
    issues: Array.isArray(row.issues) ? row.issues : [],
    diff: { ...EMPTY_DIFF, ...(row.diffSummary ?? {}) },
    createdBy: row.createdBy,
    appliedBy: row.appliedBy,
    createdAt: toIsoTimestamp(row.createdAt),
    appliedAt: toOptionalIsoTimestamp(row.appliedAt),
    expiresAt: toOptionalIsoTimestamp(row.expiresAt),
    revision: row.revision,
  };
}

@Injectable()
export class TransitImportService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(IncidentAuditService) private readonly audit: IncidentAuditService,
  ) {}

  async listImportRuns(limit = 25): Promise<TransitImportRunSummary[]> {
    const safeLimit = Math.min(Math.max(1, limit), 100);
    const [activeRes, runsRes] = await Promise.all([
      this.database.runtimeQuery<{ archiveSha256: string | null }>(
        `SELECT archive_sha256 AS "archiveSha256"
         FROM unimovil.transit_active_snapshot
         WHERE singleton_key = 'emt_gtfs'`,
      ),
      this.database.runtimeQuery<ImportRunRow>(
        `SELECT id,
                source_name AS "sourceName",
                source_url AS "sourceUrl",
                license,
                file_name AS "fileName",
                archive_sha256 AS "archiveSha256",
                status,
                provider_updated_at AS "providerUpdatedAt",
                declared_service_start AS "declaredServiceStart",
                declared_service_end AS "declaredServiceEnd",
                validity_state AS "validityState",
                blocking_count AS "blockingCount",
                warning_count AS "warningCount",
                issues,
                diff_summary AS "diffSummary",
                created_by AS "createdBy",
                applied_by AS "appliedBy",
                created_at AS "createdAt",
                applied_at AS "appliedAt",
                expires_at AS "expiresAt",
                revision
         FROM unimovil.transit_import_runs
         ORDER BY created_at DESC
         LIMIT $1`,
        [safeLimit],
      ),
    ]);

    const activeSha = activeRes.rows[0]?.archiveSha256 ?? null;
    return runsRes.rows.map((row) => mapImportRunRow(row, activeSha));
  }

  async previewGtfsImport(
    actor: AuthenticatedUser,
    file: { buffer?: Buffer; originalname?: string } | undefined,
    providerUpdatedAt?: string | null,
  ): Promise<TransitImportRunSummary> {
    if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
      throw new BadRequestException(
        'Debes seleccionar un archivo ZIP GTFS oficial de EMT Madrid para previsualizar.',
      );
    }
    if (file.buffer.length > GTFS_MAX_UPLOAD_BYTES) {
      throw new BadRequestException(
        'El archivo ZIP supera el tamaño máximo admitido (20 MiB).',
      );
    }

    const fileName = sanitizeFileName(file.originalname);
    const archiveSha256 = createHash('sha256').update(file.buffer).digest('hex');
    const validation = validateAndStageGtfsArchive(file.buffer);

    const [activeRes, existingStopsRes, existingLinesRes] = await Promise.all([
      this.database.runtimeQuery<{ archiveSha256: string | null }>(
        `SELECT archive_sha256 AS "archiveSha256"
         FROM unimovil.transit_active_snapshot
         WHERE singleton_key = 'emt_gtfs'`,
      ),
      this.database.runtimeQuery<{
        externalStopId: string;
        sourceMissing: boolean;
      }>(
        `SELECT external_stop_id AS "externalStopId",
                source_missing_in_latest_snapshot AS "sourceMissing"
         FROM unimovil.transit_stops
         WHERE source_kind = 'gtfs_emt'`,
      ),
      this.database.runtimeQuery<{
        externalLineId: string;
        sourceMissing: boolean;
      }>(
        `SELECT external_line_id AS "externalLineId",
                source_missing_in_latest_snapshot AS "sourceMissing"
         FROM unimovil.transit_lines
         WHERE source_kind = 'gtfs_emt'`,
      ),
    ]);

    const activeSha = activeRes.rows[0]?.archiveSha256 ?? null;
    const isDuplicate = Boolean(activeSha && activeSha === archiveSha256);

    let diff: GtfsImportDiffCounts = { ...EMPTY_DIFF };
    let status: TransitImportRunStatus = 'preview_blocked';

    if (validation.blockingCount === 0 && validation.staged) {
      const staged = validation.staged;
      const existingActiveStops = new Set(
        existingStopsRes.rows
          .filter((row) => !row.sourceMissing)
          .map((row) => row.externalStopId),
      );
      const existingAllStops = new Set(
        existingStopsRes.rows.map((row) => row.externalStopId),
      );
      const stagedStopIds = new Set(staged.stops.map((stop) => stop.externalStopId));

      const existingActiveLines = new Set(
        existingLinesRes.rows
          .filter((row) => !row.sourceMissing)
          .map((row) => row.externalLineId),
      );
      const existingAllLines = new Set(
        existingLinesRes.rows.map((row) => row.externalLineId),
      );
      const stagedLineIds = new Set(staged.lines.map((line) => line.externalLineId));

      const stopsCreated = staged.stops.filter(
        (stop) => !existingAllStops.has(stop.externalStopId),
      ).length;
      const stopsUpdated = isDuplicate ? 0 : staged.stops.length - stopsCreated;
      const stopsDeactivated = [...existingActiveStops].filter(
        (id) => !stagedStopIds.has(id),
      ).length;

      const linesCreated = staged.lines.filter(
        (line) => !existingAllLines.has(line.externalLineId),
      ).length;
      const linesUpdated = isDuplicate ? 0 : staged.lines.length - linesCreated;
      const linesDeactivated = [...existingActiveLines].filter(
        (id) => !stagedLineIds.has(id),
      ).length;

      diff = {
        stopsCreated: isDuplicate ? 0 : stopsCreated,
        stopsUpdated,
        stopsDeactivated: isDuplicate ? 0 : stopsDeactivated,
        linesCreated: isDuplicate ? 0 : linesCreated,
        linesUpdated,
        linesDeactivated: isDuplicate ? 0 : linesDeactivated,
        servicesCount: staged.services.length,
        exceptionsCount: staged.serviceExceptions.length,
        patternsCount: staged.patternsCount,
        tripsCount: staged.tripsCount,
        unchangedSkipped: isDuplicate ? staged.stops.length + staged.lines.length : 0,
      };
      status = isDuplicate ? 'noop_idempotent' : 'preview_ready';
    }

    const action =
      status === 'preview_blocked' ? 'fail_gtfs_import' : 'preview_gtfs_import';

    const inserted = await runAuditedMutation({
      database: this.database,
      audit: this.audit,
      actor,
      action,
      entityType: 'transit_import',
      entityId: archiveSha256,
      operation: async (client) => {
        const result = await client.query<ImportRunRow>(
          `INSERT INTO unimovil.transit_import_runs
             (source_name, source_url, license, file_name, archive_sha256, status,
              provider_updated_at, declared_service_start, declared_service_end, validity_state,
              blocking_count, warning_count, issues, diff_summary, staged_payload,
              created_by, expires_at)
           VALUES (
             $1, $2, $3, $4, $5, $6,
             $7::timestamptz, $8::date, $9::date, $10,
             $11, $12, $13::jsonb, $14::jsonb, $15::jsonb,
             $16::uuid, CASE WHEN $6 = 'preview_ready' THEN now() + interval '24 hours' ELSE NULL END
           )
           RETURNING id,
                     source_name AS "sourceName",
                     source_url AS "sourceUrl",
                     license,
                     file_name AS "fileName",
                     archive_sha256 AS "archiveSha256",
                     status,
                     provider_updated_at AS "providerUpdatedAt",
                     declared_service_start AS "declaredServiceStart",
                     declared_service_end AS "declaredServiceEnd",
                     validity_state AS "validityState",
                     blocking_count AS "blockingCount",
                     warning_count AS "warningCount",
                     issues,
                     diff_summary AS "diffSummary",
                     created_by AS "createdBy",
                     applied_by AS "appliedBy",
                     created_at AS "createdAt",
                     applied_at AS "appliedAt",
                     expires_at AS "expiresAt",
                     revision`,
          [
            EMT_GTFS_SOURCE_NAME,
            EMT_GTFS_DATASET_URL,
            EMT_GTFS_LICENSE_NAME,
            fileName,
            archiveSha256,
            status,
            providerUpdatedAt ?? null,
            validation.declaredServiceStart,
            validation.declaredServiceEnd,
            validation.validityState,
            validation.blockingCount,
            validation.warningCount,
            JSON.stringify(validation.issues),
            JSON.stringify(diff),
            status === 'preview_ready' && validation.staged
              ? JSON.stringify(validation.staged)
              : null,
            actor.id,
          ],
        );

        const row = result.rows[0]!;
        return {
          result: mapImportRunRow(row, activeSha),
          entityId: row.id,
          revision: row.revision,
          changes: {
            archiveSha256: { before: activeSha, after: archiveSha256 },
            importStatus: { before: null, after: status },
            blockingCount: { before: null, after: validation.blockingCount },
            warningCount: { before: null, after: validation.warningCount },
            validityState: { before: null, after: validation.validityState },
          },
        };
      },
    });

    return inserted;
  }

  async applyGtfsImport(
    actor: AuthenticatedUser,
    importRunId: string,
    input: ApplyGtfsImportInput,
  ): Promise<TransitImportRunSummary> {
    const safeRunId = assertUuid(importRunId, 'importación GTFS');

    try {
      return await runAuditedMutation<TransitImportRunSummary>({
        database: this.database,
        audit: this.audit,
        actor,
        action: 'apply_gtfs_import',
        entityType: 'transit_import',
        entityId: safeRunId,
        operation: async (
          client,
        ): Promise<{
          result: TransitImportRunSummary;
          revision?: number | null;
          changes?: Readonly<Record<string, AuditFieldChange>>;
        }> => {
          await client.query(
            `SELECT pg_advisory_xact_lock(hashtext('unimovil_emt_gtfs_apply'))`,
          );

          const snapshotRes = await client.query<ActiveSnapshotForImportRow>(
            `SELECT archive_sha256 AS "archiveSha256", revision
             FROM unimovil.transit_active_snapshot
             WHERE singleton_key = 'emt_gtfs'
             FOR UPDATE`,
          );
          const activeSnapshot = snapshotRes.rows[0];
          const activeRevision = activeSnapshot?.revision ?? 0;

          if (
            input.expectedActiveSnapshotRevision !== undefined &&
            input.expectedActiveSnapshotRevision !== activeRevision
          ) {
            throw new RejectedGovernanceActionError(
              'CONFLICT_REVISION',
              new ConflictException(
                'El snapshot activo cambió mientras revisabas la vista previa. Genera o recarga la vista previa.',
              ),
              activeRevision,
            );
          }

          const runRes = await client.query<ImportRunRow>(
            `SELECT id,
                    source_name AS "sourceName",
                    source_url AS "sourceUrl",
                    license,
                    file_name AS "fileName",
                    archive_sha256 AS "archiveSha256",
                    status,
                    provider_updated_at AS "providerUpdatedAt",
                    declared_service_start AS "declaredServiceStart",
                    declared_service_end AS "declaredServiceEnd",
                    validity_state AS "validityState",
                    blocking_count AS "blockingCount",
                    warning_count AS "warningCount",
                    issues,
                    diff_summary AS "diffSummary",
                    staged_payload AS "stagedPayload",
                    created_by AS "createdBy",
                    applied_by AS "appliedBy",
                    created_at AS "createdAt",
                    applied_at AS "appliedAt",
                    expires_at AS "expiresAt",
                    revision
             FROM unimovil.transit_import_runs
             WHERE id = $1
             FOR UPDATE`,
            [safeRunId],
          );

          if (runRes.rows.length === 0) {
            throw rejectedNotFound('No existe la importación GTFS solicitada.');
          }

          const run = runRes.rows[0]!;
          if (run.status === 'preview_blocked' || run.blockingCount > 0) {
            throw new RejectedGovernanceActionError(
              'GTFS_BLOCKING_ERRORS',
              new ConflictException(
                'No se puede aplicar una importación con errores bloqueantes; el snapshot activo permanece intacto.',
              ),
              run.revision,
            );
          }

          if (run.status === 'applied' || run.status === 'noop_idempotent') {
            return {
              result: mapImportRunRow(
                run,
                activeSnapshot?.archiveSha256 ?? run.archiveSha256,
              ),
              revision: run.revision,
              changes: {
                archiveSha256: {
                  before: activeSnapshot?.archiveSha256 ?? null,
                  after: run.archiveSha256,
                },
                importStatus: { before: run.status, after: run.status },
              },
            };
          }

          if (
            activeSnapshot?.archiveSha256 &&
            activeSnapshot.archiveSha256 === run.archiveSha256
          ) {
            const noopRes = await client.query<ImportRunRow>(
              `UPDATE unimovil.transit_import_runs
               SET status = 'noop_idempotent',
                   staged_payload = NULL,
                   revision = revision + 1
               WHERE id = $1
               RETURNING id, source_name AS "sourceName", source_url AS "sourceUrl", license,
                         file_name AS "fileName", archive_sha256 AS "archiveSha256", status,
                         provider_updated_at AS "providerUpdatedAt",
                         declared_service_start AS "declaredServiceStart",
                         declared_service_end AS "declaredServiceEnd",
                         validity_state AS "validityState",
                         blocking_count AS "blockingCount", warning_count AS "warningCount",
                         issues, diff_summary AS "diffSummary",
                         created_by AS "createdBy", applied_by AS "appliedBy",
                         created_at AS "createdAt", applied_at AS "appliedAt",
                         expires_at AS "expiresAt", revision`,
              [safeRunId],
            );
            const noopRow = noopRes.rows[0]!;
            return {
              result: mapImportRunRow(noopRow, activeSnapshot.archiveSha256),
              revision: noopRow.revision,
              changes: {
                archiveSha256: {
                  before: activeSnapshot.archiveSha256,
                  after: run.archiveSha256,
                },
                importStatus: { before: run.status, after: 'noop_idempotent' },
              },
            };
          }

          if (run.status !== 'preview_ready' || !run.stagedPayload) {
            throw new RejectedGovernanceActionError(
              'IMPORT_NOT_APPLICABLE',
              new ConflictException(
                'La vista previa ya no está disponible para aplicarse. Carga y valida el archivo de nuevo.',
              ),
              run.revision,
            );
          }

          if (run.expiresAt && new Date(run.expiresAt).getTime() < Date.now()) {
            throw new RejectedGovernanceActionError(
              'IMPORT_NOT_APPLICABLE',
              new ConflictException(
                'La vista previa ha caducado. Vuelve a validar el archivo ZIP antes de aplicarlo.',
              ),
              run.revision,
            );
          }

          const staged = run.stagedPayload;

          // 1. Atomic UPSERT of GTFS stops preserving local_deactivated* columns (HU-072.5, HU-074.4).
          const presentStopIds: string[] = [];
          for (const stop of staged.stops) {
            presentStopIds.push(stop.externalStopId);
            await client.query(
              `INSERT INTO unimovil.transit_stops
                 (source_kind, external_stop_id, name, reference, location, source_url,
                  source_missing_in_latest_snapshot, last_snapshot_run_id)
               VALUES (
                 'gtfs_emt', $1, $2, $3,
                 extensions.ST_SetSRID(extensions.ST_MakePoint($4::double precision, $5::double precision), 4326)::extensions.geography,
                 $6, false, $7::uuid
               )
               ON CONFLICT (source_kind, external_stop_id) DO UPDATE
               SET name = EXCLUDED.name,
                   reference = EXCLUDED.reference,
                   location = EXCLUDED.location,
                   source_url = EXCLUDED.source_url,
                   source_missing_in_latest_snapshot = false,
                   last_snapshot_run_id = EXCLUDED.last_snapshot_run_id,
                   revision = unimovil.transit_stops.revision + 1,
                   updated_at = now()`,
              [
                stop.externalStopId,
                stop.name,
                stop.reference,
                stop.coordinates.longitude,
                stop.coordinates.latitude,
                stop.sourceUrl,
                safeRunId,
              ],
            );
          }

          // 2. Logical deactivation of omitted GTFS stops (manual stops untouched, local deactivation preserved).
          await client.query(
            `UPDATE unimovil.transit_stops
             SET source_missing_in_latest_snapshot = true,
                 last_snapshot_run_id = $1::uuid,
                 revision = revision + 1,
                 updated_at = now()
             WHERE source_kind = 'gtfs_emt'
               AND source_missing_in_latest_snapshot = false
               AND NOT (external_stop_id = ANY($2::text[]))`,
            [safeRunId, presentStopIds],
          );

          // 3. Atomic UPSERT of GTFS lines preserving local_deactivated* columns.
          const presentLineIds: string[] = [];
          const servicesJson = JSON.stringify(staged.services);
          const exceptionsJson = JSON.stringify(staged.serviceExceptions);
          for (const line of staged.lines) {
            presentLineIds.push(line.externalLineId);
            await client.query(
              `INSERT INTO unimovil.transit_lines
                 (source_kind, external_line_id, reference, name, color, text_color, source_url,
                  patterns, services, service_exceptions,
                  source_missing_in_latest_snapshot, last_snapshot_run_id)
               VALUES (
                 'gtfs_emt', $1, $2, $3, $4, $5, $6,
                 $7::jsonb, $8::jsonb, $9::jsonb,
                 false, $10::uuid
               )
               ON CONFLICT (source_kind, external_line_id) DO UPDATE
               SET reference = EXCLUDED.reference,
                   name = EXCLUDED.name,
                   color = EXCLUDED.color,
                   text_color = EXCLUDED.text_color,
                   source_url = EXCLUDED.source_url,
                   patterns = EXCLUDED.patterns,
                   services = EXCLUDED.services,
                   service_exceptions = EXCLUDED.service_exceptions,
                   source_missing_in_latest_snapshot = false,
                   last_snapshot_run_id = EXCLUDED.last_snapshot_run_id,
                   revision = unimovil.transit_lines.revision + 1,
                   updated_at = now()`,
              [
                line.externalLineId,
                line.reference,
                line.name,
                line.color,
                line.textColor,
                line.sourceUrl,
                JSON.stringify(line.patterns),
                servicesJson,
                exceptionsJson,
                safeRunId,
              ],
            );
          }

          // 4. Logical deactivation of omitted GTFS lines.
          await client.query(
            `UPDATE unimovil.transit_lines
             SET source_missing_in_latest_snapshot = true,
                 last_snapshot_run_id = $1::uuid,
                 revision = revision + 1,
                 updated_at = now()
             WHERE source_kind = 'gtfs_emt'
               AND source_missing_in_latest_snapshot = false
               AND NOT (external_line_id = ANY($2::text[]))`,
            [safeRunId, presentLineIds],
          );

          // 5. Mark prior applied runs as superseded, promote this run, and update singleton active snapshot.
          await client.query(
            `UPDATE unimovil.transit_import_runs
             SET status = 'superseded'
             WHERE status = 'applied' AND id <> $1::uuid`,
            [safeRunId],
          );

          const appliedRes = await client.query<ImportRunRow>(
            `UPDATE unimovil.transit_import_runs
             SET status = 'applied',
                 applied_by = $2::uuid,
                 applied_at = now(),
                 staged_payload = NULL,
                 revision = revision + 1
             WHERE id = $1::uuid
             RETURNING id, source_name AS "sourceName", source_url AS "sourceUrl", license,
                       file_name AS "fileName", archive_sha256 AS "archiveSha256", status,
                       provider_updated_at AS "providerUpdatedAt",
                       declared_service_start AS "declaredServiceStart",
                       declared_service_end AS "declaredServiceEnd",
                       validity_state AS "validityState",
                       blocking_count AS "blockingCount", warning_count AS "warningCount",
                       issues, diff_summary AS "diffSummary",
                       created_by AS "createdBy", applied_by AS "appliedBy",
                       created_at AS "createdAt", applied_at AS "appliedAt",
                       expires_at AS "expiresAt", revision`,
            [safeRunId, actor.id],
          );

          await client.query(
            `INSERT INTO unimovil.transit_active_snapshot
               (singleton_key, active_import_run_id, archive_sha256,
                provider_updated_at, last_imported_at, last_checked_at,
                declared_service_start, declared_service_end)
             VALUES (
               'emt_gtfs', $1::uuid, $2,
               $3::timestamptz, now(), now(),
               $4::date, $5::date
             )
             ON CONFLICT (singleton_key) DO UPDATE
             SET active_import_run_id = EXCLUDED.active_import_run_id,
                 archive_sha256 = EXCLUDED.archive_sha256,
                 provider_updated_at = COALESCE(EXCLUDED.provider_updated_at, unimovil.transit_active_snapshot.provider_updated_at),
                 last_imported_at = now(),
                 last_checked_at = now(),
                 declared_service_start = EXCLUDED.declared_service_start,
                 declared_service_end = EXCLUDED.declared_service_end,
                 revision = unimovil.transit_active_snapshot.revision + 1,
                 updated_at = now()`,
            [
              safeRunId,
              run.archiveSha256,
              run.providerUpdatedAt,
              toOptionalDate(run.declaredServiceStart),
              toOptionalDate(run.declaredServiceEnd),
            ],
          );

          const appliedRow = appliedRes.rows[0]!;
          const diff = { ...EMPTY_DIFF, ...(appliedRow.diffSummary ?? {}) };
          return {
            result: mapImportRunRow(appliedRow, appliedRow.archiveSha256),
            revision: appliedRow.revision,
            changes: {
              archiveSha256: {
                before: activeSnapshot?.archiveSha256 ?? null,
                after: appliedRow.archiveSha256,
              },
              importStatus: { before: run.status, after: 'applied' },
              stopsCreated: { before: null, after: diff.stopsCreated },
              stopsUpdated: { before: null, after: diff.stopsUpdated },
              stopsDeactivated: { before: null, after: diff.stopsDeactivated },
              linesCreated: { before: null, after: diff.linesCreated },
              linesUpdated: { before: null, after: diff.linesUpdated },
              linesDeactivated: { before: null, after: diff.linesDeactivated },
              validityState: { before: null, after: appliedRow.validityState },
            } satisfies Record<string, AuditFieldChange>,
          };
        },
      });
    } catch (error) {
      if (
        error instanceof RejectedGovernanceActionError ||
        error instanceof ConflictException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }

      // Unexpected DB/runtime failure inside transaction rolled back active data;
      // persist sanitized failure status outside the rolled-back transaction (HU-080).
      await this.recordFailedApplyAttempt(actor, safeRunId);
      throw new ConflictException(
        'No se pudo completar la aplicación del snapshot GTFS; los datos anteriores permanecen intactos.',
      );
    }
  }

  private async recordFailedApplyAttempt(
    actor: AuthenticatedUser,
    importRunId: string,
  ): Promise<void> {
    try {
      const sanitizedIssue: GtfsValidationIssue = {
        severity: 'blocking',
        category: 'archive',
        file: 'snapshot',
        row: null,
        field: null,
        code: 'APPLY_TRANSACTION_ABORTED',
        message:
          'La transacción de aplicación falló y se revirtió automáticamente conservando el snapshot anterior.',
      };
      await this.database.withServerTransaction(async (client) => {
        await client.query(
          `UPDATE unimovil.transit_import_runs
           SET status = 'failed',
               blocking_count = GREATEST(blocking_count, 1),
               issues = issues || $2::jsonb,
               revision = revision + 1
           WHERE id = $1::uuid`,
          [importRunId, JSON.stringify([sanitizedIssue])],
        );
        await this.audit.recordEvent(
          {
            actorId: actor.id,
            actorRole: actor.role,
            action: 'fail_gtfs_import',
            outcome: 'rejected',
            reasonCode: 'IMPORT_NOT_APPLICABLE',
            entityType: 'transit_import',
            entityId: importRunId,
            changes: {
              importStatus: { before: 'preview_ready', after: 'failed' },
            },
          },
          client,
        );
      });
    } catch {
      // Never mask the original failure notice if secondary error logging fails.
    }
  }
}
