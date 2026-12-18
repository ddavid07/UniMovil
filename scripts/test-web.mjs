import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { stdout } from 'node:process';
import { fileURLToPath, URL, URLSearchParams } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';
import {
  buildWebMatrixReport,
  DEFAULT_WEB_VIEWPORTS,
  parseWebMatrixOptions,
} from './lib/web-matrix.mjs';

const repositoryRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const exportDirectory = join(repositoryRoot, 'apps/mobile/dist');
const baseUrl = 'http://localhost';
const transitDataPath = join(
  repositoryRoot,
  'apps/mobile/src/features/campus/data/campus-transit.json',
);
const contentTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
]);

async function serveExport(route) {
  const pathname = decodeURIComponent(new URL(route.request().url()).pathname);
  const resource = pathname === '/' ? '/index.html' : pathname;
  const file = extname(resource) ? resource : `${resource}.html`;
  const path = resolve(exportDirectory, `.${file}`);
  if (!path.startsWith(`${exportDirectory}${sep}`) || !existsSync(path)) {
    return route.fulfill({ status: 404 });
  }
  return route.fulfill({
    path,
    contentType: contentTypes.get(extname(path)) ?? 'application/octet-stream',
  });
}

const rawTransitData = JSON.parse(readFileSync(transitDataPath, 'utf8'));

function findSharedStopForLine44() {
  const line = rawTransitData.lines.find((candidate) => candidate.reference === '44');
  assert.ok(line, 'The exported transit dataset should include line 44.');

  const sharedStop = rawTransitData.stops.find(
    (stop) =>
      line.stopIds.includes(stop.id) &&
      rawTransitData.lines.filter((candidate) => candidate.stopIds.includes(stop.id))
        .length > 1,
  );
  assert.ok(
    sharedStop,
    'Line 44 should include at least one stop shared with another line.',
  );
  return sharedStop;
}

const publicTransitDataset = {
  source: {
    name: rawTransitData.source.name,
    datasetUrl: rawTransitData.source.datasetUrl,
    license: rawTransitData.source.license,
    licenseUrl: rawTransitData.source.licenseUrl,
    checkedAt: '2026-12-02T12:00:00Z',
    updatedAt: '2026-11-25T04:01:25Z',
    lastImportedAt: '2026-12-01T10:30:00Z',
    declaredServiceStart: '2026-11-01',
    declaredServiceEnd: '2026-11-20',
    validityState: 'outdated',
    timeZone: 'Europe/Madrid',
    archiveSha256: rawTransitData.source.archiveSha256,
    schedulesAreRealtime: false,
  },
  services: rawTransitData.services,
  serviceExceptions: rawTransitData.serviceExceptions,
  stops: [
    ...rawTransitData.stops.map((stop) => ({
      ...stop,
      sourceKind: 'gtfs_emt',
      manualQualityStatus: null,
    })),
    {
      id: 'smoke-manual-stop',
      sourceKind: 'manual',
      name: 'Parada lanzadera provisional',
      reference: 'M-01',
      coordinates: { latitude: 40.4455, longitude: -3.7262 },
      url: '',
      manualQualityStatus: 'provisional',
    },
  ],
  lines: [
    ...rawTransitData.lines.map((line) => ({
      ...line,
      sourceKind: 'gtfs_emt',
      manualQualityStatus: null,
    })),
    {
      id: 'smoke-manual-line-m1',
      sourceKind: 'manual',
      reference: 'M1',
      name: 'Lanzadera provisional campus',
      url: '',
      color: '#D52B1E',
      textColor: '#FFFFFF',
      manualQualityStatus: 'provisional',
      stopIds: ['smoke-manual-stop'],
      patterns: [
        {
          id: 'm1-1',
          directionId: '0',
          headsign: 'Paraninfo Circular',
          stopIds: ['smoke-manual-stop'],
          shapeDistances: [null],
          shapes: [],
          trips: [],
        },
      ],
    },
  ],
};

