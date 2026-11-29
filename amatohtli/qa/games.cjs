const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');

const base = process.env.FRONTEND_URL || 'http://localhost:5173';
const executablePath = process.env.BROWSER_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);

async function main() {
  const engine = await import('../games/engine.js');
  const response = await fetch(`${base}/api/objects?idioma=es`);
  assert.equal(response.status, 200);
  const { archivos } = await response.json();
  const realPieces = new Map(archivos.map((p) => [String(p.id), p]));
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    for (const width of [1440, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 1000, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(`${base}/#juegos`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('[data-game]')).toHaveCount(5);
      await expect(page.locator('[data-game]:enabled')).toHaveCount(5, { timeout: 15000 });
      await expect(page.locator('#juegos .coming-soon')).toHaveCount(0);
      const open = async (id) => {
        await page.locator(`[data-game="${id}"]`).click();
        await expect(page.locator(`[data-active-game="${id}"]`)).toBeVisible();
      };
      const back = async () => {
        await page.locator('.game-back').click();
        await expect(page.locator('[data-active-game="hub"]')).toBeVisible();
      };
      const easy = () => page.locator('.game-choice').first().click();
      const stat = (name) => page.locator(`[data-stat="${name}"]`);
      const audit = async (step) => {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}px overflow: ${step}`);
        assert.deepEqual(errors, [], `${width}px JS errors: ${step}`);
      };

      await open('memorama');
      for (const [level, count] of [[0, 12], [1, 20], [2, 30]]) {
        await page.locator('.game-choice').nth(level).click();
        await expect(page.locator('.memory-card')).toHaveCount(count);
        const ids = await page.locator('.memory-card').evaluateAll((nodes) => nodes.map((n) => n.dataset.pieceId));
        assert.ok(ids.every((id) => realPieces.has(id)), 'Memory cards must use backend objects');
        await audit(`memory difficulty ${level}`);
        await back(); await open('memorama');
      }
      await easy();
      let cards = await page.locator('.memory-card').evaluateAll((nodes) => nodes.map((n, index) => ({ index, id: n.dataset.pieceId })));
      const pair = (id) => cards.filter((card) => card.id === id);
      const firstId = cards[0].id;
      for (const card of pair(firstId)) await page.locator('.memory-card').nth(card.index).click();
      await expect(stat('score')).toHaveText('150');
      const remaining = cards.filter((card) => card.id !== firstId);
      const wrongA = remaining[0], wrongB = remaining.find((card) => card.id !== wrongA.id);
      await page.locator('.memory-card').nth(wrongA.index).click();
      await page.locator('.memory-card').nth(wrongB.index).click();
      await expect(page.locator('.memory-card.revealed:not(.matched)')).toHaveCount(0, { timeout: 3000 });
      await expect(stat('score')).toHaveText('130');
      for (const id of new Set(remaining.map((card) => card.id))) for (const card of pair(id)) await page.locator('.memory-card').nth(card.index).click();
      await expect(page.locator('.game-result')).toBeVisible();
      assert.ok(Number(await stat('final-score').innerText()) >= 1080);
      await page.getByRole('button', { name: 'Jugar de Nuevo', exact: true }).click();
      await expect(stat('score')).toHaveText('0');
      cards = await page.locator('.memory-card').evaluateAll((nodes) => nodes.map((n, index) => ({ index, id: n.dataset.pieceId })));
      const other = cards.find((card) => card.id !== cards[0].id);
      await page.locator('.memory-card').first().click(); await page.locator('.memory-card').nth(other.index).click();
      await page.getByRole('button', { name: 'Reiniciar', exact: true }).click();
      await page.waitForTimeout(1100);
      await expect(stat('moves')).toHaveText('0'); await expect(stat('score')).toHaveText('0');
      await expect(page.locator('.memory-card.revealed')).toHaveCount(0);
      console.log(`${width}px: Memorama, 3 dificultades, fallo, victoria y reinicio pendiente OK`);
      await back();

      await open('match_piece');
      await easy();
      for (let round = 1; round <= 3; round++) {
        const images = await page.locator('[data-image-id]').evaluateAll((nodes) => nodes.map((n) => n.dataset.imageId));
        assert.equal(images.length, 4);
        assert.ok(images.every((id) => realPieces.has(id)));
        const titles = await page.locator('[data-name-id]').allInnerTexts();
        assert.equal(new Set(titles).size, 4);
        // Se puede empezar por el nombre o por la imagen.
        await page.locator(`[data-name-id="${images[0]}"]`).click();
        await page.locator(`[data-image-id="${images[0]}"]`).click();
        if (round === 1) {
          await page.locator(`[data-image-id="${images[1]}"]`).click();
          await page.locator(`[data-name-id="${images[2]}"]`).click();
          await expect(page.locator('.game-feedback')).toContainText('no coinciden');
          await expect(stat('score')).toHaveText('75');
          await expect(page.locator(`[data-image-id="${images[1]}"]`)).toBeEnabled();
        }
        for (const id of images.slice(1)) {
          await page.locator(`[data-image-id="${id}"]`).click();
          await page.locator(`[data-name-id="${id}"]`).click();
        }
        await expect(page.locator('.game-result')).toBeVisible();
        await page.getByRole('button', { name: round === 3 ? 'Ver Resultados' : 'Siguiente Ronda', exact: true }).click();
      }
      await expect(stat('final-score')).toHaveText('1175');
      console.log(`${width}px: Une la pieza, 3 rondas, selección en ambos órdenes y puntuación OK`);
      await back();

      for (const [id, field] of [['guess_culture', 'estilo_cultura'], ['where_from', 'pais']]) {
        await open(id);
        await page.getByRole('button', { name: 'Empezar partida', exact: true }).click();
        const seen = new Set();
        for (let round = 1; round <= 10; round++) {
          const objectId = await page.locator('.quiz-layout').getAttribute('data-piece-id');
          assert.ok(realPieces.has(objectId)); assert.ok(!seen.has(objectId)); seen.add(objectId);
          const answer = realPieces.get(objectId)[field];
          const options = await page.locator('[data-answer]').evaluateAll((nodes) => nodes.map((n) => n.dataset.answer));
          assert.equal(new Set(options).size, 4);
          const value = round === 1 ? options.find((option) => option !== answer) : answer;
          await page.locator(`[data-answer=${JSON.stringify(value)}]`).click();
          await expect(page.locator('[data-answer]:enabled')).toHaveCount(0);
          await expect(page.locator('.quiz-option.correct')).toHaveCount(1);
          await page.getByRole('button', { name: round === 10 ? 'Ver resultado' : 'Siguiente pieza', exact: true }).click();
        }
        await expect(stat('final-score')).toHaveText('9 / 10');
        await audit(id); await back();
        console.log(`${width}px: ${id}, 10 piezas reales distintas, respuestas, fin y puntuación OK`);
      }

      await page.clock.install();
      await open('museo_match');
      await page.locator('.game-choice').nth(1).click();
      const board = () => page.locator('.museum-tile').evaluateAll((nodes) => nodes.map((n) => Number(n.dataset.type)));
      await expect(page.locator('.museum-tile')).toHaveCount(64);
      let initial = await board();
      assert.equal(engine.findMatches(initial).length, 0);
      assert.ok(engine.legalMove(initial));
      await page.locator('[data-cell="0"]').focus();
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.cell), '1');
      await page.keyboard.press('Enter');
      await expect(page.locator('[data-cell="1"]')).toHaveAttribute('aria-pressed', 'true');
      await page.keyboard.press('Enter');
      let invalid;
      for (let a = 0; a < 64 && !invalid; a++) for (const b of [a + 1, a + 8]) {
        if (b < 64 && engine.areNeighbors(a, b) && !engine.findMatches(engine.swapCells(initial, a, b)).length) { invalid = [a, b]; break; }
      }
      for (const cell of invalid) await page.locator(`[data-cell="${cell}"]`).click();
      await page.clock.runFor(500);
      await expect(page.locator('.museum-board')).toHaveAttribute('aria-busy', 'false');
      assert.deepEqual(await board(), initial);
      await expect(stat('moves')).toHaveText('25');
      for (let move = 0; move < 25; move++) {
        const current = await board(), valid = engine.legalMove(current);
        assert.ok(valid);
        for (const cell of valid) await page.locator(`[data-cell="${cell}"]`).click();
        await page.clock.runFor(10000);
        if (move < 24) {
          await expect(page.locator('.museum-board')).toHaveAttribute('aria-busy', 'false');
          await expect(stat('moves')).toHaveText(String(24 - move));
          assert.equal(engine.findMatches(await board()).length, 0);
          assert.ok(engine.legalMove(await board()));
        }
      }
      await expect(page.locator('.game-result')).toBeVisible();
      assert.ok(Number(await stat('final-score').innerText()) >= 25 * 60);
      await page.getByRole('button', { name: 'Cambiar Modo', exact: true }).click();
      await page.locator('.game-choice').first().click();
      await page.clock.fastForward(61000);
      await expect(page.locator('.game-result')).toBeVisible();
      await expect(stat('remaining')).toHaveText('0 s');
      await page.getByRole('button', { name: 'Cambiar Modo', exact: true }).click();
      await page.locator('.game-choice').nth(2).click();
      const valid = engine.legalMove(await board());
      for (const cell of valid) await page.locator(`[data-cell="${cell}"]`).click();
      await page.getByRole('button', { name: 'Reiniciar', exact: true }).click();
      await page.clock.runFor(10000);
      await expect(stat('score')).toHaveText('0');
      await expect(page.locator('.museum-tile')).toHaveCount(64);
      await page.getByRole('button', { name: 'Terminar práctica', exact: true }).click();
      await expect(page.locator('.game-result')).toBeVisible();
      await back();
      console.log(`${width}px: Museo Match, tablero 8x8, teclado, intercambio inválido, cascadas, 25 movimientos, 60 segundos y reinicio OK`);

      await page.locator('.language>button').click();
      await page.getByRole('button', { name: 'English', exact: true }).click();
      await expect(page.locator('[data-game]:enabled')).toHaveCount(5, { timeout: 15000 });
      await expect(page.locator('#games-title')).toContainText('Look, remember.');
      await open('guess_culture');
      await page.getByRole('button', { name: 'Start game', exact: true }).click();
      await expect(page.locator('.quiz-question h3')).toContainText('Which culture');
      await page.evaluate(() => { location.hash = 'coleccion'; });
      await expect(page.locator('.games-app')).toHaveCount(0);
      await page.evaluate(() => { location.hash = 'juegos'; });
      await expect(page.locator('[data-active-game="hub"]')).toBeVisible();
      await audit('language and navigation');
      await context.close();
    }

    for (const width of [1024, 768, 320]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
      await page.goto(`${base}/#juegos`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('[data-game]:enabled')).toHaveCount(5, { timeout: 15000 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.locator('[data-game="museo_match"]').click();
      await page.locator('.game-choice').nth(2).click();
      await expect(page.locator('.museum-tile')).toHaveCount(64);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.close();
    }

    const page = await browser.newPage();
    const errors = []; page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/api/objects?*', (route) => route.fulfill({ status: 503, json: { message: 'Unavailable' } }));
    await page.goto(`${base}/#juegos`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.locator('[data-game]:enabled')).toHaveCount(0);
    await page.unroute('**/api/objects?*');
    await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await expect(page.locator('[data-game]:enabled')).toHaveCount(5, { timeout: 15000 });
    await page.route('**/api/objects?*', (route) => route.fulfill({ json: { total: 0, archivos: [] } }));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-game]')).toHaveCount(5);
    await expect(page.locator('[data-game]:enabled')).toHaveCount(0);
    assert.deepEqual(errors, []);
    console.log('1024/768/320px, idiomas, navegación, API caída, recuperación y catálogo vacío OK');
  } finally { await browser.close(); }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
