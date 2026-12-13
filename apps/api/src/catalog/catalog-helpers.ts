import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type {
  AuditAction,
  AuditEntityType,
  AuditFieldChange,
  AuditReasonCode,
  CatalogCoordinates,
} from '@unimovil/contracts';
import type { AuthenticatedUser } from '../auth/auth.service';
import type { DatabaseService } from '../database/database.service';
import type { IncidentAuditService } from '../incidents/incident-audit.service';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHECKED_AT_CLOCK_SKEW_MS = 5 * 60_000;

export function assertUuid(value: string, fieldLabel: string): string {
  if (!UUID_PATTERN.test(value)) {
    throw new BadRequestException(`El identificador de ${fieldLabel} no es válido.`);
  }
  return value;
}

export function toIsoTimestamp(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

export function toOptionalIsoTimestamp(value: Date | string | null): string | null {
  return value === null ? null : toIsoTimestamp(value);
}

export function toOptionalCoordinates(
  latitude: number | string | null,
  longitude: number | string | null,
): CatalogCoordinates | null {
  if (latitude === null || longitude === null) return null;
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
  return { latitude: lat, longitude: lng };
}

export function assertCheckedAtNotInFuture(
  checkedAtIso: string,
  sourceExpiresAtIso?: string | null,
): { checkedAt: string; sourceExpiresAt: string | null } {
  const checkedMs = Date.parse(checkedAtIso);
  if (Number.isNaN(checkedMs)) {
    throw new BadRequestException('La fecha de comprobación no es válida.');
  }
  if (checkedMs > Date.now() + CHECKED_AT_CLOCK_SKEW_MS) {
    throw new BadRequestException(
      'La fecha de comprobación no puede situarse en el futuro.',
    );
  }
  if (sourceExpiresAtIso) {
    const expiresMs = Date.parse(sourceExpiresAtIso);
    if (Number.isNaN(expiresMs) || expiresMs <= checkedMs) {
      throw new BadRequestException(
        'La fecha de vigencia indicada por la fuente debe ser posterior a la comprobación.',
      );
    }
  }
  return {
    checkedAt: new Date(checkedMs).toISOString(),
    sourceExpiresAt: sourceExpiresAtIso
      ? new Date(Date.parse(sourceExpiresAtIso)).toISOString()
      : null,
  };
}

export class RejectedGovernanceActionError extends Error {
  constructor(
    readonly reasonCode: AuditReasonCode,
    readonly httpError: Error,
    readonly revision: number | null = null,
  ) {
    super(httpError.message);
  }
}

export async function runAuditedMutation<T>(options: {
  database: DatabaseService;
  audit: IncidentAuditService;
  actor: AuthenticatedUser;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  operation: (client: PoolClient) => Promise<{
    result: T;
    entityId?: string;
    revision?: number | null;
    changes?: Readonly<Record<string, AuditFieldChange>>;
  }>;
}): Promise<T> {
  try {
    return await options.database.withServerTransaction(async (client) => {
      const outcome = await options.operation(client);
      await options.audit.recordEvent(
        {
          actorId: options.actor.id,
          actorRole: options.actor.role,
          action: options.action,
          outcome: 'success',
          entityType: options.entityType,
          entityId: outcome.entityId ?? options.entityId,
          incidentRevision: outcome.revision ?? null,
          changes: outcome.changes,
        },
        client,
      );
      return outcome.result;
    });
  } catch (error) {
    if (error instanceof RejectedGovernanceActionError) {
      await options.audit.recordRejectedAttempt({
        actorId: options.actor.id,
        actorRole: options.actor.role,
        action: options.action,
        reasonCode: error.reasonCode,
        entityType: options.entityType,
        entityId: options.entityId,
        incidentRevision: error.revision,
      });
      throw Object.assign(error.httpError, { businessCode: error.reasonCode });
    }
    throw error;
  }
}

export function rejectedNotFound(message: string): RejectedGovernanceActionError {
  return new RejectedGovernanceActionError('NOT_FOUND', new NotFoundException(message));
}