const checkedAt = new Date().toISOString();
const routePlaces = JSON.parse(
  readFileSync(
    join(repositoryRoot, 'apps/mobile/src/features/campus/data/campus-places.json'),
    'utf8',
  ),
)
  .filter((place) => ['osm-way-15431483', 'osm-way-15431484'].includes(place.id))
  .map((place) => ({
    publicId: place.id,
    name: place.name,
    coordinates: place.coordinates,
    categoryCode: 'building',
    categoryName: 'Edificios',
    aliases: [],
    sourceName: 'OpenStreetMap',
    sourceReference: place.source.url,
    sourceLicense: place.source.license,
    checkedAt: place.source.checkedAt,
    isOutdated: false,
  }));
const publicCatalog = {
  categories: [
    { code: 'reading', name: 'Salas de lectura', iconText: 'L', displayOrder: 1 },
    { code: 'garden', name: 'Jardines', iconText: 'J', displayOrder: 2 },
    { code: 'building', name: 'Edificios', iconText: 'E', displayOrder: 3 },
  ],
  places: [
    ...routePlaces,
    {
      ...routePlaces[0],
      publicId: 'smoke-library',
      name: 'Biblioteca publicada',
      categoryCode: 'reading',
      categoryName: 'Salas de lectura',
      sourceName: 'Inventario del campus',
      isOutdated: true,
    },
  ],
  accessibility: [
    {
      publicId: 'ramp',
      placePublicId: 'smoke-library',
      title: 'Rampa de la biblioteca',
      affectedScope: 'Entrada principal',
      certaintyStatus: 'affected',
      restrictionSummary: 'Rampa cerrada por obras',
      sourceName: 'Inspección del campus',
      checkedAt,
      isOutdated: false,
      isVerifiedAccessible: false,
    },
    {
      publicId: 'elevator-outdated',
      placePublicId: 'smoke-library',
      title: 'Ascensor lateral',
      affectedScope: 'Planta baja',
      certaintyStatus: 'confirmed',
      restrictionSummary: null,
      sourceName: 'Revisión interna UniMovil',
      checkedAt: '2026-06-15T09:00:00Z',
      isOutdated: true,
      isVerifiedAccessible: true,
    },
  ],
};

const publicIncident = {
  publicId: 'smoke-parking',
  category: 'parking',
  description: 'Incidencia de prueba en el aparcamiento.',
  status: 'received',
  updatedAt: '2026-11-27T10:00:00Z',
  latitude: 40.45,
  longitude: -3.72,
};

const publicNotice = {
  publicId: 'smoke-notice',
  title: 'Obras en acceso norte de Informática',
  summary: 'Paso peatonal cerrado temporalmente.',
  body: 'Utiliza el acceso sur mientras duren las obras.',
  category: 'closure',
  priority: 'high',
  affectedZone: 'Facultad de Informática',
  coordinates: { latitude: 40.445, longitude: -3.726 },
  startsAt: new Date(Date.now() - 86400000).toISOString(),
  expiresAt: new Date(Date.now() + 86400000).toISOString(),
  updatedAt: '2026-11-28T12:00:00Z',
  sourceName: 'Obras Campus',
  isRestriction: true,
  affectsRouting: true,
  routeImpactNote: 'Evitar acceso norte hasta nuevo aviso.',
};

async function checkPageWidth(page, viewport) {
  const overflow = await page.evaluate(
    'document.documentElement.scrollWidth > window.innerWidth',
  );
  assert.equal(
    overflow,
    false,
    `Horizontal overflow on ${page.url()} at ${viewport.width}px.`,
  );
}

async function checkDoubledText(page, viewport) {
  // Scale rendered text, including pixel-based RN Web styles, without zooming the map.
  const clipped = await page.evaluate(() => {
    const text = [...globalThis.document.querySelectorAll('#root *')].filter(
      (el) =>
        !el.closest('.leaflet-container, [aria-hidden=true]') &&
        [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) &&
        el.clientWidth,
    );
    const sizes = text.map((el) => {
      const css = globalThis.getComputedStyle(el);
      return [
        el,
        el.getAttribute('style'),
        parseFloat(css.fontSize),
        parseFloat(css.lineHeight),
      ];
    });
    try {
      for (const [el, , size, line] of sizes) {
        el.style.fontSize = size * 2 + 'px';
        if (line) el.style.lineHeight = line * 2 + 'px';
      }
      const failures = text.filter(
        (el) =>
          el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1,
      );
      if (
        !sizes.length ||
        globalThis.document.documentElement.scrollWidth > globalThis.innerWidth
      )
        return ['invalid layout'];
      return failures.map((el) => el.textContent.slice(0, 40));
    } finally {
      for (const [el, style] of sizes) {
        if (style === null) el.removeAttribute('style');
        else el.setAttribute('style', style);
      }
    }
  });
  assert.deepEqual(
    clipped,
    [],
    'Clipped text at 200% on ' +
      page.url() +
      ' (' +
      viewport.width +
      '): ' +
      clipped.join(', '),
  );
}

