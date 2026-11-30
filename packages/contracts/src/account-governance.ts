import { z } from 'zod';
import { accountRoles, type AccountRole } from './incident-management';

export const accountStatuses = ['active', 'blocked', 'deactivated'] as const;
export type AccountStatus = (typeof accountStatuses)[number];

export const adminAccountQuerySchema = z
  .object({
    query: z.string().trim().max(120).optional(),
    role: z.enum(accountRoles).optional(),
    accountStatus: z.enum(accountStatuses).optional(),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export const updateAccountRoleSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    role: z.enum(accountRoles),
    displayLabel: z.string().trim().max(80).nullable().optional(),
    reason: z.string().trim().min(3).max(300).optional(),
  })
  .strict();

export const updateAccountStatusSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    accountStatus: z.enum(accountStatuses),
    reason: z.string().trim().min(3).max(300),
  })
  .strict();

export type AdminAccountQuery = z.infer<typeof adminAccountQuerySchema>;
export type UpdateAccountRoleInput = z.infer<typeof updateAccountRoleSchema>;
export type UpdateAccountStatusInput = z.infer<typeof updateAccountStatusSchema>;

export interface AdminAccountSummary {
  userId: string;
  accountHint: string;
  displayLabel: string | null;
  role: AccountRole;
  accountStatus: AccountStatus;
  statusReason: string | null;
  grantedBy: string | null;
  statusChangedBy: string | null;
  statusChangedAt: string | null;
  revision: number;
  updatedAt: string | null;
}

/**
 * Masks an account email so administrators can tell accounts apart without
 * exposing complete personal email addresses in lists or audit logs.
 */
export function formatAccountHint(
  email: string | null | undefined,
  userId: string,
): string {
  const shortId = userId.slice(0, 8);
  if (!email) return `Cuenta ${shortId}`;
  const atIndex = email.indexOf('@');
  if (atIndex <= 0) return `Cuenta ${shortId}`;
  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);
  if (local.length <= 2) {
    return `${local[0] ?? '*'}***@${domain} (${shortId})`;
  }
  const prefix = local.slice(0, Math.min(3, local.length - 1));
  const suffix = local.slice(-1);
  return `${prefix}***${suffix}@${domain} (${shortId})`;
}
