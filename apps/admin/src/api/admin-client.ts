import {
  apiErrorResponseSchema,
  normalizeApiError,
  type ApiErrorResponse,
} from '@unimovil/contracts';
import type {
  AccountRole,
  AccountStatus,
  AdminAccessibilityQuery,
  AdminAccessibilityResource,
  AdminAccountQuery,
  AdminAccountSummary,
  AdminCatalogCategory,
  AdminCatalogPlace,
  AdminCategoryQuery,
  AdminDataHealthQuery,
  AdminDataHealthRecord,
  AdminDataSourceSummary,
  AdminIncidentDetail,
  AdminIncidentPublicationInput,
  AdminIncidentQueueQuery,
  AdminIncidentSummary,
  AdminIncidentTransitionInput,
  AdminIncidentUpdateInput,
  AdminNoticeQueueQuery,
  AdminNoticeSummary,
  AdminPlaceQuery,
  AdminTransitEntitiesQuery,
  AdminTransitLine,
  AdminTransitStop,
  ApplyGtfsImportInput,
  AuditEventRecord,
  AuditQueryInput,
  CreateAccessibilityResourceInput,
  CreateAdminNoticeInput,
  CreateCatalogCategoryInput,
  CreateCatalogPlaceInput,
  CreateManualTransitLineInput,
  CreateManualTransitStopInput,
  ManagerSummary,
  PublishAdminNoticeInput,
  RecordTransitSourceCheckInput,
  SetTransitLocalStatusInput,
  TransitImportRunSummary,
  TransitSourceHealthSummary,
  UpdateAccessibilityResourceInput,
  UpdateAccountRoleInput,
  UpdateAccountStatusInput,
  UpdateAdminNoticeInput,
  UpdateCatalogCategoryInput,
  UpdateCatalogPlaceInput,
  UpdateDataSourceStatusInput,
  UpdateManualTransitLineInput,
  UpdateManualTransitStopInput,
  WithdrawAdminNoticeInput,
} from '@unimovil/contracts';

export interface SessionUser {
  id: string;
  email: string | null;
  role: AccountRole;
  accountStatus?: AccountStatus;
}

const businessMessages: Record<string, string> = {
  CATEGORY_IN_USE: 'Categoría en uso. Reasigna sus lugares antes de desactivarla.',
  LAST_ADMIN_PROTECTED:
    'No puedes desactivar al último administrador activo. Asigna otro administrador primero.',
  CONFLICT_REVISION:
    'El registro ha cambiado. Consulta la versión actual y revisa tus cambios.',
  GTFS_IMMUTABLE_SOURCE:
    'Los datos de EMT GTFS proceden de una importación. Revisa la fuente.',
};
export class AdminApiError extends Error {
  readonly category: ApiErrorResponse['category'];
  readonly code: string;
  readonly retryable: boolean;
  constructor(
    readonly status: number,
    payload: unknown,
    readOnly: boolean,
  ) {
    const parsed = apiErrorResponseSchema.safeParse(payload);
    const safe = normalizeApiError(status, payload);
    super(businessMessages[safe.code] ?? safe.message);
    this.category = safe.category;
    this.code = safe.code;
    this.retryable =
      readOnly && safe.retryable && (!parsed.success || parsed.data.retryable);
  }
}
export function adminFailure(cause: unknown): AdminApiError {
  return cause instanceof AdminApiError
    ? cause
    : new AdminApiError(200, undefined, false);
}
export function resolveApiBaseUrl(configured?: string): string {
  const value = configured?.trim();
  return value ? value.replace(/\/+$/, '') : '/api';
}

const API_BASE_URL = resolveApiBaseUrl(import.meta.env?.VITE_API_URL);

async function sendRequest(fetchImpl: typeof fetch, url: string, init: RequestInit) {
  const readOnly = !init.method || init.method === 'GET';
  let response: Response;
  try {
    response = await fetchImpl(url, init);
  } catch {
    if (init.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    throw new AdminApiError(0, undefined, readOnly);
  }
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    throw new AdminApiError(response.status, payload, readOnly);
  }
  return response;
}