async function checkKeyboardAndTextAlternative(page, viewport) {
  const category = page.getByRole('checkbox', { name: /^Salas de lectura,/ });
  const mapError = page.getByText('No se pudo cargar el mapa base.', { exact: true });
  await mapError.waitFor();
  const filterBox = await category.boundingBox();
  const errorBox = await mapError.boundingBox();
  const mapBox = await page.locator('.leaflet-container').boundingBox();
  assert.ok(
    filterBox &&
      errorBox &&
      mapBox &&
      filterBox.y + filterBox.height <= errorBox.y &&
      errorBox.y + errorBox.height <= mapBox.y,
    'The map error must remain readable between the category filters and the map.',
  );
  await category.press('Space');
  await page.getByRole('checkbox', { name: 'Salas de lectura, inactiva' }).waitFor();
  await category.press('Space');
  await page.getByRole('checkbox', { name: 'Salas de lectura, activa' }).waitFor();
  const toggle = page.getByTestId('toggle-map-list');
  const location = page.getByTestId('show-current-location');
  await location.focus();
  await page.keyboard.press('Tab');
  assert.ok(
    await toggle.evaluate(
      (el) =>
        globalThis.document.activeElement === el &&
        globalThis.getComputedStyle(el).outlineStyle !== 'none',
    ),
    'Tab must visibly focus the list toggle.',
  );
  await page.keyboard.press('Shift+Tab');
  assert.ok(
    await location.evaluate((el) => globalThis.document.activeElement === el),
    'Shift+Tab must return to location.',
  );
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: 'Lugares del campus' }).waitFor();
  await checkDoubledText(page, viewport);
  await toggle.press('Enter');
  await page.locator('.leaflet-container').waitFor();
}

async function verifyIncidents(page) {
  await page.getByRole('link', { name: 'Incidencias', exact: true }).click();
  await page.waitForURL(`${baseUrl}/incidents`);
  await page.getByRole('heading', { name: 'Incidencias de movilidad' }).waitFor();
  await page.getByRole('heading', { name: 'Incidencias públicas' }).waitFor();
  await page.getByRole('button', { name: 'Actualizar' }).waitFor();
  await page.getByRole('radio', { name: 'Todas', exact: true }).waitFor();
  await page
    .getByRole('textbox', { name: 'Buscar lugar para filtrar incidencias por zona' })
    .waitFor();
  await page.getByText(publicIncident.description, { exact: true }).waitFor();
  await page
    .getByRole('link', { name: 'Inicia sesión para confirmar esta incidencia' })
    .waitFor();
  await page.getByRole('radio', { name: 'En revisión' }).press('Space');
  await page.getByText('No hay incidencias publicadas en esta categoría.').waitFor();
  await page.keyboard.press('ArrowLeft');
  await page.getByRole('radio', { name: 'Recibida', checked: true }).waitFor();
  await page.keyboard.press('ArrowLeft');
  await page.getByRole('radio', { name: 'Cualquier estado', checked: true }).waitFor();
  await page.getByText(publicIncident.description, { exact: true }).waitFor();
}

