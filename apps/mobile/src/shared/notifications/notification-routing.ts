import type { PersonalNotificationResourceType } from '@unimovil/contracts';

export function getNotificationHref(
  resourceType: PersonalNotificationResourceType,
  resourceId: string,
): string {
  const encodedId = encodeURIComponent(resourceId);
  return resourceType === 'notice'
    ? `/notices?noticeId=${encodedId}`
    : `/incidents?incidentId=${encodedId}`;
}

export function getNotificationTarget(data: unknown): {
  resourceType: PersonalNotificationResourceType;
  resourceId: string;
} | null {
  if (typeof data !== 'object' || data === null) return null;
  const candidate = data as Record<string, unknown>;
  if (
    (candidate.resourceType !== 'notice' && candidate.resourceType !== 'incident') ||
    typeof candidate.resourceId !== 'string' ||
    !candidate.resourceId.trim() ||
    candidate.resourceId.length > 160
  ) {
    return null;
  }
  return {
    resourceType: candidate.resourceType,
    resourceId: candidate.resourceId,
  };
}