async function apiJson<T>(
  path: string,
  init: RequestInit = {},
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const response = await sendRequest(fetchImpl, `${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });
  if (response.status === 204) return undefined as T;
  try {
    return (await response.json()) as T;
  } catch {
    throw new AdminApiError(502, undefined, !init.method || init.method === 'GET');
  }
}

function buildSearchParams(
  entries: Record<string, string | number | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(entries)) {
    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  }
  const encoded = params.toString();
  return encoded ? `?${encoded}` : '';
}

export const adminApiClient = {
  getSession(fetchImpl?: typeof fetch) {
    return apiJson<{ user: SessionUser | null }>('/auth/session', {}, fetchImpl);
  },

  signIn(email: string, password: string, fetchImpl?: typeof fetch) {
    return apiJson<{ user: SessionUser }>(
      '/auth/sign-in',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      fetchImpl,
    );
  },

  signOut(fetchImpl?: typeof fetch) {
    return apiJson<void>('/auth/sign-out', { method: 'POST' }, fetchImpl);
  },

  listManagers(fetchImpl?: typeof fetch) {
    return apiJson<{ managers: ManagerSummary[] }>('/admin/managers', {}, fetchImpl);
  },

  listIncidents(query: Partial<AdminIncidentQueueQuery>, fetchImpl?: typeof fetch) {
    const suffix = buildSearchParams({
      status: query.status,
      category: query.category,
      assignedTo: query.assignedTo,
      visibility: query.visibility,
      includeClosedOrResolved: query.includeClosedOrResolved,
      page: query.page,
      limit: query.limit,
    });
    return apiJson<{
      incidents: AdminIncidentSummary[];
      page: number;
      limit: number;
      total: number;
    }>(`/admin/incidents${suffix}`, {}, fetchImpl);
  },

  getIncidentDetail(incidentId: string, fetchImpl?: typeof fetch) {
    return apiJson<{ incident: AdminIncidentDetail }>(
      `/admin/incidents/${encodeURIComponent(incidentId)}`,
      {},
      fetchImpl,
    );
  },

  updateIncident(
    incidentId: string,
    payload: AdminIncidentUpdateInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ incident: AdminIncidentDetail }>(
      `/admin/incidents/${encodeURIComponent(incidentId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      fetchImpl,
    );
  },

  transitionIncident(
    incidentId: string,
    payload: AdminIncidentTransitionInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ incident: AdminIncidentDetail }>(
      `/admin/incidents/${encodeURIComponent(incidentId)}/transitions`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      fetchImpl,
    );
  },

  moderatePublication(
    incidentId: string,
    payload: AdminIncidentPublicationInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ incident: AdminIncidentDetail }>(
      `/admin/incidents/${encodeURIComponent(incidentId)}/publication`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      fetchImpl,
    );
  },

  async fetchEvidenceBlob(
    incidentId: string,
    attachmentId: string,
    fetchImpl: typeof fetch = fetch,
  ): Promise<Blob> {
    const response = await sendRequest(
      fetchImpl,
      `${API_BASE_URL}/admin/incidents/${encodeURIComponent(incidentId)}/attachments/${encodeURIComponent(attachmentId)}`,
      { credentials: 'include' },
    );
    try {
      return await response.blob();
    } catch {
      throw new AdminApiError(502, undefined, true);
    }
  },

  listAuditEvents(query: Partial<AuditQueryInput>, fetchImpl?: typeof fetch) {
    const suffix = buildSearchParams({
      actorId: query.actorId,
      action: query.action,
      entityType: query.entityType,
      entityId: query.entityId,
      outcome: query.outcome,
      from: query.from,
      to: query.to,
      page: query.page,
      limit: query.limit,
    });
    return apiJson<{
      events: AuditEventRecord[];
      page: number;
      limit: number;
      total: number;
    }>(`/admin/audit-events${suffix}`, {}, fetchImpl);
  },

  listNotices(query: Partial<AdminNoticeQueueQuery>, fetchImpl?: typeof fetch) {
    const suffix = buildSearchParams({
      status: query.status,
      effectiveState: query.effectiveState,
      category: query.category,
      priority: query.priority,
      isRestriction: query.isRestriction,
      page: query.page,
      limit: query.limit,
    });
    return apiJson<{
      notices: AdminNoticeSummary[];
      page: number;
      limit: number;
      total: number;
    }>(`/admin/notices${suffix}`, {}, fetchImpl);
  },

  getNoticeDetail(noticeId: string, fetchImpl?: typeof fetch, signal?: AbortSignal) {
    return apiJson<{ notice: AdminNoticeSummary }>(
      `/admin/notices/${encodeURIComponent(noticeId)}`,
      signal ? { signal } : {},
      fetchImpl,
    );
  },

  createNotice(payload: CreateAdminNoticeInput, fetchImpl?: typeof fetch) {
    return apiJson<{ notice: AdminNoticeSummary }>(
      '/admin/notices',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      fetchImpl,
    );
  },

  updateNotice(
    noticeId: string,
    payload: UpdateAdminNoticeInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ notice: AdminNoticeSummary }>(
      `/admin/notices/${encodeURIComponent(noticeId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      fetchImpl,
    );
  },

  publishNotice(
    noticeId: string,
    payload: PublishAdminNoticeInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ notice: AdminNoticeSummary }>(
      `/admin/notices/${encodeURIComponent(noticeId)}/publish`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      fetchImpl,
    );
  },

  withdrawNotice(
    noticeId: string,
    payload: WithdrawAdminNoticeInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ notice: AdminNoticeSummary }>(
      `/admin/notices/${encodeURIComponent(noticeId)}/withdraw`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      fetchImpl,
    );
  },

  listCatalogCategories(
    query: Partial<AdminCategoryQuery> = {},
    fetchImpl?: typeof fetch,
  ) {
    const suffix = buildSearchParams({
      status: query.status,
      search: query.search,
      page: query.page,
      limit: query.limit,
    });
    return apiJson<{
      categories: AdminCatalogCategory[];
      page: number;
      limit: number;
      total: number;
    }>(`/admin/catalog/categories${suffix}`, {}, fetchImpl);
  },

  createCatalogCategory(payload: CreateCatalogCategoryInput, fetchImpl?: typeof fetch) {
    return apiJson<{ category: AdminCatalogCategory }>(
      '/admin/catalog/categories',
      { method: 'POST', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  updateCatalogCategory(
    categoryId: string,
    payload: UpdateCatalogCategoryInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ category: AdminCatalogCategory }>(
      `/admin/catalog/categories/${encodeURIComponent(categoryId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  publishCatalogCategory(
    categoryId: string,
    expectedRevision: number,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ category: AdminCatalogCategory }>(
      `/admin/catalog/categories/${encodeURIComponent(categoryId)}/publish`,
      { method: 'POST', body: JSON.stringify({ expectedRevision }) },
      fetchImpl,
    );
  },

  deactivateCatalogCategory(
    categoryId: string,
    expectedRevision: number,
    reason: string,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ category: AdminCatalogCategory }>(
      `/admin/catalog/categories/${encodeURIComponent(categoryId)}/deactivate`,
      { method: 'POST', body: JSON.stringify({ expectedRevision, reason }) },
      fetchImpl,
    );
  },

  listCatalogPlaces(query: Partial<AdminPlaceQuery> = {}, fetchImpl?: typeof fetch) {
    const suffix = buildSearchParams({
      status: query.status,
      categoryId: query.categoryId,
      overdueOnly: query.overdueOnly,
      search: query.search,
      page: query.page,
      limit: query.limit,
    });
    return apiJson<{
      places: AdminCatalogPlace[];
      page: number;
      limit: number;
      total: number;
    }>(`/admin/catalog/places${suffix}`, {}, fetchImpl);
  },

  getCatalogPlaceDetail(
    placeId: string,
    fetchImpl?: typeof fetch,
    signal?: AbortSignal,
  ) {
    return apiJson<{ place: AdminCatalogPlace }>(
      `/admin/catalog/places/${encodeURIComponent(placeId)}`,
      signal ? { signal } : {},
      fetchImpl,
    );
  },

  createCatalogPlace(payload: CreateCatalogPlaceInput, fetchImpl?: typeof fetch) {
    return apiJson<{ place: AdminCatalogPlace }>(
      '/admin/catalog/places',
      { method: 'POST', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  updateCatalogPlace(
    placeId: string,
    payload: UpdateCatalogPlaceInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ place: AdminCatalogPlace }>(
      `/admin/catalog/places/${encodeURIComponent(placeId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  publishCatalogPlace(
    placeId: string,
    expectedRevision: number,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ place: AdminCatalogPlace }>(
      `/admin/catalog/places/${encodeURIComponent(placeId)}/publish`,
      { method: 'POST', body: JSON.stringify({ expectedRevision }) },
      fetchImpl,
    );
  },

  deactivateCatalogPlace(
    placeId: string,
    expectedRevision: number,
    reason: string,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ place: AdminCatalogPlace }>(
      `/admin/catalog/places/${encodeURIComponent(placeId)}/deactivate`,
      { method: 'POST', body: JSON.stringify({ expectedRevision, reason }) },
      fetchImpl,
    );
  },

  listAccessibilityResources(
    query: Partial<AdminAccessibilityQuery> = {},
    fetchImpl?: typeof fetch,
  ) {
    const suffix = buildSearchParams({
      status: query.status,
      certaintyStatus: query.certaintyStatus,
      placeId: query.placeId,
      overdueOnly: query.overdueOnly,
      search: query.search,
      page: query.page,
      limit: query.limit,
    });
    return apiJson<{
      resources: AdminAccessibilityResource[];
      page: number;
      limit: number;
      total: number;
    }>(`/admin/catalog/accessibility${suffix}`, {}, fetchImpl);
  },

  getAccessibilityResourceDetail(
    resourceId: string,
    fetchImpl?: typeof fetch,
    signal?: AbortSignal,
  ) {
    return apiJson<{ resource: AdminAccessibilityResource }>(
      `/admin/catalog/accessibility/${encodeURIComponent(resourceId)}`,
      signal ? { signal } : {},
      fetchImpl,
    );
  },

  createAccessibilityResource(
    payload: CreateAccessibilityResourceInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ resource: AdminAccessibilityResource }>(
      '/admin/catalog/accessibility',
      { method: 'POST', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  updateAccessibilityResource(
    resourceId: string,
    payload: UpdateAccessibilityResourceInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ resource: AdminAccessibilityResource }>(
      `/admin/catalog/accessibility/${encodeURIComponent(resourceId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  publishAccessibilityResource(
    resourceId: string,
    expectedRevision: number,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ resource: AdminAccessibilityResource }>(
      `/admin/catalog/accessibility/${encodeURIComponent(resourceId)}/publish`,
      { method: 'POST', body: JSON.stringify({ expectedRevision }) },
      fetchImpl,
    );
  },

  deactivateAccessibilityResource(
    resourceId: string,
    expectedRevision: number,
    reason: string,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ resource: AdminAccessibilityResource }>(
      `/admin/catalog/accessibility/${encodeURIComponent(resourceId)}/deactivate`,
      { method: 'POST', body: JSON.stringify({ expectedRevision, reason }) },
      fetchImpl,
    );
  },

  getCatalogDataHealth(
    query: Partial<AdminDataHealthQuery> = {},
    fetchImpl?: typeof fetch,
  ) {
    const suffix = buildSearchParams({
      domain: query.domain,
      overdueOnly: query.overdueOnly,
      certaintyStatus: query.certaintyStatus,
      hasError: query.hasError,
      search: query.search,
      page: query.page,
      limit: query.limit,
    });
    return apiJson<{
      datasets: AdminDataSourceSummary[];
      records: AdminDataHealthRecord[];
      page: number;
      limit: number;
      total: number;
    }>(`/admin/catalog/data-health${suffix}`, {}, fetchImpl);
  },

  updateDataSourceHealth(
    datasetKey: string,
    payload: UpdateDataSourceStatusInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ dataset: AdminDataSourceSummary }>(
      `/admin/catalog/data-sources/${encodeURIComponent(datasetKey)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  listAdminAccounts(query: Partial<AdminAccountQuery> = {}, fetchImpl?: typeof fetch) {
    const suffix = buildSearchParams({
      query: query.query,
      role: query.role,
      accountStatus: query.accountStatus,
      page: query.page,
      limit: query.limit,
    });
    return apiJson<{
      accounts: AdminAccountSummary[];
      page: number;
      limit: number;
      total: number;
    }>(`/admin/accounts${suffix}`, {}, fetchImpl);
  },

  updateAdminAccountRole(
    userId: string,
    payload: UpdateAccountRoleInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ account: AdminAccountSummary }>(
      `/admin/accounts/${encodeURIComponent(userId)}/role`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  updateAdminAccountStatus(
    userId: string,
    payload: UpdateAccountStatusInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ account: AdminAccountSummary }>(
      `/admin/accounts/${encodeURIComponent(userId)}/status`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  listAdminTransitStops(
    query: Partial<AdminTransitEntitiesQuery> = {},
    fetchImpl?: typeof fetch,
  ) {
    const suffix = buildSearchParams({
      sourceKind: query.sourceKind,
      includeDeactivated: query.includeDeactivated,
      includeMissing: query.includeMissing,
      search: query.search,
      page: query.page,
      limit: query.limit,
    });
    return apiJson<{
      stops: AdminTransitStop[];
      total: number;
      page: number;
      limit: number;
    }>(`/admin/transit/stops${suffix}`, {}, fetchImpl);
  },

  createManualTransitStop(
    payload: CreateManualTransitStopInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ stop: AdminTransitStop }>(
      '/admin/transit/stops',
      { method: 'POST', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  updateManualTransitStop(
    stopId: string,
    payload: UpdateManualTransitStopInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ stop: AdminTransitStop }>(
      `/admin/transit/stops/${encodeURIComponent(stopId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  setTransitStopLocalStatus(
    stopId: string,
    payload: SetTransitLocalStatusInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ stop: AdminTransitStop }>(
      `/admin/transit/stops/${encodeURIComponent(stopId)}/local-status`,
      { method: 'POST', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  listAdminTransitLines(
    query: Partial<AdminTransitEntitiesQuery> = {},
    fetchImpl?: typeof fetch,
  ) {
    const suffix = buildSearchParams({
      sourceKind: query.sourceKind,
      includeDeactivated: query.includeDeactivated,
      includeMissing: query.includeMissing,
      search: query.search,
      page: query.page,
      limit: query.limit,
    });
    return apiJson<{
      lines: AdminTransitLine[];
      total: number;
      page: number;
      limit: number;
    }>(`/admin/transit/lines${suffix}`, {}, fetchImpl);
  },

  createManualTransitLine(
    payload: CreateManualTransitLineInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ line: AdminTransitLine }>(
      '/admin/transit/lines',
      { method: 'POST', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  updateManualTransitLine(
    lineId: string,
    payload: UpdateManualTransitLineInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ line: AdminTransitLine }>(
      `/admin/transit/lines/${encodeURIComponent(lineId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  setTransitLineLocalStatus(
    lineId: string,
    payload: SetTransitLocalStatusInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ line: AdminTransitLine }>(
      `/admin/transit/lines/${encodeURIComponent(lineId)}/local-status`,
      { method: 'POST', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  getTransitSourceHealth(fetchImpl?: typeof fetch) {
    return apiJson<{ health: TransitSourceHealthSummary }>(
      '/admin/transit/health',
      {},
      fetchImpl,
    );
  },

  recordTransitSourceCheck(
    payload: RecordTransitSourceCheckInput,
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ health: TransitSourceHealthSummary }>(
      '/admin/transit/health/check',
      { method: 'POST', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },

  listGtfsImports(fetchImpl?: typeof fetch) {
    return apiJson<{ imports: TransitImportRunSummary[] }>(
      '/admin/transit/imports',
      {},
      fetchImpl,
    );
  },

  previewGtfsImport(
    file: File,
    providerUpdatedAt?: string | null,
    fetchImpl?: typeof fetch,
  ) {
    const formData = new FormData();
    formData.append('file', file);
    if (providerUpdatedAt) {
      formData.append('providerUpdatedAt', providerUpdatedAt);
    }
    return apiJson<{ importRun: TransitImportRunSummary }>(
      '/admin/transit/imports/preview',
      { method: 'POST', body: formData },
      fetchImpl,
    );
  },

  applyGtfsImport(
    importRunId: string,
    payload: ApplyGtfsImportInput = {},
    fetchImpl?: typeof fetch,
  ) {
    return apiJson<{ importRun: TransitImportRunSummary }>(
      `/admin/transit/imports/${encodeURIComponent(importRunId)}/apply`,
      { method: 'POST', body: JSON.stringify(payload) },
      fetchImpl,
    );
  },
};