async function verifyNotices(page) {
  await page.getByRole('link', { name: 'Avisos', exact: true }).click();
  await page.waitForURL(`${baseUrl}/notices`);
  await page
    .getByRole('heading', { name: 'Avisos y restricciones del campus' })
    .waitFor();
  await page.getByText(publicNotice.title, { exact: true }).waitFor();
  await page
    .getByRole('tab', { name: 'Cierre o restricción', exact: true })
    .press('Space');
  await page
    .getByRole('tab', { name: 'Cierre o restricción', selected: true })
    .waitFor();
  await page.keyboard.press('ArrowLeft');
  await page.getByRole('tab', { name: 'Todas', selected: true }).waitFor();
  await page.getByRole('button', { name: new RegExp(publicNotice.title) }).click();
  await page
    .getByText(`Zona afectada: ${publicNotice.affectedZone}`, { exact: true })
    .waitFor();
  await page.getByText(`Fuente: ${publicNotice.sourceName}`, { exact: true }).waitFor();
  await page.getByText(publicNotice.routeImpactNote, { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Ver zona en el mapa' }).click();
  await page.waitForURL((url) => url.pathname === '/');
  const noticeMarkerTitle = `Aviso: ${publicNotice.title}, zona ${publicNotice.affectedZone}`;
  const noticeMarker = page.getByTitle(noticeMarkerTitle).filter({ visible: true });
  // Wait for Leaflet to finish centering the selected notice before clicking it.
  await page.waitForFunction((title) => {
    const markers = globalThis.document.querySelectorAll('.leaflet-marker-icon');
    const marker = Array.from(markers).find(
      (element) =>
        element.getAttribute('title') === title &&
        element.querySelector('.notice-marker-selected') &&
        element.getBoundingClientRect().width > 0,
    );
    const map = marker?.closest('.leaflet-container')?.getBoundingClientRect();
    if (!map?.width || !map.height) return false;
    const rect = marker.getBoundingClientRect();
    return (
      Math.abs(rect.left + rect.width / 2 - map.left - map.width / 2) < 2 &&
      Math.abs(rect.top + rect.height / 2 - map.top - map.height / 2) < 2
    );
  }, noticeMarkerTitle);
  await noticeMarker.click();
  await page.waitForURL((url) => url.pathname === '/notices');
  await page.getByRole('heading', { name: publicNotice.title, exact: true }).waitFor();
}

async function verifyPrivateInbox(page) {
  const user = { id: 'smoke-user', email: 'smoke@example.invalid' };
  const notification = {
    id: '11111111-1111-4111-8111-111111111111',
    category: 'general',
    eventType: 'notice_published',
    resourceType: 'notice',
    resourceId: publicNotice.publicId,
    createdAt: new Date().toISOString(),
    readAt: null,
  };
  const responses = new Map([
    ['/api/auth/session', { user }],
    ['/api/me', { ...user, relationship: 'student' }],
    ['/api/me/favorites', { favorites: [] }],
    ['/api/me/preferences', {}],
    ['/api/me/personal-data', {}],
    ['/api/me/saved-routes', { routes: [] }],
    ['/api/me/history', { entries: [] }],
    ['/api/me/notifications', { notifications: [notification] }],
  ]);
  const readPath = `/api/me/notifications/${notification.id}/read`;
  let markedRead = false;
  await page.route(
    (url) => responses.has(url.pathname) || url.pathname === readPath,
    (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const headers = {
        'Access-Control-Allow-Origin': baseUrl,
        'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Allow-Methods': 'GET, PATCH, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      };
      if (request.method() === 'OPTIONS')
        return route.fulfill({ status: 204, headers });
      if (path === readPath && request.method() === 'PATCH') {
        markedRead = true;
        notification.readAt = new Date().toISOString();
        return route.fulfill({ headers, json: { notification } });
      }
      return route.fulfill({ headers, json: responses.get(path) });
    },
  );
  await page.goto(`${baseUrl}/account`, { waitUntil: 'networkidle' });
  await page
    .getByTestId('notifications-permission-card')
    .getByText('No disponible en esta superficie')
    .waitFor();
  await page.getByRole('heading', { name: 'Avisos de tu cuenta' }).waitFor();
  await page.getByText('Sin leer', { exact: true }).waitFor();
  await page
    .getByRole('button', { name: /Sin leer.*Nuevo aviso del campus/ })
    .press('Enter');
  await page.waitForURL(
    (url) =>
      url.pathname === '/notices' &&
      url.searchParams.get('noticeId') === publicNotice.publicId,
  );
  assert.ok(markedRead, 'Opening the inbox entry must mark it as read');
  await page.getByRole('heading', { name: publicNotice.title, exact: true }).waitFor();
}

async function verifyNoticeRecovery(page, viewport) {
  let attempts = 0;
  const endpoint = '**/api/notices';
  const simulate = (route) => {
    attempts++;
    if (attempts === 1) return route.abort('failed');
    if (attempts === 2)
      return route.fulfill({
        status: 503,
        json: {
          message: 'SELECT token FROM users /srv/private',
          stack: 'C:/private/trace',
          category: 'server',
          code: 'SERVER',
          retryable: true,
        },
      });
    return route.fulfill({ json: { items: [] } });
  };
  await page.route(endpoint, simulate);
  try {
    await page.goto(`${baseUrl}/notices`);
    for (const [state, action] of [
      ['network', 'Comprueba la conexión'],
      ['server', 'Comprueba el resultado'],
    ]) {
      const banner = page.getByTestId(`state-${state}`);
      await banner.getByRole('alert').getByText(new RegExp(action)).waitFor();
      assert.equal(await page.getByTestId('state-empty').count(), 0);
      assert.doesNotMatch(
        await page.locator('body').innerText(),
        /SELECT token|stack|C:\/private|\/srv\/private|Bearer /i,
      );
      await checkPageWidth(page, viewport);
      await banner.getByRole('button', { name: 'Reintentar' }).click();
    }
    const empty = page.getByTestId('state-empty');
    await empty.getByText('Sin resultados', { exact: true }).waitFor();
    assert.equal(await empty.getByRole('alert').count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Reintentar' }).count(), 0);
    assert.equal(attempts, 3);
    await checkPageWidth(page, viewport);
  } finally {
    await page.unroute(endpoint, simulate);
  }
}

async function assertNoPersistentTooltips(page, failureMessage) {
  await page.mouse.move(0, 0);
  await page.waitForFunction(
    () => globalThis.document.querySelectorAll('.leaflet-tooltip').length === 0,
    undefined,
    { timeout: 2000 },
  );
  assert.equal(await page.locator('.leaflet-tooltip').count(), 0, failureMessage);
}

async function verifyViewport(browser, viewport) {
  const page = await browser.newPage({ viewport });
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, 'Notification', {
      configurable: true,
      value: undefined,
    });
  });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.route(`${baseUrl}/**`, serveExport);
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort());
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ json: { user: null } }),
  );
  await page.route(
    (url) => url.pathname === '/api/incidents',
    (route) => {
      const status = new URL(route.request().url()).searchParams.get('status');
      const incidents =
        status && status !== publicIncident.status ? [] : [publicIncident];
      return route.fulfill({ json: { incidents } });
    },
  );
  await page.route(
    (url) => url.pathname === '/api/notices',
    (route) => {
      return route.fulfill({ json: { items: [publicNotice] } });
    },
  );

  for (const [collection, items] of Object.entries(publicCatalog)) {
    await page.route(
      (url) => url.pathname === `/api/catalog/${collection}`,
      (route) => route.fulfill({ json: { items } }),
    );
  }
  await page.route(
    (url) => url.pathname === '/api/transit/dataset',
    (route) => route.fulfill({ json: publicTransitDataset }),
  );
  try {
    await verifyNoticeRecovery(page, viewport);
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'UniMovil' }).waitFor();
    await page.getByLabel('Buscar lugares del campus').waitFor();
    await page.locator('.leaflet-container').waitFor();
    await checkDoubledText(page, viewport);
    await checkKeyboardAndTextAlternative(page, viewport);

    const placeSearch = page.getByLabel('Buscar lugares del campus');
    await placeSearch.fill('biblioteca');
    await page
      .getByRole('button', { name: /Biblioteca/i })
      .first()
      .waitFor();
    await page
      .getByRole('button', { name: /Biblioteca/i })
      .first()
      .click();
    await page.getByRole('checkbox', { name: 'Salas de lectura, activa' }).waitFor();
    const categoryOrder = await page
      .getByRole('checkbox')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')));
    assert.deepEqual(categoryOrder, [
      'Salas de lectura, activa',
      'Jardines, activa',
      'Edificios, activa',
    ]);

    await page
      .getByText(/Biblioteca publicada · Fuente: Inventario del campus/)
      .waitFor();
    await assertNoPersistentTooltips(
      page,
      'Selecting a place should not leave a permanent tooltip open over nearby markers.',
    );
    await page.getByText('Información antigua · revisión pendiente.').waitFor();
    await page.getByRole('button', { name: /Accesibilidad y movilidad/ }).click();
    await page.getByRole('heading', { name: 'Rampa de la biblioteca' }).waitFor();
    await page.getByText('Entrada principal · Afectado').waitFor();
    await page.getByText('Rampa cerrada por obras').waitFor();
    await page.getByText(/Fuente: Inspección del campus/).waitFor();
    await page.getByRole('heading', { name: 'Ascensor lateral' }).waitFor();
    await page.getByText('Planta baja · Desconocido').waitFor();
    assert.equal(
      await page.getByText('Información antigua · revisión pendiente.').count(),
      2,
      'Both the outdated selected place and the outdated accessibility resource should display review warnings.',
    );
    await checkPageWidth(page, viewport);
    await page.getByRole('button', { name: 'Cómo llegar', exact: true }).press('Enter');
    const destinationInput = page.getByLabel('Destino de la ruta');
    await destinationInput.waitFor();
    assert.equal(await destinationInput.inputValue(), 'Biblioteca publicada');
    await placeSearch.fill('');
    await page.getByLabel('Origen de la ruta').fill('Facultad de Farmacia');
    await page
      .getByRole('button', { name: 'Facultad de Farmacia', exact: true })
      .click();
    await destinationInput.fill('Facultad de Medicina');
    await page
      .getByRole('button', { name: 'Facultad de Medicina', exact: true })
      .click();
    await page.getByRole('heading', { name: 'Ruta a pie estimada' }).waitFor();
    await checkDoubledText(page, viewport);

    await page.getByRole('button', { name: 'Autobuses y paradas' }).click();
    await page.getByText('2026-11-01 a 2026-11-20', { exact: true }).waitFor();
    await page
      .getByText(
        'Actualización del proveedor: 2026-11-25 · Importación: 2026-12-01 · Última comprobación: 2026-12-02',
      )
      .waitFor();
    await page.getByTestId('state-expired').getByText('Vigencia vencida').waitFor();
    await page.getByLabel('Buscar línea de autobús').fill('44');
    await page.getByRole('button', { name: '44: Callao' }).click();

    const sharedStop = findSharedStopForLine44();
    const stopButton = page
      .getByRole('button', {
        name: new RegExp('^Parada [0-9]+: ' + RegExp.escape(sharedStop.name), 'i'),
      })
      .first();
    await stopButton.scrollIntoViewIfNeeded();
    await stopButton.click();
    await assertNoPersistentTooltips(
      page,
      'Selecting a transit stop should not leave a permanent tooltip open over nearby markers.',
    );

    const isaacPeralMarker = page.getByTitle(/Isaac Peral.*parada de autobús/i).first();
    await isaacPeralMarker.click();
    await page.getByRole('heading', { name: /^Línea 44:/ }).waitFor();
    await assertNoPersistentTooltips(
      page,
      'Selecting a transit stop on the map should not leave a persistent tooltip open.',
    );
    await page
      .getByText('Horario GTFS desactualizado · periodo de servicio vencido.', {
        exact: true,
      })
      .waitFor();
    await page.getByRole('link', { name: 'Consultar avisos de EMT Madrid' }).waitFor();
    const hasScheduleOrEmptyNotice = await page
      .getByText(/Próximas salidas programadas|no contiene salidas próximas/i)
      .count();
    assert.ok(
      hasScheduleOrEmptyNotice > 0,
      'The selected stop should show schedule data or its empty state.',
    );

    await page.getByLabel('Buscar línea de autobús').fill('M1');
    await page.getByRole('button', { name: 'M1: Paraninfo Circular' }).click();
    await page.getByText('Origen: Registro manual · Provisional.').waitFor();

    await checkPageWidth(page, viewport);
    await verifyIncidents(page);
    await checkDoubledText(page, viewport);
    await checkPageWidth(page, viewport);
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await verifyNotices(page);
    await checkDoubledText(page, viewport);
    await checkPageWidth(page, viewport);

    const privateMarker = 'qa-private-marker';
    const injected = new URLSearchParams({
      token: privateMarker,
      email: `${privateMarker}@example.invalid`,
      userId: privateMarker,
    });
    await page.goto(`${baseUrl}/?v=1&share=place&placeId=inexistente&${injected}`, {
      waitUntil: 'networkidle',
    });
    await page
      .getByText('El lugar compartido ya no está disponible o fue desactivado.')
      .waitFor();
    assert.equal(
      (await page.locator('body').innerText()).includes(privateMarker),
      false,
    );
    await page.getByLabel('Buscar lugares del campus').fill('biblioteca');
    await page
      .getByRole('button', { name: /Biblioteca publicada/i })
      .first()
      .waitFor();
    await page.goto(`${baseUrl}/?v=1&share=place&placeId=smoke-library&${injected}`, {
      waitUntil: 'networkidle',
    });
    await page
      .getByText(/Biblioteca publicada · Fuente: Inventario del campus/)
      .waitFor();
    await page.getByTestId('share-place-button').click();
    const feedback = await page.getByTestId('share-place-feedback').innerText();
    assert.match(feedback, /placeId=smoke-library/);
    assert.doesNotMatch(feedback, /token=|email=|userId=|qa-private-marker/);

    await page.getByRole('link', { name: 'Cuenta', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/account');
    await page
      .getByRole('heading', { name: 'Idioma y formato de presentación' })
      .waitFor();
    await page.getByTestId('location-permission-card').waitFor();
    await checkDoubledText(page, viewport);
    const permissionCard = page.getByTestId('notifications-permission-card');
    await permissionCard.getByText('No disponible en esta superficie').waitFor();
    assert.equal(await permissionCard.getByRole('button').count(), 0);
    await page.getByTestId('lang-option-en').click();
    await page.getByRole('heading', { name: 'Your account and preferences' }).waitFor();
    await page.getByRole('radio', { name: 'Imperial (ft / mi)' }).click();
    await page
      .getByRole('radio', { name: 'Imperial (ft / mi)', checked: true })
      .waitFor();
    const [origin, destination] = routePlaces;
    const routeParams = new URLSearchParams({
      v: '1',
      share: 'route',
      ok: 'place',
      or: origin.publicId,
      ol: origin.name,
      dk: 'place',
      dr: destination.publicId,
      dl: destination.name,
    });
    await page.goto(`${baseUrl}/?${routeParams}`, { waitUntil: 'networkidle' });
    await page
      .getByRole('radio', { name: /\d[\d.]* (ft|mi) ·/ })
      .first()
      .waitFor();
    await page.getByRole('link', { name: 'Account', exact: true }).click();
    await page.getByTestId('lang-option-es').click();
    await page.getByRole('radio', { name: 'Métrico (m / km)' }).click();
    await page
      .getByRole('radio', { name: 'Métrico (m / km)', checked: true })
      .waitFor();
    await page.getByRole('heading', { name: 'Tu cuenta y preferencias' }).waitFor();
    await checkPageWidth(page, viewport);
    await page.goto(`${baseUrl}/?${routeParams}`, { waitUntil: 'networkidle' });
    await page
      .getByRole('radio', { name: /\d[\d,]* (m|km) ·/ })
      .first()
      .waitFor();

    await verifyPrivateInbox(page);
    await checkPageWidth(page, viewport);

    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: 'Ayuda', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/help');
    await page
      .getByRole('heading', { name: 'Ayuda, soporte y cambios de versión' })
      .waitFor();
    await page
      .getByTestId('installed-app-version')
      .getByText(`UniMovil v${appConfig.expo?.version ?? '0.1.0'}`, { exact: true })
      .waitFor();
    await page
      .getByTestId('release-stage-notice')
      .getByText('Compilación candidata de desarrollo (no publicada en tiendas)', {
        exact: true,
      })
      .waitFor();
    await page.getByText(/El mapa base no funciona offline/).waitFor();
    await page.getByText(/Las llegadas de autobús no son en tiempo real/).waitFor();
    await page
      .getByText(/No se certifican rutas accesibles sin datos confirmados/)
      .waitFor();
    await page
      .getByText(/Las notificaciones no se entregan remotamente ni en segundo plano/)
      .waitFor();
    await page.getByTestId('support-unconfigured-notice').waitFor();
    await page.getByRole('heading', { name: 'Cambios de esta versión' }).waitFor();
    await page.getByTestId('release-data-preservation').waitFor();
    const faqToggle = page.getByRole('button', {
      name: '¿Cómo consulto el mapa, la búsqueda y qué funciona sin conexión?',
    });
    await faqToggle.click();
    assert.equal(await faqToggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.getByText(/El mapa base no funciona offline/).count(), 0);
    await faqToggle.click();
    assert.equal(await faqToggle.getAttribute('aria-expanded'), 'true');
    await page.getByText(/El mapa base no funciona offline/).waitFor();
    const githubHosts = await page
      .locator('a[href]')
      .evaluateAll((links) =>
        links
          .map((link) => new URL(link.href).hostname.toLowerCase())
          .filter(
            (hostname) => hostname === 'github.com' || hostname.endsWith('.github.com'),
          ),
      );
    assert.deepEqual(githubHosts, []);
    await checkDoubledText(page, viewport);
    await checkPageWidth(page, viewport);
    await page.getByRole('link', { name: /Volver al campus/ }).press('Enter');
    await page.waitForURL((url) => url.pathname === '/');
    await page.getByRole('textbox', { name: 'Buscar lugares del campus' }).waitFor();

    await page.goto(`${baseUrl}/reset-password`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Restablecer contraseña' }).waitFor();
    await page
      .getByText('El enlace de recuperación no es válido o ha caducado. Solicita otro.')
      .waitFor();
    await checkDoubledText(page, viewport);
    await checkPageWidth(page, viewport);
    await page.getByRole('link', { name: 'Volver a la cuenta' }).press('Enter');
    await page.waitForURL((url) => url.pathname === '/account');
    await page.getByRole('link', { name: /Volver al campus/ }).press('Enter');
    await page.waitForURL((url) => url.pathname === '/');
    await page.getByRole('textbox', { name: 'Buscar lugares del campus' }).waitFor();

    assert.deepEqual(pageErrors, [], `Browser page errors at ${viewport.width}px.`);
    stdout.write(
      `Web smoke passed for /, /incidents, /notices, /account, /help and /reset-password at ${viewport.width} × ${viewport.height}\n`,
    );
  } finally {
    await page.close();
  }
}

assert.ok(
  existsSync(join(exportDirectory, 'index.html')),
  'Run npm run export:web first.',
);

const browserLaunchers = new Map([
  ['chromium', chromium],
  ['firefox', firefox],
  ['webkit', webkit],
]);
const options = parseWebMatrixOptions(
  process.argv.slice(2),
  process.env,
  repositoryRoot,
);
const appConfig = JSON.parse(
  readFileSync(join(repositoryRoot, 'apps/mobile/app.json'), 'utf8'),
);
const matrixResults = [];

for (const browserName of options.browsers) {
  const launcher = browserLaunchers.get(browserName);
  const launchOptions =
    browserName === 'chromium' && process.env.PLAYWRIGHT_CHANNEL
      ? { headless: true, channel: process.env.PLAYWRIGHT_CHANNEL }
      : { headless: true };
  let browser;
  const viewportsPassed = [];

  try {
    browser = await launcher.launch(launchOptions);
    for (const viewport of DEFAULT_WEB_VIEWPORTS) {
      await verifyViewport(browser, viewport);
      viewportsPassed.push(`${viewport.width}x${viewport.height}`);
    }
    matrixResults.push({
      browser: browserName,
      version: browser.version(),
      viewportsPassed,
      status: 'passed',
    });
    stdout.write(
      `Browser matrix smoke passed for ${browserName} (${browser.version()}) across ${viewportsPassed.join(', ')}\n`,
    );
  } catch (error) {
    matrixResults.push({
      browser: browserName,
      version: browser?.version() ?? null,
      viewportsPassed,
      status: 'failed',
    });
    console.error(browserName, error);
    process.exitCode = 1;
  } finally {
    await browser?.close();
  }
}

if (options.reportPath) {
  const report = buildWebMatrixReport({
    appVersion: appConfig.expo?.version ?? '0.1.0',
    results: matrixResults,
  });
  mkdirSync(dirname(options.reportPath), { recursive: true });
  writeFileSync(options.reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
}
