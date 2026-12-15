import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { DEFAULT_WEB_VIEWPORTS } from './lib/web-matrix.mjs';

const origin = 'http://localhost';
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });

async function verifyNavigation(viewport, role) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const responses = new Map([
    [
      '/api/auth/session',
      { user: { id: 'test-user', email: null, role, accountStatus: 'active' } },
    ],
    ['/api/admin/incidents', { incidents: [], total: 0 }],
    ['/api/admin/managers', { managers: [] }],
    ['/api/admin/notices', { notices: [], total: 0 }],
  ]);
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().method() !== 'GET')
      return route.abort();
    const path = url.pathname;
    if (responses.has(path)) return route.fulfill({ json: responses.get(path) });
    if (path === '/') return route.fulfill({ path: 'apps/admin/dist/index.html' });
    if (/^\/assets\/[\w.-]+\.(css|js)$/.test(path))
      return route.fulfill({ path: 'apps/admin/dist' + path });
    return route.fulfill({ status: 404 });
  });
  try {
    await page.goto(origin);
    const nav = page.getByRole('navigation', { name: 'Navegación administrativa' });
    await nav.waitFor();
    const button = (name) => nav.getByRole('button', { name, exact: true });
    for (const name of ['Cuentas y roles', 'Auditoría administrativa']) {
      assert.equal(await button(name).count(), role === 'admin' ? 1 : 0);
    }
    const queue = button('Cola de incidencias');
    if (role === 'user') {
      assert.equal(await nav.getByRole('button').count(), 1);
      await button('Cerrar sesión').waitFor();
      await page.getByRole('heading', { name: 'Acceso restringido' }).waitFor();
      return;
    }
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    assert.ok(
      await page
        .getByRole('main')
        .evaluate((el) => el === globalThis.document.activeElement),
    );
    await queue.focus();
    await page.keyboard.press('Tab');
    const notices = button('Avisos y restricciones');
    assert.ok(
      await notices.evaluate(
        (el) =>
          el === globalThis.document.activeElement &&
          globalThis.getComputedStyle(el).outlineStyle === 'solid',
      ),
    );
    await page.keyboard.press('Enter');
    await nav
      .locator('button[aria-pressed=true]')
      .filter({ hasText: 'Avisos y restricciones' })
      .waitFor();
    assert.ok(
      await notices.evaluate((el) =>
        globalThis.getComputedStyle(el).textDecorationLine.includes('underline'),
      ),
    );
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Space');
    await nav
      .locator('button[aria-pressed=true]')
      .filter({ hasText: 'Cola de incidencias' })
      .waitFor();
    for (const scale of ['100%', '200%']) {
      await page.addStyleTag({ content: 'html {font-size:' + scale + '}' });
      assert.ok(
        await page.evaluate(
          () =>
            globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
        ),
        'Administrative queue overflows at ' + viewport.width + 'px and ' + scale,
      );
    }
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

try {
  for (const viewport of DEFAULT_WEB_VIEWPORTS) {
    for (const role of ['admin', 'manager', 'user'])
      await verifyNavigation(viewport, role);
    console.log('Admin navigation passed at ' + viewport.width + 'px');
  }
} finally {
  await browser.close();
}
