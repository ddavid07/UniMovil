import {
  boolean,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

const authSchema = pgSchema('auth');
const authUsers = authSchema.table('users', {
  id: uuid('id').primaryKey(),
});

export const appSchema = pgSchema('unimovil');

const geographyPoint = customType<{
  data: { latitude: number; longitude: number };
  driverData: string;
}>({
  dataType: () => 'extensions.geography(Point,4326)',
  toDriver: ({ latitude, longitude }) => `SRID=4326;POINT(${longitude} ${latitude})`,
  fromDriver: (value) => {
    const match = /^SRID=4326;POINT\((-?[\d.]+) (-?[\d.]+)\)$/.exec(value);
    if (!match) throw new Error('Invalid PostGIS geography value.');
    return { longitude: Number(match[1]), latitude: Number(match[2]) };
  },
});

export const profiles = appSchema.table('profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => authUsers.id, { onDelete: 'cascade' }),
  relationship: text('relationship'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const accountRoles = appSchema.table('account_roles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => authUsers.id, { onDelete: 'cascade' }),
  role: text('role').notNull(),
  displayLabel: text('display_label'),
  grantedBy: uuid('granted_by').references(() => authUsers.id, {
    onDelete: 'set null',
  }),
  accountStatus: text('account_status').notNull().default('active'),
  statusReason: text('status_reason'),
  statusChangedBy: uuid('status_changed_by').references(() => authUsers.id, {
    onDelete: 'set null',
  }),
  statusChangedAt: timestamp('status_changed_at', { withTimezone: true }),
  revision: integer('revision').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const favorites = appSchema.table(
  'favorites',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('favorites_owner_resource_idx').on(
      table.userId,
      table.resourceType,
      table.resourceId,
    ),
    index('favorites_owner_created_idx').on(table.userId, table.createdAt),
  ],
);

export const webSessions = appSchema.table(
  'web_sessions',
  {
    sessionHash: text('session_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    credentialsCiphertext: text('credentials_ciphertext').notNull(),
    accessTokenExpiresAt: timestamp('access_token_expires_at', {
      withTimezone: true,
    }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('web_sessions_expiry_idx').on(table.expiresAt)],
);

export const storageCleanupQueue = appSchema.table(
  'storage_cleanup_queue',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    storagePath: text('storage_path').notNull().unique(),
    attempts: integer('attempts').notNull().default(0),
    lastAttemptAt: timestamp('last_attempt_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('storage_cleanup_created_idx').on(table.createdAt)],
);

export const incidents = appSchema.table(
  'incidents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    publicId: text('public_id').notNull().unique(),
    ownerId: uuid('owner_id').references(() => authUsers.id, {
      onDelete: 'cascade',
    }),
    idempotencyKey: text('idempotency_key'),
    requestHash: text('request_hash'),
    category: text('category').notNull(),
    description: text('description').notNull(),
    perceivedPriority: text('perceived_priority'),
    managementPriority: text('management_priority'),
    assignedTo: uuid('assigned_to').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    operationalStatus: text('operational_status').notNull().default('received'),
    visibility: text('visibility').notNull().default('private'),
    publicSummary: text('public_summary'),
    approximateZone: text('approximate_zone'),
    duplicateOfIncidentId: uuid('duplicate_of_incident_id').references(
      (): AnyPgColumn => incidents.id,
      { onDelete: 'set null' },
    ),
    closureReason: text('closure_reason'),
    revision: integer('revision').notNull().default(1),
    publishedRevision: integer('published_revision'),
    location: geographyPoint('location').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('incidents_owner_idempotency_idx').on(
      table.ownerId,
      table.idempotencyKey,
    ),
    index('incidents_public_status_idx').on(
      table.visibility,
      table.operationalStatus,
      table.updatedAt,
    ),
    index('incidents_management_queue_idx').on(
      table.operationalStatus,
      table.updatedAt,
      table.createdAt,
    ),
    index('incidents_location_idx').using('gist', table.location),
  ],
);

export const incidentAttachments = appSchema.table(
  'incident_attachments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    incidentId: uuid('incident_id')
      .notNull()
      .references(() => incidents.id, { onDelete: 'cascade' }),
    storagePath: text('storage_path').notNull().unique(),
    contentType: text('content_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    sha256: text('sha256').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('incident_attachments_incident_idx').on(table.incidentId)],
);

export const incidentStatusHistory = appSchema.table(
  'incident_status_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    incidentId: uuid('incident_id')
      .notNull()
      .references(() => incidents.id, { onDelete: 'cascade' }),
    fromStatus: text('from_status').notNull(),
    toStatus: text('to_status').notNull(),
    actorId: uuid('actor_id').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    closureKind: text('closure_kind'),
    reason: text('reason'),
    informantResponse: text('informant_response'),
    incidentRevision: integer('incident_revision').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('incident_status_history_incident_idx').on(table.incidentId, table.createdAt),
  ],
);

export const incidentConfirmations = appSchema.table(
  'incident_confirmations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    incidentId: uuid('incident_id')
      .notNull()
      .references(() => incidents.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    outcome: text('outcome').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('incident_confirmations_incident_user_idx').on(
      table.incidentId,
      table.userId,
    ),
    index('incident_confirmations_incident_updated_idx').on(
      table.incidentId,
      table.updatedAt,
    ),
  ],
);

export const incidentAuditEvents = appSchema.table(
  'incident_audit_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
    actorId: uuid('actor_id').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    outcome: text('outcome').notNull(),
    reasonCode: text('reason_code'),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    incidentRevision: integer('incident_revision'),
    changes: jsonb('changes').$type<Record<string, unknown>>().notNull().default({}),
  },
  (table) => [
    index('incident_audit_occurred_idx').on(table.occurredAt, table.id),
    index('incident_audit_actor_idx').on(table.actorId, table.occurredAt),
    index('incident_audit_entity_idx').on(
      table.entityType,
      table.entityId,
      table.occurredAt,
    ),
    index('incident_audit_action_idx').on(table.action, table.occurredAt),
  ],
);

export const publicIncidents = appSchema
  .view('public_incidents', {
    publicId: text('public_id'),
    category: text('category'),
    description: text('description'),
    approximateZone: text('approximate_zone'),
    operationalStatus: text('operational_status'),
    updatedAt: timestamp('updated_at', { withTimezone: true }),
    latitude: text('latitude'),
    longitude: text('longitude'),
  })
  .existing();

export const notices = appSchema.table(
  'notices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    publicId: text('public_id').notNull().unique(),
    title: text('title').notNull(),
    summary: text('summary').notNull(),
    body: text('body').notNull(),
    category: text('category').notNull(),
    priority: text('priority').notNull(),
    status: text('status').notNull().default('draft'),
    affectedZone: text('affected_zone').notNull(),
    placeId: text('place_id'),
    transitLine: text('transit_line'),
    location: geographyPoint('location'),
    sourceName: text('source_name').notNull(),
    sourceReference: text('source_reference'),
    isRestriction: boolean('is_restriction').notNull().default(false),
    affectsRouting: boolean('affects_routing').notNull().default(false),
    routeImpactNote: text('route_impact_note'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    updatedBy: uuid('updated_by').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    publishedBy: uuid('published_by').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    withdrawnBy: uuid('withdrawn_by').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    withdrawnAt: timestamp('withdrawn_at', { withTimezone: true }),
    withdrawalReason: text('withdrawal_reason'),
    revision: integer('revision').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('notices_public_active_idx').on(
      table.status,
      table.startsAt,
      table.expiresAt,
      table.priority,
      table.updatedAt,
    ),
    index('notices_admin_queue_idx').on(table.status, table.priority, table.updatedAt),
    index('notices_location_idx').using('gist', table.location),
  ],
);

export const publicNotices = appSchema
  .view('public_notices', {
    publicId: text('public_id'),
    title: text('title'),
    summary: text('summary'),
    body: text('body'),
    category: text('category'),
    priority: text('priority'),
    affectedZone: text('affected_zone'),
    placeId: text('place_id'),
    transitLine: text('transit_line'),
    latitude: text('latitude'),
    longitude: text('longitude'),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }),
    sourceName: text('source_name'),
    isRestriction: boolean('is_restriction'),
    affectsRouting: boolean('affects_routing'),
    routeImpactNote: text('route_impact_note'),
  })
  .existing();

export const catalogCategories = appSchema.table(
  'catalog_categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    description: text('description'),
    iconKey: text('icon_key'),
    iconText: text('icon_text').notNull().default('P'),
    displayOrder: integer('display_order').notNull().default(100),
    status: text('status').notNull().default('draft'),
    hasPendingChanges: boolean('has_pending_changes').notNull().default(false),
    publishedSnapshot: jsonb('published_snapshot'),
    reviewedBy: uuid('reviewed_by').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    publishedBy: uuid('published_by').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    deactivatedBy: uuid('deactivated_by').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    deactivatedAt: timestamp('deactivated_at', { withTimezone: true }),
    deactivationReason: text('deactivation_reason'),
    revision: integer('revision').notNull().default(1),
    publishedRevision: integer('published_revision'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('catalog_categories_order_idx').on(table.status, table.displayOrder),
  ],
);

export const catalogPlaces = appSchema.table(
  'catalog_places',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    publicId: text('public_id').notNull().unique(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => catalogCategories.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    description: text('description'),
    aliases: jsonb('aliases').notNull().default([]),
    accessNotes: text('access_notes'),
    location: geographyPoint('location').notNull(),
    sourceName: text('source_name').notNull(),
    sourceReference: text('source_reference'),
    sourceLicense: text('source_license'),
    checkedAt: timestamp('checked_at', { withTimezone: true }).notNull(),
    sourceExpiresAt: timestamp('source_expires_at', { withTimezone: true }),
    status: text('status').notNull().default('draft'),
    hasPendingChanges: boolean('has_pending_changes').notNull().default(false),
    publishedSnapshot: jsonb('published_snapshot'),
    syncErrorMessage: text('sync_error_message'),
    lastSyncErrorAt: timestamp('last_sync_error_at', { withTimezone: true }),
    publishedBy: uuid('published_by').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    deactivatedBy: uuid('deactivated_by').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    deactivatedAt: timestamp('deactivated_at', { withTimezone: true }),
    deactivationReason: text('deactivation_reason'),
    revision: integer('revision').notNull().default(1),
    publishedRevision: integer('published_revision'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('catalog_places_status_category_idx').on(
      table.status,
      table.categoryId,
      table.updatedAt,
    ),
    index('catalog_places_checked_at_idx').on(table.checkedAt),
    index('catalog_places_location_idx').using('gist', table.location),
  ],
);

export const accessibilityResources = appSchema.table(
  'accessibility_resources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    publicId: text('public_id').notNull().unique(),
    placeId: uuid('place_id').references(() => catalogPlaces.id, {
      onDelete: 'set null',
    }),
    resourceType: text('resource_type').notNull(),
    title: text('title').notNull(),
    affectedScope: text('affected_scope').notNull(),
    operationalNote: text('operational_note'),
    location: geographyPoint('location'),
    certaintyStatus: text('certainty_status').notNull().default('unknown'),
    sourceName: text('source_name').notNull(),
    sourceKind: text('source_kind').notNull(),
    evidenceReference: text('evidence_reference'),
    sourceReference: text('source_reference'),
    sourceLicense: text('source_license'),
    checkedAt: timestamp('checked_at', { withTimezone: true }).notNull(),
    sourceExpiresAt: timestamp('source_expires_at', { withTimezone: true }),
    restrictionSummary: text('restriction_summary'),
    restrictionStartsAt: timestamp('restriction_starts_at', { withTimezone: true }),
    restrictionExpiresAt: timestamp('restriction_expires_at', { withTimezone: true }),
    status: text('status').notNull().default('draft'),
    hasPendingChanges: boolean('has_pending_changes').notNull().default(false),
    publishedSnapshot: jsonb('published_snapshot'),
    syncErrorMessage: text('sync_error_message'),
    lastSyncErrorAt: timestamp('last_sync_error_at', { withTimezone: true }),
    reviewedBy: uuid('reviewed_by').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    publishedBy: uuid('published_by').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    deactivatedBy: uuid('deactivated_by').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    deactivatedAt: timestamp('deactivated_at', { withTimezone: true }),
    deactivationReason: text('deactivation_reason'),
    revision: integer('revision').notNull().default(1),
    publishedRevision: integer('published_revision'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('accessibility_resources_status_certainty_idx').on(
      table.status,
      table.certaintyStatus,
      table.checkedAt,
    ),
    index('accessibility_resources_place_idx').on(table.placeId),
    index('accessibility_resources_location_idx').using('gist', table.location),
  ],
);

export const catalogDataSources = appSchema.table('catalog_data_sources', {
  id: uuid('id').primaryKey().defaultRandom(),
  datasetKey: text('dataset_key').notNull().unique(),
  displayName: text('display_name').notNull(),
  domain: text('domain').notNull(),
  sourceName: text('source_name').notNull(),
  acquisitionMethod: text('acquisition_method').notNull(),
  license: text('license'),
  validityDays: integer('validity_days'),
  lastUpdatedAt: timestamp('last_updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
  syncStatus: text('sync_status').notNull().default('ok'),
  lastErrorSummary: text('last_error_summary'),
  lastErrorAt: timestamp('last_error_at', { withTimezone: true }),
  revision: integer('revision').notNull().default(1),
  updatedBy: uuid('updated_by').references(() => authUsers.id, {
    onDelete: 'set null',
  }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userPreferences = appSchema.table('user_preferences', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => authUsers.id, { onDelete: 'cascade' }),
  preferredModes: text('preferred_modes')
    .array()
    .notNull()
    .default(['walking', 'transit']),
  mobilityPriority: text('mobility_priority').notNull().default('fastest'),
  notifyFavorites: boolean('notify_favorites').notNull().default(true),
  notifyOwnIncidents: boolean('notify_own_incidents').notNull().default(true),
  notifyGeneralAlerts: boolean('notify_general_alerts').notNull().default(false),
  quietHoursEnabled: boolean('quiet_hours_enabled').notNull().default(false),
  quietHoursStart: text('quiet_hours_start').default('22:00'),
  quietHoursEnd: text('quiet_hours_end').default('08:00'),
  language: text('language').notNull().default('es'),
  distanceUnit: text('distance_unit').notNull().default('metric'),
  timeFormat: text('time_format').notNull().default('24h'),
  saveRecentHistory: boolean('save_recent_history').notNull().default(true),
  revision: integer('revision').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const savedRoutes = appSchema.table(
  'saved_routes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    originKind: text('origin_kind').notNull(),
    originRef: text('origin_ref'),
    originLabel: text('origin_label').notNull(),
    originLatitude: doublePrecision('origin_latitude'),
    originLongitude: doublePrecision('origin_longitude'),
    destinationKind: text('destination_kind').notNull(),
    destinationRef: text('destination_ref'),
    destinationLabel: text('destination_label').notNull(),
    destinationLatitude: doublePrecision('destination_latitude'),
    destinationLongitude: doublePrecision('destination_longitude'),
    preferredMode: text('preferred_mode').notNull().default('walking'),
    revision: integer('revision').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('saved_routes_owner_updated_idx').on(table.userId, table.updatedAt, table.id),
  ],
);

export const recentHistory = appSchema.table(
  'recent_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    entryType: text('entry_type').notNull(),
    queryText: text('query_text'),
    originKind: text('origin_kind'),
    originRef: text('origin_ref'),
    originLabel: text('origin_label'),
    originLatitude: doublePrecision('origin_latitude'),
    originLongitude: doublePrecision('origin_longitude'),
    destinationKind: text('destination_kind'),
    destinationRef: text('destination_ref'),
    destinationLabel: text('destination_label'),
    destinationLatitude: doublePrecision('destination_latitude'),
    destinationLongitude: doublePrecision('destination_longitude'),
    preferredMode: text('preferred_mode'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('recent_history_owner_created_idx').on(
      table.userId,
      table.createdAt,
      table.id,
    ),
  ],
);

export const notificationDevices = appSchema.table(
  'notification_devices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    installationId: text('installation_id').notNull(),
    platform: text('platform').notNull(),
    permissionStatus: text('permission_status').notNull(),
    tokenSha256: text('token_sha256'),
    tokenHint: text('token_hint'),
    label: text('label'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('notification_devices_user_installation_unique').on(
      table.userId,
      table.installationId,
    ),
    index('notification_devices_owner_active_idx').on(
      table.userId,
      table.permissionStatus,
      table.expiresAt,
    ),
  ],
);

export const notificationEvents = appSchema.table(
  'notification_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    eventKey: text('event_key').notNull(),
    category: text('category').notNull(),
    reasonLabel: text('reason_label').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    deliveryStatus: text('delivery_status').notNull(),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('notification_events_user_event_key_unique').on(
      table.userId,
      table.eventKey,
    ),
    index('notification_events_owner_created_idx').on(
      table.userId,
      table.createdAt,
      table.id,
    ),
  ],
);
