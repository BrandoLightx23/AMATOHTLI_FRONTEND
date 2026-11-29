const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const path = require('node:path');

const base = process.env.FRONTEND_URL || 'http://localhost:5173';
const chrome = process.env.BROWSER_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);

async function main() {
  const response = await fetch(`${base}/api/objects?idioma=es`);
  assert.equal(response.status, 200, 'La API debe responder a través del servidor del front');
  const { total, archivos } = await response.json();
  assert.ok(total > 10, 'Se espera el catálogo real, con más de diez registros');
  assert.equal(total, archivos.length);
  const byId = new Map(archivos.map((p) => [String(p.id), p]));
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    for (const width of [1440, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 1000, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`${base}/#coleccion`);
      const cards = page.locator('#coleccion .piece-card');
      await expect(cards).toHaveCount(total);
      assert.deepEqual(new Set(await cards.evaluateAll((nodes) => nodes.map((n) => n.dataset.pieceId))), new Set(byId.keys()));
      await expect(page.locator('.catalog-status')).toHaveCount(0);
      assert.ok(!await page.locator('#coleccion').innerText().then((s) => s.includes('piezas de ejemplo')));

      const firstId = await cards.first().getAttribute('data-piece-id');
      const first = byId.get(firstId);
      const image = cards.first().locator('img');
      await expect(image).toHaveAttribute('src', first.thumbnail || first.localImage || first.url);
      await page.waitForFunction(() => {
        const image = document.querySelector('#coleccion .piece-card img');
        return image?.complete && image.naturalWidth > 0;
      }, null, { timeout: 20000 });
      await cards.first().locator('.piece-copy').click();
      const modal = page.getByRole('dialog');
      await expect(modal).toBeVisible();
      await expect(modal.locator('#modal-title')).toHaveText(first.titulo);
      await expect(modal.locator('dd').filter({ hasText: first.numero_inventario })).toHaveCount(1);
      assert.ok(!(await modal.innerText()).includes('AM-DEMO-'));
      await page.keyboard.press('Escape');

      const search = page.getByLabel('Buscar en la colección', { exact: true });
      await search.fill(first.numero_inventario);
      await expect(cards).toHaveCount(1);
      await expect(cards.first()).toHaveAttribute('data-piece-id', firstId);
      await cards.first().locator('.save').click();
      await page.locator('.saved-toggle').click();
      await search.fill('');
      await expect(cards).toHaveCount(1);
      await page.reload();
      await expect(cards).toHaveCount(total);
      await page.locator('.saved-toggle').click();
      await expect(cards).toHaveCount(1);
      await expect(cards.first()).toHaveAttribute('data-piece-id', firstId);
      await page.locator('.saved-toggle').click();

      if (width < 1000) await page.getByRole('button', { name: 'Filtros', exact: true }).click();
      const culture = archivos.find((p) => p.estilo_cultura !== 'Desconocida').estilo_cultura;
      await page.getByLabel('Filtrar por cultura', { exact: true }).selectOption(culture);
      await expect(cards).toHaveCount(archivos.filter((p) => p.estilo_cultura === culture).length);
      await page.getByLabel('Filtrar por cultura', { exact: true }).selectOption('all');
      const material = archivos[0].material_original || archivos[0].material_tecnica;
      await page.getByLabel('Filtrar por material', { exact: true }).selectOption(material);
      await expect(cards).toHaveCount(archivos.filter((p) => (p.material_original || p.material_tecnica) === material).length);
      await page.getByLabel('Filtrar por material', { exact: true }).selectOption('all');
      await expect(cards).toHaveCount(total);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'La colección debe caber en el viewport');
      await page.screenshot({ path: path.join(__dirname, `catalog-${width}-actual.png`) });

      await page.evaluate(() => { location.hash = 'tiempo'; });
      await expect(page.locator('#tiempo')).toBeVisible();
      await expect(page.locator('#tiempo .piece-card')).toHaveCount(total);
      await page.getByRole('button', { name: 'Sin fecha confirmada', exact: true }).click();
      await expect(page.locator('#tiempo .piece-card')).toHaveCount(archivos.filter((p) => p.year === null).length);

      await page.evaluate(() => { location.hash = 'mapa'; });
      await expect(page.locator('#mapa')).toBeVisible();
      const pins = await page.locator('.map-pin').evaluateAll((nodes) => nodes.map((n) => {
        const r = n.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      }));
      for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) {
        const a = pins[i], b = pins[j];
        assert.ok(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) <= 1 || Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) <= 1, 'Los marcadores no deben bloquearse entre sí');
      }
      const mapId = await page.locator('.map-pin').first().getAttribute('data-piece-id');
      await page.locator('.map-pin').first().click();
      await expect(page.locator('.map-preview')).toBeVisible();
      await page.locator('.map-preview-copy').click();
      await expect(modal).toBeVisible();
      await expect(modal.locator('dd').filter({ hasText: byId.get(mapId).numero_inventario })).toHaveCount(1);
      await page.keyboard.press('Escape');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'El mapa debe caber en el viewport');

      await page.evaluate(() => { location.hash = 'coleccion'; });
      await page.locator('.language>button').click();
      const translatedResponse = page.waitForResponse((r) => r.url().includes('/api/objects?idioma=en'));
      await page.getByRole('button', { name: 'English', exact: true }).click();
      assert.equal((await translatedResponse).status(), 200);
      await expect(cards).toHaveCount(total);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      assert.deepEqual(errors, [], 'La integración no debe causar errores de JavaScript');
      console.log(`${width}px: ${total} registros reales, imágenes, búsqueda, filtros, ficha, guardados, cronología, mapa e idioma OK`);
      await context.close();
    }

    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/api/objects?*', (route) => route.fulfill({ status: 503, json: { message: 'Unavailable' } }));
    await page.goto(`${base}/#mapa`);
    await expect(page.getByRole('alert')).toContainText('No pudimos cargar');
    await expect(page.locator('.piece-card')).toHaveCount(0);
    await page.unroute('**/api/objects?*');
    await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await expect(page.locator('.catalog-status')).toHaveCount(0);
    await expect(page.locator('#coleccion .piece-card')).toHaveCount(total);

    await page.route('**/api/objects?*', (route) => route.fulfill({ json: { total: 0, archivos: [] } }));
    await page.goto(`${base}/#coleccion`);
    await page.reload();
    await expect(page.locator('#coleccion .empty')).toBeVisible();
    await expect(page.locator('.piece-card')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
    assert.deepEqual(errors, []);
    console.log('API caída, recuperación y catálogo vacío: OK; nunca aparecen datos ficticios');
  } finally {
    await browser.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
