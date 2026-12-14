import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { Client } from 'pg';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import sharp from 'sharp';

const envText = await readFile('.env.local', 'utf8');
for (const line of envText.split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const separator = line.indexOf('=');
  process.env[line.slice(0, separator)] = line.slice(separator + 1);
}

const supabaseUrl = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const databaseUrl = process.env.MIGRATION_DATABASE_URL;
const apiUrl = `http://127.0.0.1:${process.env.API_PORT ?? '3001'}/api`;
if (!supabaseUrl || !anonKey || !serviceRoleKey || !databaseUrl) {
  throw new Error('Run npm run local:env before the local integration check.');
}
if (!['localhost', '127.0.0.1', '::1'].includes(new URL(supabaseUrl).hostname)) {
  throw new Error('This integration check only accepts a loopback Supabase URL.');
}

const admin = createSupabaseClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const anonymous = createSupabaseClient(supabaseUrl, anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const database = new Client({ connectionString: databaseUrl });
const accounts = [];

async function api(path, init = {}) {
  return fetch(`${apiUrl}${path}`, init);
}

async function json(response) {
  return response.json().catch(() => ({}));
}

async function createConfirmedAccount() {
  const suffix = randomUUID();
  const email = `unimovil-${suffix}@example.test`;
  const password = `Local-Test-${suffix.slice(0, 8)}-Aa9!`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  assert.ifError(error);
  accounts.push(data.user.id);
  const { data: sessionData, error: sessionError } =
    await anonymous.auth.signInWithPassword({
      email,
      password,
    });
  assert.ifError(sessionError);
  assert.ok(sessionData.session);
  return {
    id: data.user.id,
    email,
    password,
    accessToken: sessionData.session.access_token,
  };
}

function authHeaders(token) {
  return { Authorization: `Bearer ${token}` };
}

const privateTables = [
  'user_preferences',
  'saved_routes',
  'recent_history',
  'personal_notifications',
];

async function verifyPrivateRowPolicies(ownerId, otherId) {
  await database.query('BEGIN');
  try {
    await database.query('SET LOCAL ROLE authenticated');
    for (const actorId of [ownerId, otherId]) {
      await database.query(
        `SELECT set_config('request.jwt.claim.sub', $1, true),
                set_config('request.jwt.claim.role', 'authenticated', true),
                set_config('request.jwt.claims', $2, true)`,
        [actorId, JSON.stringify({ sub: actorId, role: 'authenticated' })],
      );
      for (const table of privateTables) {
        const rows = await database.query(
          `SELECT user_id FROM unimovil.${table} WHERE user_id = $1`,
          [ownerId],
        );
        if (actorId === ownerId) {
          assert.ok(
            rows.rowCount > 0,
            `Owner has a fixture in ${table} before deletion`,
          );
          continue;
        }
        assert.equal(rows.rowCount, 0, `RLS read isolation for ${table}`);
        // The inbox only grants authenticated users UPDATE on read_at.
        const column = table === 'personal_notifications' ? 'read_at' : 'user_id';
        const update = await database.query(
          `UPDATE unimovil.${table} SET ${column} = ${column} WHERE user_id = $1`,
          [ownerId],
        );
        assert.equal(update.rowCount, 0, `RLS update isolation for ${table}`);
        const deletion = await database.query(
          `DELETE FROM unimovil.${table} WHERE user_id = $1`,
          [ownerId],
        );
        assert.equal(deletion.rowCount, 0, `RLS delete isolation for ${table}`);
      }
    }
  } finally {
    await database.query('ROLLBACK');
  }
}

async function run() {
  await database.connect();
  const healthResponse = await api('/health');
  assert.equal(healthResponse.status, 200, 'API health endpoint responds');
  console.log('✓ API health');

  const publicResponse = await api('/incidents');
  assert.equal(
    publicResponse.status,
    200,
    'public incident feed is available anonymously',
  );
  const publicFeed = await json(publicResponse);
  assert.ok(
    publicFeed.incidents.some(
      (incident) => incident.publicId === 'local-demo-access-obstruction',
    ),
  );
  assert.ok(
    publicFeed.incidents.every((incident) =>
      Object.keys(incident).every((key) =>
        [
          'publicId',
          'category',
          'description',
          'approximateZone',
          'status',
          'updatedAt',
          'latitude',
          'longitude',
        ].includes(key),
      ),
    ),
  );
  const categoryFeed = await json(await api('/incidents?category=access_obstruction'));
  assert.ok(
    categoryFeed.incidents.every(
      (incident) => incident.category === 'access_obstruction',
    ),
  );
  const statusFeed = await json(await api('/incidents?status=under_review'));
  assert.ok(
    statusFeed.incidents.length > 0 &&
      statusFeed.incidents.every((incident) => incident.status === 'under_review'),
  );
  assert.equal((await api('/incidents?status=not-a-status')).status, 400);
  assert.equal((await api('/incidents?category=not-a-category')).status, 400);
  console.log('✓ public incident projection and anonymous access');

  const registrationEmail = `unimovil-${randomUUID()}@example.test`;
  const registrationPassword = `Local-Test-${randomUUID().slice(0, 8)}-Aa9!`;
  const registrationResponse = await api('/auth/sign-up', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: registrationEmail, password: registrationPassword }),
  });
  assert.equal(registrationResponse.status, 201);
  assert.equal((await json(registrationResponse)).confirmationRequired, true);
  const registrationUser = await database.query(
    'SELECT id, email_confirmed_at FROM auth.users WHERE email = $1',
    [registrationEmail],
  );
  assert.equal(registrationUser.rowCount, 1);
  assert.equal(registrationUser.rows[0].email_confirmed_at, null);
  const registrationUserId = registrationUser.rows[0].id;
  accounts.push(registrationUserId);
  const blockedLogin = await anonymous.auth.signInWithPassword({
    email: registrationEmail,
    password: registrationPassword,
  });
  assert.ok(blockedLogin.error, 'unconfirmed email cannot start an account session');
  const confirmation = await admin.auth.admin.updateUserById(registrationUserId, {
    email_confirm: true,
  });
  assert.ifError(confirmation.error);
  const confirmedLogin = await anonymous.auth.signInWithPassword({
    email: registrationEmail,
    password: registrationPassword,
  });
  assert.ifError(confirmedLogin.error);
  assert.ok(confirmedLogin.data.session);
  console.log('✓ registration requires email confirmation before account access');

  const noSession = await api('/me/favorites');
  assert.equal(noSession.status, 401, 'private API rejects anonymous requests');

  const first = await createConfirmedAccount();
  const second = await createConfirmedAccount();
  const profileResponse = await api('/me', { headers: authHeaders(first.accessToken) });
  assert.equal(profileResponse.status, 200);
  assert.equal((await json(profileResponse)).id, first.id);
  const profileUpdate = await api('/me', {
    method: 'PATCH',
    headers: { ...authHeaders(first.accessToken), 'Content-Type': 'application/json' },
    body: JSON.stringify({ relationship: 'student' }),
  });
  assert.equal(profileUpdate.status, 200, 'profile update succeeds for owner');
  assert.equal((await json(profileUpdate)).relationship, 'student');
  console.log('✓ account profile and ownership');

  const favoriteResponse = await api('/me/favorites', {
    method: 'POST',
    headers: { ...authHeaders(first.accessToken), 'Content-Type': 'application/json' },
    body: JSON.stringify({ resourceType: 'transit-stop', resourceId: 'smoke-stop' }),
  });
  assert.equal(favoriteResponse.status, 201);
  const favorite = await json(favoriteResponse);
  const firstFavorites = await json(
    await api('/me/favorites', { headers: authHeaders(first.accessToken) }),
  );
  const secondFavorites = await json(
    await api('/me/favorites', { headers: authHeaders(second.accessToken) }),
  );
  assert.ok(firstFavorites.favorites.some((item) => item.id === favorite.id));
  assert.equal(
    secondFavorites.favorites.length,
    0,
    'another account cannot read the favorite',
  );
  const crossDelete = await api(`/me/favorites/${favorite.id}`, {
    method: 'DELETE',
    headers: authHeaders(second.accessToken),
  });
  assert.equal(crossDelete.status, 204);
  const preservedFavorites = await json(
    await api('/me/favorites', { headers: authHeaders(first.accessToken) }),
  );
  assert.ok(preservedFavorites.favorites.some((item) => item.id === favorite.id));
  console.log('✓ favorite persistence and cross-account isolation');

  // Sprint 12: private preferences, saved routes, recent history and isolation
  const prefsAnonymous = await api('/me/preferences');
  assert.equal(
    prefsAnonymous.status,
    401,
    'personal preferences reject anonymous calls',
  );

  const initialPrefsRes = await api('/me/preferences', {
    headers: authHeaders(first.accessToken),
  });
  assert.equal(initialPrefsRes.status, 200);
  const initialPrefs = (await json(initialPrefsRes)).preferences;
  assert.equal(initialPrefs.language, 'es');
  assert.equal(initialPrefs.revision, 1);

  const patchedPrefsRes = await api('/me/preferences', {
    method: 'PATCH',
    headers: { ...authHeaders(first.accessToken), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      language: 'en',
      distanceUnit: 'imperial',
      notifyGeneralAlerts: true,
      quietHoursEnabled: true,
      quietHoursStart: '22:30',
      quietHoursEnd: '07:30',
      expectedRevision: initialPrefs.revision,
    }),
  });
  assert.equal(patchedPrefsRes.status, 200);
  const patchedPrefs = (await json(patchedPrefsRes)).preferences;
  assert.equal(patchedPrefs.revision, 2);
  assert.equal(patchedPrefs.language, 'en');

  const stalePrefsRes = await api('/me/preferences', {
    method: 'PATCH',
    headers: { ...authHeaders(first.accessToken), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mobilityPriority: 'fewest_transfers',
      expectedRevision: 1,
    }),
  });
  assert.equal(stalePrefsRes.status, 409, 'stale revision detects sync conflict');

  const secondPrefs = (
    await json(
      await api('/me/preferences', { headers: authHeaders(second.accessToken) }),
    )
  ).preferences;
  assert.equal(secondPrefs.language, 'es', 'account preferences remain isolated');

  const savedRouteRes = await api('/me/saved-routes', {
    method: 'POST',
    headers: { ...authHeaders(first.accessToken), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      label: 'Ruta a Informática',
      origin: { kind: 'stop', ref: 'emt-1', label: 'Ciudad Universitaria' },
      destination: { kind: 'place', ref: 'fdi', label: 'Facultad de Informática' },
      preferredMode: 'transit',
    }),
  });
  assert.equal(savedRouteRes.status, 201);
  const savedRoute = (await json(savedRouteRes)).route;

  const secondSavedRoutes = (
    await json(
      await api('/me/saved-routes', { headers: authHeaders(second.accessToken) }),
    )
  ).routes;
  assert.equal(secondSavedRoutes.length, 0, 'other account cannot see saved routes');
  const crossDeleteRoute = await api(`/me/saved-routes/${savedRoute.id}`, {
    method: 'DELETE',
    headers: authHeaders(second.accessToken),
  });
  assert.equal(crossDeleteRoute.status, 404, 'other account cannot delete saved route');

  const historyCreated = await api('/me/history', {
    method: 'POST',
    headers: { ...authHeaders(first.accessToken), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      entryType: 'search',
      queryText: 'Biblioteca María Zambrano',
    }),
  });
  assert.equal(historyCreated.status, 201);
  assert.equal((await json(historyCreated)).persisted, true);

  const personalDataRes = await api('/me/personal-data', {
    headers: authHeaders(first.accessToken),
  });
  assert.equal(personalDataRes.status, 200);
  const personalData = await json(personalDataRes);
  assert.equal(personalData.counts.savedRoutes, 1);
  assert.equal(personalData.counts.recentHistory, 1);
  assert.equal(personalData.counts.notifications, 0);

  const firstNotificationInsert = await database.query(
    `INSERT INTO unimovil.personal_notifications
       (user_id, event_key, category, event_type, resource_type, resource_id)
     VALUES ($1, $2, 'general', 'notice_published', 'notice', 'local-notice-first')
     RETURNING id`,
    [first.id, `integration:${randomUUID()}`],
  );
  const secondNotificationInsert = await database.query(
    `INSERT INTO unimovil.personal_notifications
       (user_id, event_key, category, event_type, resource_type, resource_id)
     VALUES ($1, $2, 'own_incidents', 'incident_status_changed', 'incident', 'local-incident-second')
     RETURNING id`,
    [second.id, `integration:${randomUUID()}`],
  );
  const firstNotificationId = firstNotificationInsert.rows[0].id;
  const secondNotificationId = secondNotificationInsert.rows[0].id;

  const firstInbox = await json(
    await api('/me/notifications', { headers: authHeaders(first.accessToken) }),
  );
  const secondInbox = await json(
    await api('/me/notifications', { headers: authHeaders(second.accessToken) }),
  );
  assert.equal(firstInbox.notifications.length, 1);
  assert.equal(firstInbox.notifications[0].id, firstNotificationId);
  assert.equal(secondInbox.notifications.length, 1);
  assert.equal(secondInbox.notifications[0].id, secondNotificationId);

  const crossReadNotification = await api(
    `/me/notifications/${firstNotificationId}/read`,
    { method: 'PATCH', headers: authHeaders(second.accessToken) },
  );
  assert.equal(crossReadNotification.status, 404);
  const crossDeleteNotification = await api(
    `/me/notifications/${firstNotificationId}`,
    { method: 'DELETE', headers: authHeaders(second.accessToken) },
  );
  assert.equal(crossDeleteNotification.status, 404);

  const readNotification = await api(`/me/notifications/${firstNotificationId}/read`, {
    method: 'PATCH',
    headers: authHeaders(first.accessToken),
  });
  assert.equal(readNotification.status, 200);
  assert.ok((await json(readNotification)).notification.readAt);
  const notificationOverview = await json(
    await api('/me/personal-data', { headers: authHeaders(first.accessToken) }),
  );
  assert.equal(notificationOverview.counts.notifications, 1);

  const clearFirstInbox = await api('/me/notifications', {
    method: 'DELETE',
    headers: authHeaders(first.accessToken),
  });
  assert.equal(clearFirstInbox.status, 204);
  assert.equal(
    (
      await json(
        await api('/me/notifications', { headers: authHeaders(first.accessToken) }),
      )
    ).notifications.length,
    0,
  );
  assert.equal(
    (
      await json(
        await api('/me/notifications', { headers: authHeaders(second.accessToken) }),
      )
    ).notifications.length,
    1,
    'clearing one account inbox leaves the other account unchanged',
  );
  console.log(
    '✓ Sprint 12 notification inbox, read state, deletion and account isolation',
  );
  console.log(
    '✓ Sprint 12 preferences sync, saved routes, history and cross-account isolation',
  );

  const browserLogin = await api('/auth/sign-in', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:8081' },
    body: JSON.stringify({ email: first.email, password: first.password }),
  });
  assert.equal(browserLogin.status, 200);
  const cookieHeader = browserLogin.headers.get('set-cookie');
  assert.ok(
    cookieHeader?.includes('HttpOnly') &&
      cookieHeader.includes('Secure') &&
      cookieHeader.includes('SameSite=Lax'),
  );
  const cookie = cookieHeader.split(';', 1)[0];
  const sessionId = cookie.slice(cookie.indexOf('=') + 1);
  const sessionHash = createHash('sha256').update(sessionId).digest('hex');
  await database.query(
    `UPDATE unimovil.web_sessions SET access_token_expires_at = now() - interval '1 minute'
     WHERE session_hash = $1`,
    [sessionHash],
  );
  const browserSession = await api('/auth/session', { headers: { Cookie: cookie } });
  assert.equal((await json(browserSession)).user.id, first.id);
  const refreshedSession = await database.query(
    'SELECT access_token_expires_at FROM unimovil.web_sessions WHERE session_hash = $1',
    [sessionHash],
  );
  assert.ok(refreshedSession.rows[0]?.access_token_expires_at.getTime() > Date.now());
  const csrfRejected = await api('/me/favorites', {
    method: 'POST',
    headers: {
      Cookie: cookie,
      Origin: 'https://attacker.invalid',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ resourceType: 'place', resourceId: 'attacker' }),
  });
  assert.ok(
    csrfRejected.status >= 400,
    'cookie-authenticated mutations reject an untrusted origin',
  );
  const browserLogout = await api('/auth/sign-out', {
    method: 'POST',
    headers: { Cookie: cookie, Origin: 'http://localhost:8081' },
  });
  assert.equal(browserLogout.status, 204);
  console.log('✓ browser BFF cookie, session and CSRF origin check');

  const recoveryRequests = await Promise.all([
    api('/auth/recovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: first.email }),
    }),
    api('/auth/recovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'not-registered@example.test' }),
    }),
  ]);
  const recoveryBodies = await Promise.all(recoveryRequests.map(json));
  assert.deepEqual(
    recoveryRequests.map((response) => response.status),
    [202, 202],
  );
  assert.equal(recoveryBodies[0].message, recoveryBodies[1].message);
  console.log('✓ password recovery response does not reveal account existence');

  const recoveryLink = await admin.auth.admin.generateLink({
    type: 'recovery',
    email: first.email,
  });
  assert.ifError(recoveryLink.error);
  const { data: recoverySession, error: recoveryError } =
    await anonymous.auth.verifyOtp({
      token_hash: recoveryLink.data.properties.hashed_token,
      type: 'recovery',
    });
  assert.ifError(recoveryError);
  assert.ok(recoverySession.session);
  const newPassword = `Recovered-${randomUUID().slice(0, 12)}-Aa9!`;
  const passwordUpdate = await api('/auth/update-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      accessToken: recoverySession.session.access_token,
      password: newPassword,
    }),
  });
  assert.equal(passwordUpdate.status, 204, 'valid recovery token can update password');
  const { data: renewedSession, error: newPasswordError } =
    await anonymous.auth.signInWithPassword({
      email: first.email,
      password: newPassword,
    });
  assert.ifError(newPasswordError);
  assert.ok(renewedSession.session);
  first.accessToken = renewedSession.session.access_token;
  console.log('✓ password recovery through Supabase Auth');

  const png = await sharp({
    create: { width: 16, height: 16, channels: 3, background: '#b71234' },
  })
    .png()
    .toBuffer();
  const form = new FormData();
  form.set('category', 'access_obstruction');
  form.set(
    'description',
    'Incidencia sintética de prueba automatizada; no describe un hecho real.',
  );
  form.set('coordinates', JSON.stringify({ latitude: 40.4486, longitude: -3.7262 }));
  form.set('files', new File([png], 'synthetic.png', { type: 'image/png' }));
  const idempotencyKey = randomUUID();
  const incidentResponse = await api('/incidents', {
    method: 'POST',
    headers: { ...authHeaders(first.accessToken), 'Idempotency-Key': idempotencyKey },
    body: form,
  });
  assert.equal(incidentResponse.status, 201);
  const incident = await json(incidentResponse);
  assert.equal(incident.status, 'received');
  assert.equal(incident.visibility, 'private');
  assert.equal(incident.attachmentCount, 1);
  const ownIncidentFeed = await json(
    await api('/me/incidents', { headers: authHeaders(first.accessToken) }),
  );
  const ownIncident = ownIncidentFeed.incidents.find((item) => item.id === incident.id);
  assert.equal(typeof ownIncident.latitude, 'number');
  assert.equal(typeof ownIncident.longitude, 'number');
  const attachmentResult = await database.query(
    `SELECT id, storage_path FROM unimovil.incident_attachments WHERE incident_id = $1`,
    [incident.id],
  );
  assert.equal(attachmentResult.rowCount, 1);
  const attachment = attachmentResult.rows[0];
  const ownerDownload = await api(
    `/me/incidents/${incident.id}/attachments/${attachment.id}`,
    {
      headers: authHeaders(first.accessToken),
    },
  );
  assert.equal(ownerDownload.status, 200);
  const normalizedImage = Buffer.from(await ownerDownload.arrayBuffer());
  const imageMetadata = await sharp(normalizedImage).metadata();
  assert.equal(imageMetadata.format, 'webp');
  assert.equal(
    imageMetadata.exif,
    undefined,
    'normalized image does not retain EXIF metadata',
  );
  const privateDownload = await api(
    `/me/incidents/${incident.id}/attachments/${attachment.id}`,
    {
      headers: authHeaders(second.accessToken),
    },
  );
  assert.equal(
    privateDownload.status,
    404,
    'another account cannot download private evidence',
  );
  const publicAfterReport = await json(await api('/incidents'));
  assert.ok(
    !publicAfterReport.incidents.some((item) => item.publicId === incident.publicId),
  );
  const repeatForm = new FormData();
  repeatForm.set('category', 'access_obstruction');
  repeatForm.set(
    'description',
    'Incidencia sintética de prueba automatizada; no describe un hecho real.',
  );
  repeatForm.set(
    'coordinates',
    JSON.stringify({ latitude: 40.4486, longitude: -3.7262 }),
  );
  repeatForm.set('files', new File([png], 'synthetic.png', { type: 'image/png' }));
  const repeated = await api('/incidents', {
    method: 'POST',
    headers: { ...authHeaders(first.accessToken), 'Idempotency-Key': idempotencyKey },
    body: repeatForm,
  });
  assert.equal(repeated.status, 201);
  assert.equal((await json(repeated)).id, incident.id, 'retry is idempotent');
  console.log(
    '✓ private incident upload, image normalization, authorization and idempotency',
  );

  const anonymousStorage = await fetch(
    `${supabaseUrl}/storage/v1/object/public/incident-evidence/${attachment.storage_path}`,
    { headers: { apikey: anonKey } },
  );
  assert.notEqual(
    anonymousStorage.status,
    200,
    'incident evidence is not publicly readable',
  );
  console.log('✓ incident evidence bucket is private');

  const manager = await createConfirmedAccount();
  const administrator = await createConfirmedAccount();
  await database.query(
    `INSERT INTO unimovil.account_roles (user_id, role, display_label)
     VALUES ($1, 'manager', 'Gestor sintético de pruebas'),
            ($2, 'admin', 'Administrador sintético de pruebas')`,
    [manager.id, administrator.id],
  );

  const userQueueAttempt = await api('/admin/incidents', {
    headers: authHeaders(second.accessToken),
  });
  assert.equal(
    userQueueAttempt.status,
    403,
    'ordinary account cannot access management queue',
  );

  const queueResponse = await api('/admin/incidents', {
    headers: authHeaders(manager.accessToken),
  });
  assert.equal(queueResponse.status, 200);
  const queueBody = await json(queueResponse);
  const queuedIncident = queueBody.incidents.find((item) => item.id === incident.id);
  assert.ok(queuedIncident, 'manager sees active incident in queue');
  assert.equal(queuedIncident.ownerId, undefined, 'queue never exposes ownerId');

  const detailBefore = await json(
    await api(`/admin/incidents/${incident.id}`, {
      headers: authHeaders(manager.accessToken),
    }),
  );
  assert.equal(detailBefore.incident.ownerId, undefined);
  assert.equal(detailBefore.incident.revision, 1);

  const stalePatch = await api(`/admin/incidents/${incident.id}`, {
    method: 'PATCH',
    headers: {
      ...authHeaders(manager.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expectedRevision: 99, managementPriority: 'high' }),
  });
  assert.equal(stalePatch.status, 409, 'stale revision is rejected');

  const classified = await api(`/admin/incidents/${incident.id}`, {
    method: 'PATCH',
    headers: {
      ...authHeaders(manager.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      expectedRevision: 1,
      managementPriority: 'high',
      assignedTo: manager.id,
    }),
  });
  assert.equal(classified.status, 200);
  const classifiedDetail = (await json(classified)).incident;
  assert.equal(classifiedDetail.managementPriority, 'high');
  assert.equal(classifiedDetail.assignedTo, manager.id);
  assert.equal(classifiedDetail.revision, 2);

  const invalidSkip = await api(`/admin/incidents/${incident.id}/transitions`, {
    method: 'POST',
    headers: {
      ...authHeaders(manager.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expectedRevision: 2, toStatus: 'in_progress' }),
  });
  assert.equal(
    invalidSkip.status,
    400,
    'received cannot transition directly to in_progress',
  );

  const underReview = await api(`/admin/incidents/${incident.id}/transitions`, {
    method: 'POST',
    headers: {
      ...authHeaders(manager.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expectedRevision: 2, toStatus: 'under_review' }),
  });
  assert.equal(underReview.status, 200);
  assert.equal((await json(underReview)).incident.visibility, 'private');
  const ownerInboxAfterReview = await json(
    await api('/me/notifications', { headers: authHeaders(first.accessToken) }),
  );
  assert.equal(
    ownerInboxAfterReview.notifications.filter(
      (item) => item.resourceId === incident.publicId,
    ).length,
    1,
    'a real incident status transition creates one owner-only event',
  );

  const published = await api(`/admin/incidents/${incident.id}/publication`, {
    method: 'POST',
    headers: {
      ...authHeaders(manager.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      expectedRevision: 3,
      visibility: 'published',
      publicSummary: 'Resumen público aprobado para prueba automatizada.',
      approximateZone: 'Entorno de prueba sintética',
    }),
  });
  assert.equal(published.status, 200);
  assert.equal((await json(published)).incident.publishedRevision, 4);

  const confirmationResponse = await api(
    `/incidents/${incident.publicId}/confirmations`,
    {
      method: 'POST',
      headers: {
        ...authHeaders(second.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ outcome: 'still_active' }),
    },
  );
  assert.equal(confirmationResponse.status, 201);

  const detailWithConfirmation = await json(
    await api(`/admin/incidents/${incident.id}`, {
      headers: authHeaders(manager.accessToken),
    }),
  );
  assert.equal(detailWithConfirmation.incident.confirmationSummary.stillActiveCount, 1);

  const informantResponse = 'Respuesta visible para el informante.';
  const internalNote = 'Nota interna de verificación.';
  const resolved = await api(`/admin/incidents/${incident.id}/transitions`, {
    method: 'POST',
    headers: {
      ...authHeaders(manager.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      expectedRevision: 4,
      toStatus: 'resolved',
      reason: internalNote,
      informantResponse,
    }),
  });
  assert.equal(resolved.status, 200);
  const ownerInboxAfterResolution = await json(
    await api('/me/notifications', { headers: authHeaders(first.accessToken) }),
  );
  assert.equal(
    ownerInboxAfterResolution.notifications.filter(
      (item) => item.resourceId === incident.publicId,
    ).length,
    2,
    'each distinct incident status revision creates one event',
  );

  const ownDetailPath = `/me/incidents/${incident.id}`;
  const ownerResponse = await api(ownDetailPath, {
    headers: authHeaders(first.accessToken),
  });
  assert.equal(ownerResponse.status, 200);
  const ownerBody = await json(ownerResponse);
  const ownerDetail = ownerBody.incident ?? ownerBody;
  assert.ok(
    ownerDetail.statusHistory.some(
      (entry) =>
        entry.toStatus === 'resolved' && entry.informantResponse === informantResponse,
    ),
    'owner sees the response for the resolved transition',
  );
  const ownerJson = JSON.stringify(ownerBody);
  assert.doesNotMatch(ownerJson, /"(?:closureReason|reason|actorId)":/);
  assert.ok(!ownerJson.includes(internalNote), 'owner cannot see the internal note');

  const nonOwnerResponse = await api(ownDetailPath, {
    headers: authHeaders(second.accessToken),
  });
  assert.equal(nonOwnerResponse.status, 404);

  const managerEvidence = await api(
    `/admin/incidents/${incident.id}/attachments/${attachment.id}`,
    { headers: authHeaders(manager.accessToken) },
  );
  assert.equal(managerEvidence.status, 200);

  const managerAuditDenied = await api('/admin/audit-events', {
    headers: authHeaders(manager.accessToken),
  });
  assert.equal(managerAuditDenied.status, 403, 'manager cannot read admin audit log');

  const adminAudit = await api(`/admin/audit-events?entityId=${incident.id}`, {
    headers: authHeaders(administrator.accessToken),
  });
  assert.equal(adminAudit.status, 200);
  const auditBody = await json(adminAudit);
  assert.ok(auditBody.events.length >= 4);
  assert.ok(
    auditBody.events.every(
      (event) =>
        !JSON.stringify(event).includes(first.email) &&
        !JSON.stringify(event).includes('Incidencia sintética'),
    ),
    'audit log does not expose informant email or raw description',
  );
  console.log(
    '✓ Sprint 8 roles, incident management transitions, publication, evidence audit and admin audit log',
  );

  const userNoticeDenied = await api('/admin/notices', {
    method: 'POST',
    headers: { ...authHeaders(first.accessToken), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Intento sin permisos',
      summary: 'No debe crearse',
      body: 'Detalle',
      category: 'general',
      priority: 'low',
      affectedZone: 'Moncloa',
      sourceName: 'Usuario ordinario',
      startsAt: new Date().toISOString(),
    }),
  });
  assert.equal(userNoticeDenied.status, 403, 'ordinary user cannot create notices');

  const futureStart = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const futureEnd = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  const draftNoticeResponse = await api('/admin/notices', {
    method: 'POST',
    headers: {
      ...authHeaders(manager.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Cierre sintético para prueba e2e',
      summary: 'Paso restringido durante prueba automatizada.',
      body: 'Aviso sintético temporal para comprobar publicación y retirada.',
      category: 'closure',
      priority: 'high',
      affectedZone: 'Facultad de Informática (sintético)',
      coordinates: { latitude: 40.4486, longitude: -3.7262 },
      sourceName: 'Prueba local sintética',
      startsAt: futureStart,
      expiresAt: futureEnd,
      isRestriction: true,
      affectsRouting: true,
      routeImpactNote: 'Tramo acotado en entorno de prueba sintética.',
    }),
  });
  assert.equal(draftNoticeResponse.status, 201);
  const createdNotice = (await json(draftNoticeResponse)).notice;
  assert.equal(createdNotice.status, 'draft');

  const publicWhileDraft = await json(await api('/notices'));
  assert.ok(
    !publicWhileDraft.items.some((item) => item.publicId === createdNotice.publicId),
    'draft notices never appear publicly',
  );

  const scheduledNoticeResponse = await api(
    `/admin/notices/${createdNotice.id}/publish`,
    {
      method: 'POST',
      headers: {
        ...authHeaders(manager.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expectedRevision: 1 }),
    },
  );
  const scheduledNoticeBody = await json(scheduledNoticeResponse);
  assert.equal(
    scheduledNoticeResponse.status,
    200,
    `scheduled notice request failed: ${JSON.stringify(scheduledNoticeBody)}`,
  );
  const scheduledNotice = scheduledNoticeBody.notice;
  assert.equal(scheduledNotice.effectiveState, 'scheduled');

  const publicWhileScheduled = await json(await api('/notices'));
  assert.ok(
    !publicWhileScheduled.items.some(
      (item) => item.publicId === createdNotice.publicId,
    ),
    'scheduled future notices are hidden before startsAt',
  );

  const activeNoticeResponse = await api(`/admin/notices/${createdNotice.id}/publish`, {
    method: 'POST',
    headers: {
      ...authHeaders(manager.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      expectedRevision: 2,
      startsAt: new Date(Date.now() - 60 * 1000).toISOString(),
      expiresAt: futureEnd,
    }),
  });
  assert.equal(activeNoticeResponse.status, 200);
  const activeNotice = (await json(activeNoticeResponse)).notice;
  assert.equal(activeNotice.effectiveState, 'active');
  const inboxAfterNoticePublish = await json(
    await api('/me/notifications', { headers: authHeaders(first.accessToken) }),
  );
  assert.equal(
    inboxAfterNoticePublish.notifications.filter(
      (item) => item.resourceId === createdNotice.publicId,
    ).length,
    1,
    'a notice published twice across schedule activation still creates one event',
  );

  const publicWhileActive = await json(await api('/notices?category=closure'));
  assert.ok(
    publicWhileActive.items.some((item) => item.publicId === createdNotice.publicId),
    'published active notice appears in public feed',
  );
  const publicDetail = await api(`/notices/${createdNotice.publicId}`);
  assert.equal(publicDetail.status, 200);

  const staleNoticeConflict = await api(`/admin/notices/${createdNotice.id}`, {
    method: 'PATCH',
    headers: {
      ...authHeaders(manager.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expectedRevision: 1, title: 'Conflicto' }),
  });
  assert.equal(staleNoticeConflict.status, 409, 'stale notice revision returns 409');

  const withdrawnNoticeResponse = await api(
    `/admin/notices/${createdNotice.id}/withdraw`,
    {
      method: 'POST',
      headers: {
        ...authHeaders(manager.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        expectedRevision: 3,
        reason: 'Fin de prueba automatizada de Sprint 9.',
      }),
    },
  );
  assert.equal(withdrawnNoticeResponse.status, 200);

  const publicAfterWithdraw = await api(`/notices/${createdNotice.publicId}`);
  assert.equal(publicAfterWithdraw.status, 404, 'withdrawn notice disappears publicly');

  const noticeAudit = await json(
    await api(`/admin/audit-events?entityType=notice&entityId=${createdNotice.id}`, {
      headers: authHeaders(administrator.accessToken),
    }),
  );
  assert.ok(
    noticeAudit.events.some((event) => event.action === 'withdraw_notice'),
    'withdrawn notice keeps administrative audit trail',
  );
  await database.query('DELETE FROM unimovil.notices WHERE id = $1', [
    createdNotice.id,
  ]);
  console.log(
    '✓ Sprint 9 notice draft, scheduling, active public projection, withdrawal and audit',
  );

  // Sprint 10: Catalog categories, places, accessibility certainty, data health & account governance
  const tempCatCode = `cat_qa_${Date.now().toString(36).slice(-6)}`;
  const createCatRes = await api('/admin/catalog/categories', {
    method: 'POST',
    headers: {
      ...authHeaders(manager.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      code: tempCatCode,
      name: `Zonas QA ${tempCatCode}`,
      description: 'Categoría sintética temporal para e2e de Sprint 10.',
      iconKey: 'service',
      iconText: 'Q',
      displayOrder: 95,
    }),
  });
  assert.equal(createCatRes.status, 201, 'manager can create draft catalog category');
  const createdCategory = (await json(createCatRes)).category;

  const duplicateCatRes = await api('/admin/catalog/categories', {
    method: 'POST',
    headers: {
      ...authHeaders(manager.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      code: `${tempCatCode}_b`,
      name: `  zonas qa ${tempCatCode} `,
      iconText: 'Q',
      displayOrder: 96,
    }),
  });
  assert.equal(
    duplicateCatRes.status,
    409,
    'duplicate case-insensitive category rejected',
  );

  const createPlaceRes = await api('/admin/catalog/places', {
    method: 'POST',
    headers: {
      ...authHeaders(manager.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      categoryId: createdCategory.id,
      name: `Aulario Sintético ${tempCatCode}`,
      description: 'Lugar temporal sintético para prueba automatizada.',
      aliases: ['Aulario QA'],
      accessNotes: 'Acceso peatonal sur.',
      coordinates: { latitude: 40.4486, longitude: -3.7262 },
      sourceName: 'Prueba automatizada UniMovil',
      checkedAt: new Date(Date.now() - 60_000).toISOString(),
    }),
  });
  assert.equal(createPlaceRes.status, 201, 'manager can create draft catalog place');
  const createdPlace = (await json(createPlaceRes)).place;

  const publicPlacesBeforePublish = await json(await api('/catalog/places'));
  assert.ok(
    !publicPlacesBeforePublish.items.some((p) => p.publicId === createdPlace.publicId),
    'draft place does not appear publicly',
  );

  const publishPlaceEarly = await api(
    `/admin/catalog/places/${createdPlace.id}/publish`,
    {
      method: 'POST',
      headers: {
        ...authHeaders(manager.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expectedRevision: 1 }),
    },
  );
  assert.equal(
    publishPlaceEarly.status,
    409,
    'place cannot publish while category is draft',
  );

  const publishCatRes = await api(
    `/admin/catalog/categories/${createdCategory.id}/publish`,
    {
      method: 'POST',
      headers: {
        ...authHeaders(manager.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expectedRevision: 1 }),
    },
  );
  assert.equal(publishCatRes.status, 200, 'manager publishes catalog category');
  const publishedCategory = (await json(publishCatRes)).category;

  const publishPlaceRes = await api(
    `/admin/catalog/places/${createdPlace.id}/publish`,
    {
      method: 'POST',
      headers: {
        ...authHeaders(manager.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expectedRevision: 1 }),
    },
  );
  assert.equal(
    publishPlaceRes.status,
    200,
    'manager publishes place once category is published',
  );

  const editPublishedPlaceRes = await api(`/admin/catalog/places/${createdPlace.id}`, {
    method: 'PATCH',
    headers: {
      ...authHeaders(manager.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      expectedRevision: 2,
      name: `Aulario Editado Borrador ${tempCatCode}`,
    }),
  });
  assert.equal(editPublishedPlaceRes.status, 200);
  const publicWhileDraftRevision = await json(
    await api(`/catalog/places/${createdPlace.publicId}`),
  );
  assert.equal(
    publicWhileDraftRevision.place.name,
    `Aulario Sintético ${tempCatCode}`,
    'editing a published place preserves public projection until published explicitly',
  );

  const deactivateInUseCat = await api(
    `/admin/catalog/categories/${publishedCategory.id}/deactivate`,
    {
      method: 'POST',
      headers: {
        ...authHeaders(manager.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        expectedRevision: publishedCategory.revision,
        reason: 'Intento con lugar activo',
      }),
    },
  );
  assert.equal(
    deactivateInUseCat.status,
    409,
    'cannot deactivate category with active places',
  );

  const deactivatePlaceRes = await api(
    `/admin/catalog/places/${createdPlace.id}/deactivate`,
    {
      method: 'POST',
      headers: {
        ...authHeaders(manager.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expectedRevision: 3, reason: 'Fin de prueba Sprint 10' }),
    },
  );
  assert.equal(deactivatePlaceRes.status, 200);
  const publicPlaceAfterDeactivate = await api(
    `/catalog/places/${createdPlace.publicId}`,
  );
  assert.equal(publicPlaceAfterDeactivate.status, 404);

  const deactivateCatOk = await api(
    `/admin/catalog/categories/${publishedCategory.id}/deactivate`,
    {
      method: 'POST',
      headers: {
        ...authHeaders(manager.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        expectedRevision: publishedCategory.revision,
        reason: 'Fin de prueba Sprint 10',
      }),
    },
  );
  assert.equal(deactivateCatOk.status, 200);

  const createAccRes = await api('/admin/catalog/accessibility', {
    method: 'POST',
    headers: {
      ...authHeaders(manager.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      resourceType: 'ramp',
      title: 'Rampa QA temporal',
      affectedScope: 'Acceso sur de prueba',
      sourceName: 'Revisión interna UniMovil',
      sourceKind: 'community_osm',
      checkedAt: new Date(Date.now() - 60_000).toISOString(),
    }),
  });
  assert.equal(createAccRes.status, 201);
  const createdAcc = (await json(createAccRes)).resource;
  assert.equal(createdAcc.certaintyStatus, 'unknown');

  const osmConfirmedAttempt = await api(
    `/admin/catalog/accessibility/${createdAcc.id}`,
    {
      method: 'PATCH',
      headers: {
        ...authHeaders(manager.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        expectedRevision: 1,
        certaintyStatus: 'confirmed',
        evidenceReference: 'osm-only',
      }),
    },
  );
  assert.equal(
    osmConfirmedAttempt.status,
    400,
    'OSM alone cannot confirm accessibility',
  );

  const confirmAccRes = await api(`/admin/catalog/accessibility/${createdAcc.id}`, {
    method: 'PATCH',
    headers: {
      ...authHeaders(manager.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      expectedRevision: 1,
      sourceKind: 'internal_review',
      certaintyStatus: 'confirmed',
      evidenceReference: 'ACTA-QA-S10',
    }),
  });
  assert.equal(confirmAccRes.status, 200);
  const publishAccRes = await api(
    `/admin/catalog/accessibility/${createdAcc.id}/publish`,
    {
      method: 'POST',
      headers: {
        ...authHeaders(manager.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expectedRevision: 2 }),
    },
  );
  assert.equal(publishAccRes.status, 200);

  const healthRes = await json(
    await api('/admin/catalog/data-health', {
      headers: authHeaders(manager.accessToken),
    }),
  );
  assert.ok(Array.isArray(healthRes.datasets) && healthRes.datasets.length >= 3);

  const managerAccountsDenied = await api('/admin/accounts', {
    headers: authHeaders(manager.accessToken),
  });
  assert.equal(managerAccountsDenied.status, 403, 'manager cannot administer accounts');

  const adminAccountsRes = await json(
    await api('/admin/accounts', { headers: authHeaders(administrator.accessToken) }),
  );
  const adminAccountRow = adminAccountsRes.accounts.find(
    (item) => item.userId === administrator.id,
  );
  assert.ok(adminAccountRow, 'admin appears in accounts directory');

  const demoteLastAdmin = await api(`/admin/accounts/${administrator.id}/role`, {
    method: 'PATCH',
    headers: {
      ...authHeaders(administrator.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      expectedRevision: adminAccountRow.revision,
      role: 'manager',
    }),
  });
  assert.equal(demoteLastAdmin.status, 409, 'cannot demote the last active admin');

  const managerAccountRow = adminAccountsRes.accounts.find(
    (item) => item.userId === manager.id,
  );
  const blockManagerRes = await api(`/admin/accounts/${manager.id}/status`, {
    method: 'PATCH',
    headers: {
      ...authHeaders(administrator.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      expectedRevision: managerAccountRow.revision,
      accountStatus: 'blocked',
      reason: 'Bloqueo temporal de prueba HU-076.',
    }),
  });
  assert.equal(blockManagerRes.status, 200);
  const blockedManagerRetry = await api('/admin/catalog/places', {
    headers: authHeaders(manager.accessToken),
  });
  assert.equal(
    blockedManagerRetry.status,
    403,
    'blocking manager denies admin endpoints immediately',
  );

  await database.query('DELETE FROM unimovil.accessibility_resources WHERE id = $1', [
    createdAcc.id,
  ]);
  await database.query('DELETE FROM unimovil.catalog_places WHERE id = $1', [
    createdPlace.id,
  ]);
  await database.query('DELETE FROM unimovil.catalog_categories WHERE id = $1', [
    createdCategory.id,
  ]);
  console.log(
    '✓ Sprint 10 catalog lifecycle, accessibility certainty, data health, and last-admin protection',
  );

  // Sprint 11: GTFS import, manual transit stops/lines, RBAC, local deactivation survival & health dates
  const reactivateManagerRes = await api(`/admin/accounts/${manager.id}/status`, {
    method: 'PATCH',
    headers: {
      ...authHeaders(administrator.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      expectedRevision: managerAccountRow.revision + 1,
      accountStatus: 'active',
      reason: 'Reactivación temporal para validar Sprint 11.',
    }),
  });
  assert.equal(
    reactivateManagerRes.status,
    200,
    'admin reactivates manager for Sprint 11',
  );

  const initialTransitPublic = await api('/transit/dataset');
  assert.equal(
    initialTransitPublic.status,
    200,
    'public transit dataset is accessible anonymously',
  );
  const initialTransitPublicBody = await json(initialTransitPublic);
  assert.equal(initialTransitPublicBody.source?.name, 'EMT Madrid');

  const anonHealthAttempt = await api('/admin/transit/health');
  assert.equal(
    anonHealthAttempt.status,
    401,
    'anonymous cannot inspect transit health',
  );

  const userCreateStopAttempt = await api('/admin/transit/stops', {
    method: 'POST',
    headers: {
      ...authHeaders(second.accessToken),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      externalStopId: 'M-USER-DENIED',
      name: 'Parada Prohibida',
      reference: 'M00',
      coordinates: { latitude: 40.4486, longitude: -3.7262 },
    }),
  });
  assert.equal(
    userCreateStopAttempt.status,
    403,
    'ordinary user cannot create transit stops',
  );

  const managerImportsDenied = await api('/admin/transit/imports', {
    headers: authHeaders(manager.accessToken),
  });
  assert.equal(
    managerImportsDenied.status,
    403,
    'manager cannot list or execute GTFS imports (admin-only)',
  );

  function buildTestGtfsZip(files) {
    const localChunks = [];
    const cdChunks = [];
    let offset = 0;

    for (const [name, content] of Object.entries(files)) {
      const nameBuf = Buffer.from(name, 'utf8');
      const rawBuf = Buffer.from(content, 'utf8');
      const payload = deflateRawSync(rawBuf);

      const localHeader = Buffer.alloc(30);
      localHeader.writeUInt32LE(0x04034b50, 0);
      localHeader.writeUInt16LE(20, 4);
      localHeader.writeUInt16LE(0, 6);
      localHeader.writeUInt16LE(8, 8);
      localHeader.writeUInt32LE(0, 14);
      localHeader.writeUInt32LE(payload.length, 18);
      localHeader.writeUInt32LE(rawBuf.length, 22);
      localHeader.writeUInt16LE(nameBuf.length, 26);
      localHeader.writeUInt16LE(0, 28);
      localChunks.push(localHeader, nameBuf, payload);

      const cdEntry = Buffer.alloc(46);
      cdEntry.writeUInt32LE(0x02014b50, 0);
      cdEntry.writeUInt16LE(20, 4);
      cdEntry.writeUInt16LE(20, 6);
      cdEntry.writeUInt16LE(0, 8);
      cdEntry.writeUInt16LE(8, 10);
      cdEntry.writeUInt32LE(0, 16);
      cdEntry.writeUInt32LE(payload.length, 20);
      cdEntry.writeUInt32LE(rawBuf.length, 24);
      cdEntry.writeUInt16LE(nameBuf.length, 28);
      cdEntry.writeUInt16LE(0, 30);
      cdEntry.writeUInt16LE(0, 32);
      cdEntry.writeUInt32LE(offset, 42);
      cdChunks.push(cdEntry, nameBuf);

      offset += localHeader.length + nameBuf.length + payload.length;
    }

    const cdBuffer = Buffer.concat(cdChunks);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(Object.keys(files).length, 8);
    eocd.writeUInt16LE(Object.keys(files).length, 10);
    eocd.writeUInt32LE(cdBuffer.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);
    return Buffer.concat([...localChunks, cdBuffer, eocd]);
  }

  const corruptForm = new FormData();
  corruptForm.set(
    'file',
    new File([Buffer.from('not-a-valid-gtfs-zip', 'utf8')], 'corrupt.zip', {
      type: 'application/zip',
    }),
  );
  const managerPreviewDenied = await api('/admin/transit/imports/preview', {
    method: 'POST',
    headers: authHeaders(manager.accessToken),
    body: corruptForm,
  });
  assert.equal(
    managerPreviewDenied.status,
    403,
    'manager cannot preview GTFS ZIP uploads',
  );

  const preExistingSnapshot = await database.query(
    `SELECT active_import_run_id AS "activeImportRunId",
            archive_sha256 AS "archiveSha256",
            provider_updated_at AS "providerUpdatedAt",
            last_imported_at AS "lastImportedAt",
            last_checked_at AS "lastCheckedAt",
            declared_service_start AS "declaredServiceStart",
            declared_service_end AS "declaredServiceEnd",
            revision
     FROM unimovil.transit_active_snapshot
     WHERE singleton_key = 'emt_gtfs'`,
  );
  const preExistingGtfsStops = await database.query(
    `SELECT id,
            source_missing_in_latest_snapshot AS missing,
            last_snapshot_run_id AS run_id
     FROM unimovil.transit_stops
     WHERE source_kind = 'gtfs_emt'
       AND NOT (external_stop_id = ANY($1::text[]))`,
    [['QA4514', 'QA1688', 'QA1689']],
  );
  const preExistingGtfsLines = await database.query(
    `SELECT id,
            source_missing_in_latest_snapshot AS missing,
            last_snapshot_run_id AS run_id
     FROM unimovil.transit_lines
     WHERE source_kind = 'gtfs_emt'
       AND NOT (external_line_id = ANY($1::text[]))`,
    [['QA044', 'QA082']],
  );
  const initialHealthBody = await json(
    await api('/admin/transit/health', {
      headers: authHeaders(manager.accessToken),
    }),
  );

  const createdImportRunIds = [];
  const createdManualStopIds = [];
  const createdManualLineIds = [];

  try {
    const corruptAdminForm = new FormData();
    corruptAdminForm.set(
      'file',
      new File([Buffer.from('not-a-valid-gtfs-zip', 'utf8')], 'corrupt.zip', {
        type: 'application/zip',
      }),
    );
    const corruptPreviewRes = await api('/admin/transit/imports/preview', {
      method: 'POST',
      headers: authHeaders(administrator.accessToken),
      body: corruptAdminForm,
    });
    assert.equal(corruptPreviewRes.status, 201);
    const corruptRun = (await json(corruptPreviewRes)).importRun;
    createdImportRunIds.push(corruptRun.id);
    assert.equal(corruptRun.status, 'preview_blocked');
    assert.ok(corruptRun.blockingCount >= 1);
    assert.equal(corruptRun.activeSnapshotPreserved, true);

    const applyBlockedRes = await api(`/admin/transit/imports/${corruptRun.id}/apply`, {
      method: 'POST',
      headers: {
        ...authHeaders(administrator.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    assert.equal(applyBlockedRes.status, 409, 'blocking preview cannot be applied');

    const snapshot1Zip = buildTestGtfsZip({
      'stops.txt': [
        'stop_id,stop_code,stop_name,stop_lat,stop_lon',
        'QA4514,QA4514,Ciudad Universitaria Enfermeria QA,40.4435,-3.7247',
        'QA1688,QA1688,Ciudad Universitaria QA,40.4445,-3.7269',
      ].join('\n'),
      'routes.txt': [
        'route_id,route_short_name,route_long_name,route_color,route_text_color',
        'QA044,QA44,Callao - UCM QA,0178BC,FFFFFF',
      ].join('\n'),
      'calendar.txt': [
        'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date',
        'LA,1,1,1,1,1,0,0,20261101,20271231',
      ].join('\n'),
      'trips.txt': [
        'route_id,service_id,trip_id,trip_headsign,direction_id',
        'QA044,LA,qa-trip-1,Ciudad Universitaria QA,0',
      ].join('\n'),
      'stop_times.txt': [
        'trip_id,arrival_time,departure_time,stop_id,stop_sequence',
        'qa-trip-1,08:00:00,08:00:00,QA4514,1',
        'qa-trip-1,08:06:00,08:06:00,QA1688,2',
      ].join('\n'),
    });

    const providerTs = '2026-12-01T08:30:00.000Z';
    const preview1Form = new FormData();
    preview1Form.set(
      'file',
      new File([snapshot1Zip], 'gtfs_qa_v1.zip', { type: 'application/zip' }),
    );
    preview1Form.set('providerUpdatedAt', providerTs);
    const preview1Res = await api('/admin/transit/imports/preview', {
      method: 'POST',
      headers: authHeaders(administrator.accessToken),
      body: preview1Form,
    });
    assert.equal(preview1Res.status, 201);
    const preview1Run = (await json(preview1Res)).importRun;
    createdImportRunIds.push(preview1Run.id);
    assert.equal(preview1Run.status, 'preview_ready');
    assert.equal(preview1Run.blockingCount, 0);
    assert.equal(preview1Run.validityState, 'valid');

    const apply1Res = await api(`/admin/transit/imports/${preview1Run.id}/apply`, {
      method: 'POST',
      headers: {
        ...authHeaders(administrator.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        expectedActiveSnapshotRevision: initialHealthBody.health.activeSnapshotRevision,
      }),
    });
    assert.equal(apply1Res.status, 200);
    const applied1Run = (await json(apply1Res)).importRun;
    assert.equal(applied1Run.status, 'applied');

    const datasetAfterApply1 = await json(await api('/transit/dataset'));
    assert.ok(datasetAfterApply1.stops.some((stop) => stop.id === 'QA4514'));
    assert.ok(datasetAfterApply1.stops.some((stop) => stop.id === 'QA1688'));
    assert.ok(datasetAfterApply1.lines.some((line) => line.id === 'QA044'));

    const idempotentForm = new FormData();
    idempotentForm.set(
      'file',
      new File([snapshot1Zip], 'gtfs_qa_v1.zip', { type: 'application/zip' }),
    );
    const idempotentPreviewRes = await api('/admin/transit/imports/preview', {
      method: 'POST',
      headers: authHeaders(administrator.accessToken),
      body: idempotentForm,
    });
    assert.equal(idempotentPreviewRes.status, 201);
    const idempotentRun = (await json(idempotentPreviewRes)).importRun;
    createdImportRunIds.push(idempotentRun.id);
    assert.equal(idempotentRun.status, 'noop_idempotent');
    assert.equal(idempotentRun.isDuplicateOfActiveSnapshot, true);

    const stopsListRes = await json(
      await api('/admin/transit/stops?sourceKind=gtfs_emt&search=QA1688', {
        headers: authHeaders(manager.accessToken),
      }),
    );
    const stop1688 = stopsListRes.stops.find(
      (item) => item.externalStopId === 'QA1688',
    );
    assert.ok(stop1688, 'imported GTFS stop is listed in admin directory');

    const patchGtfsStopDenied = await api(`/admin/transit/stops/${stop1688.id}`, {
      method: 'PATCH',
      headers: {
        ...authHeaders(manager.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        expectedRevision: stop1688.revision,
        name: 'Intento editar GTFS',
      }),
    });
    assert.equal(
      patchGtfsStopDenied.status,
      409,
      'GTFS-managed stops reject manual field edits with 409',
    );

    const deactivateStopRes = await api(
      `/admin/transit/stops/${stop1688.id}/local-status`,
      {
        method: 'POST',
        headers: {
          ...authHeaders(manager.accessToken),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          expectedRevision: stop1688.revision,
          deactivated: true,
          reason: 'Obras temporales junto a parada QA1688.',
        }),
      },
    );
    assert.equal(deactivateStopRes.status, 200);
    assert.equal((await json(deactivateStopRes)).stop.localDeactivated, true);

    const datasetAfterLocalDeactivate = await json(await api('/transit/dataset'));
    assert.ok(
      !datasetAfterLocalDeactivate.stops.some((stop) => stop.id === 'QA1688'),
      'locally deactivated GTFS stop disappears from public feed',
    );

    const manualStop1Res = await api('/admin/transit/stops', {
      method: 'POST',
      headers: {
        ...authHeaders(manager.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        externalStopId: 'M_QA_STOP_A',
        name: 'Lanzadera Rectorado QA',
        reference: 'MQA1',
        coordinates: { latitude: 40.4492, longitude: -3.7267 },
        manualQualityStatus: 'confirmed',
      }),
    });
    assert.equal(manualStop1Res.status, 201);
    const manualStop1 = (await json(manualStop1Res)).stop;
    createdManualStopIds.push(manualStop1.id);

    const manualStop2Res = await api('/admin/transit/stops', {
      method: 'POST',
      headers: {
        ...authHeaders(manager.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        externalStopId: 'M_QA_STOP_B',
        name: 'Lanzadera Paraninfo QA',
        reference: 'MQA2',
        coordinates: { latitude: 40.4468, longitude: -3.7282 },
        manualQualityStatus: 'provisional',
      }),
    });
    assert.equal(manualStop2Res.status, 201);
    const manualStop2 = (await json(manualStop2Res)).stop;
    createdManualStopIds.push(manualStop2.id);

    const manualLineRes = await api('/admin/transit/lines', {
      method: 'POST',
      headers: {
        ...authHeaders(manager.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        externalLineId: 'M_QA_LINE',
        reference: 'LQA',
        name: 'Circular Campus QA',
        manualQualityStatus: 'confirmed',
        patterns: [
          {
            id: 'qa-pat-0',
            directionId: '0',
            headsign: 'Paraninfo QA',
            stopIds: ['M_QA_STOP_A', 'M_QA_STOP_B'],
            departures: ['08:15:00'],
            serviceId: 'LAB',
            startDate: '2026-10-01',
            endDate: '2027-06-30',
            weekdays: [true, true, true, true, true, false, false],
          },
        ],
      }),
    });
    assert.equal(manualLineRes.status, 201);
    const manualLine = (await json(manualLineRes)).line;
    createdManualLineIds.push(manualLine.id);

    const snapshot2Zip = buildTestGtfsZip({
      'stops.txt': [
        'stop_id,stop_code,stop_name,stop_lat,stop_lon',
        'QA4514,QA4514,Ciudad Universitaria Enfermeria QA,40.4435,-3.7247',
        'QA1688,QA1688,Ciudad Universitaria QA,40.4445,-3.7269',
        'QA1689,QA1689,Paraninfo Norte QA,40.4480,-3.7290',
      ].join('\n'),
      'routes.txt': [
        'route_id,route_short_name,route_long_name,route_color,route_text_color',
        'QA082,QA82,Moncloa - Pitis QA,0178BC,FFFFFF',
      ].join('\n'),
      'calendar.txt': [
        'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date',
        'LA,1,1,1,1,1,0,0,20261101,20271231',
      ].join('\n'),
      'trips.txt': [
        'route_id,service_id,trip_id,trip_headsign,direction_id',
        'QA082,LA,qa-trip-2,Paraninfo Norte QA,0',
      ].join('\n'),
      'stop_times.txt': [
        'trip_id,arrival_time,departure_time,stop_id,stop_sequence',
        'qa-trip-2,08:10:00,08:10:00,QA4514,1',
        'qa-trip-2,08:16:00,08:16:00,QA1689,2',
      ].join('\n'),
    });

    const preview2Form = new FormData();
    preview2Form.set(
      'file',
      new File([snapshot2Zip], 'gtfs_qa_v2.zip', { type: 'application/zip' }),
    );
    const preview2Run = (
      await json(
        await api('/admin/transit/imports/preview', {
          method: 'POST',
          headers: authHeaders(administrator.accessToken),
          body: preview2Form,
        }),
      )
    ).importRun;
    createdImportRunIds.push(preview2Run.id);

    const healthBeforeApply2 = await json(
      await api('/admin/transit/health', {
        headers: authHeaders(administrator.accessToken),
      }),
    );
    const apply2Res = await api(`/admin/transit/imports/${preview2Run.id}/apply`, {
      method: 'POST',
      headers: {
        ...authHeaders(administrator.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        expectedActiveSnapshotRevision:
          healthBeforeApply2.health.activeSnapshotRevision,
      }),
    });
    assert.equal(apply2Res.status, 200);

    const stopsAfterApply2 = await json(
      await api(
        '/admin/transit/stops?sourceKind=gtfs_emt&includeDeactivated=true&search=QA1688',
        {
          headers: authHeaders(manager.accessToken),
        },
      ),
    );
    const reimported1688 = stopsAfterApply2.stops.find(
      (item) => item.externalStopId === 'QA1688',
    );
    assert.equal(
      reimported1688?.localDeactivated,
      true,
      'local deactivation survives subsequent GTFS re-imports',
    );

    const datasetAfterApply2 = await json(await api('/transit/dataset'));
    assert.ok(!datasetAfterApply2.stops.some((stop) => stop.id === 'QA1688'));
    assert.ok(datasetAfterApply2.stops.some((stop) => stop.id === 'QA1689'));
    assert.ok(
      !datasetAfterApply2.lines.some((line) => line.id === 'QA044'),
      'omitted GTFS route is logically deactivated',
    );
    assert.ok(
      datasetAfterApply2.lines.some((line) => line.id === 'QA082'),
      'new GTFS route appears publicly',
    );
    assert.ok(
      datasetAfterApply2.lines.some((line) => line.id === 'M_QA_LINE'),
      'manual line stays active alongside GTFS updates',
    );

    const healthBeforeCheck = (
      await json(
        await api('/admin/transit/health', {
          headers: authHeaders(manager.accessToken),
        }),
      )
    ).health;
    const checkRes = await api('/admin/transit/health/check', {
      method: 'POST',
      headers: {
        ...authHeaders(manager.accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        expectedRevision: healthBeforeCheck.activeSnapshotRevision,
      }),
    });
    assert.equal(checkRes.status, 200);
    const healthAfterCheck = (await json(checkRes)).health;
    assert.ok(healthAfterCheck.lastCheckedAt, 'check updates lastCheckedAt');
    assert.equal(
      healthAfterCheck.lastImportedAt,
      healthBeforeCheck.lastImportedAt,
      'health check does not falsify lastImportedAt',
    );
    assert.equal(healthAfterCheck.declaredServiceEnd, '2027-12-31');
    assert.equal(healthAfterCheck.validityState, 'valid');

    const transitAuditRes = await json(
      await api('/admin/audit-events?entityType=transit_import', {
        headers: authHeaders(administrator.accessToken),
      }),
    );
    assert.ok(
      transitAuditRes.events.some((event) => event.action === 'fail_gtfs_import') &&
        transitAuditRes.events.some((event) => event.action === 'apply_gtfs_import') &&
        transitAuditRes.events.some(
          (event) => event.action === 'check_transit_source_health',
        ),
      'transit governance audit log records failures, applies and source checks',
    );
    console.log(
      '✓ Sprint 11 RBAC, hostile GTFS guard, atomic apply, idempotency, local deactivation survival, and health check',
    );
  } finally {
    await database.query(
      `DELETE FROM unimovil.transit_active_snapshot WHERE singleton_key = 'emt_gtfs'`,
    );
    await database.query(
      `DELETE FROM unimovil.transit_lines
       WHERE id = ANY($1::uuid[])
          OR (source_kind = 'gtfs_emt' AND external_line_id = ANY($2::text[]))`,
      [createdManualLineIds, ['QA044', 'QA082']],
    );
    await database.query(
      `DELETE FROM unimovil.transit_stops
       WHERE id = ANY($1::uuid[])
          OR (source_kind = 'gtfs_emt' AND external_stop_id = ANY($2::text[]))`,
      [createdManualStopIds, ['QA4514', 'QA1688', 'QA1689']],
    );
    if (preExistingGtfsStops.rows.length > 0) {
      await database.query(
        `UPDATE unimovil.transit_stops AS target
         SET source_missing_in_latest_snapshot = src.missing,
             last_snapshot_run_id = src.run_id
         FROM jsonb_to_recordset($1::jsonb) AS src(id uuid, missing boolean, run_id uuid)
         WHERE target.id = src.id`,
        [JSON.stringify(preExistingGtfsStops.rows)],
      );
    }
    if (preExistingGtfsLines.rows.length > 0) {
      await database.query(
        `UPDATE unimovil.transit_lines AS target
         SET source_missing_in_latest_snapshot = src.missing,
             last_snapshot_run_id = src.run_id
         FROM jsonb_to_recordset($1::jsonb) AS src(id uuid, missing boolean, run_id uuid)
         WHERE target.id = src.id`,
        [JSON.stringify(preExistingGtfsLines.rows)],
      );
    }
    if (createdImportRunIds.length > 0) {
      await database.query(
        `DELETE FROM unimovil.transit_import_runs WHERE id = ANY($1::uuid[])`,
        [createdImportRunIds],
      );
    }
    const prev = preExistingSnapshot.rows[0];
    if (prev) {
      await database.query(
        `INSERT INTO unimovil.transit_active_snapshot
           (singleton_key, active_import_run_id, archive_sha256, provider_updated_at,
            last_imported_at, last_checked_at, declared_service_start, declared_service_end, revision)
         VALUES ('emt_gtfs', $1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          prev.activeImportRunId,
          prev.archiveSha256,
          prev.providerUpdatedAt,
          prev.lastImportedAt,
          prev.lastCheckedAt,
          prev.declaredServiceStart,
          prev.declaredServiceEnd,
          prev.revision,
        ],
      );
    }
  }

  await verifyPrivateRowPolicies(first.id, second.id);

  // Sprint 13 (HU-098.4): verify an in-place database migration/upgrade run preserves
  // existing account favorites, preferences, saved routes and submitted incidents.
  const preUpgradeFavorites = (
    await json(await api('/me/favorites', { headers: authHeaders(first.accessToken) }))
  ).favorites;
  const preUpgradePrefs = (
    await json(
      await api('/me/preferences', { headers: authHeaders(first.accessToken) }),
    )
  ).preferences;
  const preUpgradeRoutes = (
    await json(
      await api('/me/saved-routes', { headers: authHeaders(first.accessToken) }),
    )
  ).routes;
  const preUpgradeIncidents = (
    await json(await api('/me/incidents', { headers: authHeaders(first.accessToken) }))
  ).incidents;
  assert.ok(preUpgradeFavorites.length > 0, 'account has favorites before upgrade');
  assert.ok(preUpgradeIncidents.some((item) => item.id === incident.id));

  const upgradeMigration = spawnSync(
    process.execPath,
    [
      'node_modules/drizzle-kit/bin.cjs',
      'migrate',
      '--config',
      'apps/api/drizzle.config.ts',
    ],
    { cwd: process.cwd(), env: process.env, encoding: 'utf8' },
  );
  assert.equal(
    upgradeMigration.status,
    0,
    `upgrade migration failed: ${upgradeMigration.stderr ?? ''}`,
  );

  const postUpgradeFavorites = (
    await json(await api('/me/favorites', { headers: authHeaders(first.accessToken) }))
  ).favorites;
  const postUpgradePrefs = (
    await json(
      await api('/me/preferences', { headers: authHeaders(first.accessToken) }),
    )
  ).preferences;
  const postUpgradeRoutes = (
    await json(
      await api('/me/saved-routes', { headers: authHeaders(first.accessToken) }),
    )
  ).routes;
  const postUpgradeIncidents = (
    await json(await api('/me/incidents', { headers: authHeaders(first.accessToken) }))
  ).incidents;

  assert.deepEqual(
    postUpgradeFavorites.map((item) => item.id),
    preUpgradeFavorites.map((item) => item.id),
    'upgrade preserves account favorites (HU-098.4)',
  );
  assert.equal(
    postUpgradePrefs.revision,
    preUpgradePrefs.revision,
    'upgrade preserves account preferences revision (HU-098.4)',
  );
  assert.equal(
    postUpgradePrefs.language,
    preUpgradePrefs.language,
    'upgrade preserves account preferences values (HU-098.4)',
  );
  assert.deepEqual(
    postUpgradeRoutes.map((item) => item.id),
    preUpgradeRoutes.map((item) => item.id),
    'upgrade preserves saved routes (HU-098.4)',
  );
  assert.ok(
    postUpgradeIncidents.some((item) => item.id === incident.id),
    'upgrade preserves submitted account incidents (HU-098.4)',
  );
  console.log(
    '✓ Sprint 13 upgrade migration preserves favorites, preferences, saved routes and incidents (HU-098.4)',
  );

  const deleted = await api('/me', {
    method: 'DELETE',
    headers: authHeaders(first.accessToken),
  });
  assert.equal(deleted.status, 204, 'account deletion succeeds');
  const accountAfterDelete = await admin.auth.admin.getUserById(first.id);
  assert.ok(accountAfterDelete.error, 'account identity is deleted');
  const remainingIncident = await database.query(
    'SELECT id FROM unimovil.incidents WHERE id = $1',
    [incident.id],
  );
  assert.equal(
    remainingIncident.rowCount,
    0,
    'private incident cascades with account deletion',
  );
  const remainingObject = await database.query(
    'SELECT id FROM unimovil.incident_attachments WHERE id = $1',
    [attachment.id],
  );
  assert.equal(
    remainingObject.rowCount,
    0,
    'attachment metadata is deleted with account',
  );
  for (const table of privateTables) {
    const remaining = await database.query(
      `SELECT user_id FROM unimovil.${table} WHERE user_id = $1`,
      [first.id],
    );
    assert.equal(remaining.rowCount, 0, `Account deletion cascades ${table}`);
  }
  const survivingInbox = await api('/me/notifications', {
    headers: authHeaders(second.accessToken),
  });
  assert.equal(survivingInbox.status, 200);
  assert.ok(
    (await json(survivingInbox)).notifications.some(
      (item) => item.id === secondNotificationId,
    ),
    'Deleting the first account preserves the second account’s inbox',
  );
  console.log('✓ account deletion cascades private records and evidence');

  const secondDelete = await api('/me', {
    method: 'DELETE',
    headers: authHeaders(second.accessToken),
  });
  assert.equal(secondDelete.status, 204);
  console.log('✓ temporary test accounts removed');
}

try {
  await run();
} finally {
  await database.end().catch(() => undefined);
  for (const userId of accounts)
    await admin.auth.admin.deleteUser(userId).catch(() => undefined);
}
