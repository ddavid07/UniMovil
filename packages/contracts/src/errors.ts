import { z } from 'zod';
import { auditReasonCodes } from './incident-management';

export const apiErrorCategorySchema = z.enum([
  'network',
  'server',
  'permission',
  'validation',
  'not_found',
  'conflict',
  'expired',
  'rate_limit',
  'unknown',
]);
export type ApiErrorCategory = z.infer<typeof apiErrorCategorySchema>;
export const apiErrorResponseSchema = z.strictObject({
  code: z.string().regex(/^[A-Z][A-Z0-9_]{0,63}$/),
  category: apiErrorCategorySchema,
  message: z.string().trim().min(1).max(300),
  retryable: z.boolean(),
  requestId: z.string().trim().min(1).max(128).optional(),
});
export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;

const messages: Record<ApiErrorCategory, string> = {
  network: 'No se recibió respuesta a tiempo. Comprueba la conexión.',
  server:
    'El servicio no completó la solicitud. Comprueba el resultado antes de continuar.',
  permission: 'Acceso denegado. Revisa tu sesión y tus permisos.',
  validation: 'Solicitud no válida. Revisa los datos introducidos.',
  not_found: 'No se encontró el recurso. Actualiza la lista.',
  conflict:
    'Hay un conflicto con el estado actual. Revisa los datos antes de continuar.',
  expired: 'La vigencia ha terminado. Consulta la fuente actualizada.',
  rate_limit: 'Demasiadas solicitudes. Espera antes de continuar.',
  unknown: 'No se pudo completar la operación. Comprueba el resultado.',
};
export function categoryForStatus(status: number): ApiErrorCategory {
  if (status === 0 || status === 408 || status === 504) return 'network';
  if (status === 401 || status === 403) return 'permission';
  if (status === 404) return 'not_found';
  if (status === 409 || status === 412) return 'conflict';
  if (status === 429) return 'rate_limit';
  if (status >= 500) return 'server';
  if (status >= 400) return 'validation';
  return 'unknown';
}

// Rebuild from trusted constants. Never interpolate an exception or an upstream response.
export function normalizeApiError(status: number, payload?: unknown): ApiErrorResponse {
  const category = categoryForStatus(status);
  const supplied =
    payload && typeof payload === 'object' && 'code' in payload
      ? payload.code
      : undefined;
  const code =
    auditReasonCodes.find((value) => value === supplied) ?? category.toUpperCase();
  return {
    code,
    category,
    message: messages[category],
    retryable: ['network', 'server', 'rate_limit'].includes(category),
  };
}
