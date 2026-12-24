// PORT=5247 node tools/voice/cast_check.mjs with tools/serve.js on that port.
// The game mix, browser MP3 decoder, settings, and actual button clicks. No synthetic sounds.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium',
  args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e); });
  page.on('console', m => { if (/^(Voice left out|voice:|voice )/.test(m.text())) errors.push(m.text()); });
  await page.goto('http://127.0.0.1:' + (process.env.PORT ?? 5173) + '/tools/sound/test.html');
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 120000 });
  await page.addStyleTag({ url: '/src/style.css' });
  await page.addStyleTag({ url: '/src/touch/touch.css' });
  await page.evaluate(async () => (await import('/src/ui/fonts.js')).ready);
  await page.evaluate(async () => {
    const { THREE, Mixer, c, light, index, rooms } = window.kit;
    const { makeVoice } = await import('/src/voice/voice.js');
    const { settingsScreen } = await import('/src/ui/settings.js');
    const ui = window.ui = await import('/src/ui/kit.js');
    const ac = new AudioContext(), camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 1.65, 0);
    const ctx = { camera, bvh: c.bvh, light, fight: { mode: 'off', settings: ui.prefs() } };
    const mixer = new Mixer(ac, ctx, index);
    mixer.buf.fx = {};
    mixer.addRooms(rooms);
    ctx.sound = { mixer };
    ctx.voice = makeVoice(ctx);
    window.colosseum = { ctx };
    const analyser = ac.createAnalyser(), samples = new Float32Array(analyser.fftSize);
    mixer.plain.connect(analyser);
    mixer.master.connect(analyser);
    window.peak = () => {
      analyser.getFloatTimeDomainData(samples);
      return samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    };
    await ac.resume();
    ui.applyPrefs();
    settingsScreen('sound');
  });
  const open = page.getByRole('button', { name: 'Hear the voices' });
  await open.click({ timeout: 5000 });
  const buttons = page.locator('.cast [data-actor]');
  await buttons.first().waitFor({ timeout: 5000 });
  const actors = await buttons.evaluateAll(list => list.map(b => b.dataset.actor));
  assert.equal(new Set(actors).size, 20, actors.join(', '));
  const read = page.locator('.cast .reading');
  for (const id of actors) {
    const b = page.locator('.cast [data-actor="' + id + '"]');
    await b.click();
    await page.waitForFunction(() => document.querySelector('.cast [lang=la]').textContent.length > 0, null, { timeout: 4500 });
    const lines = await read.locator('p').allTextContents();
    assert.ok(lines.length === 2 && lines.every(Boolean), id + ' needs both languages');
    await page.waitForFunction(() => peak() > 0.001, null, { timeout: 4500 });
    console.log(id, lines[0]);
    // Let the previous voice fade before testing the next, even on a very fast machine.
    await page.evaluate(() => ui.back());
    await page.waitForFunction(() => peak() < 0.00005);
    await open.click();
    await buttons.first().waitFor();
  }
  const longest = await page.evaluate(async () => {
    const { lines } = await (await fetch('/assets/voice/voice.json')).json();
    const length = l => l.la.length + l.en.length;
    return Object.values(lines).sort((a, b) => length(b) - length(a))[0];
  });
  for (const [width, height, size] of [[1366, 768, 1], [1366, 768, 1.3], [844, 390, 1], [844, 390, 1.3], [667, 375, 1.3], [568, 320, 1]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(n => { ui.setPref('text', n); document.documentElement.classList.toggle('touch', innerWidth < 900); }, size);
    await buttons.first().click();
    await page.waitForFunction(() => document.querySelector('.cast [lang=la]').textContent);
    await page.evaluate(() => document.fonts.ready);
    await read.evaluate((e, line) => {
      e.querySelector('[lang=la]').textContent = line.la;
      e.querySelector('.small').textContent = line.en;
    }, longest);
    const bounds = await read.boundingBox();
    const list = await page.locator('.cast .menu-list').boundingBox();
    assert.ok(bounds.y >= list.y + list.height - 1, 'caption obscures names');
    const keys = await page.locator('#keys').boundingBox();
    if (keys) assert.ok(bounds.y + bounds.height < keys.y, JSON.stringify({ width, height, size, keys, bounds }));
    assert.ok(bounds && bounds.y >= 0 && bounds.y + bounds.height <= height + 1, JSON.stringify({ width, height, size, bounds }));
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/cast-' + width + '-' + size + '.png' });
  }
  await page.evaluate(() => ui.setPref('voice', 0));
  await buttons.last().click();
  assert.match(await read.innerText(), /Sound is off/);
  await page.evaluate(() => { ui.setPref('voice', 1); ui.back(); });
  await open.waitFor();
  assert.deepEqual(errors, []);
  console.log('All 20 cast members decoded and heard in Settings. Muting and closing passed.');
} finally {
  await browser.close();
}
