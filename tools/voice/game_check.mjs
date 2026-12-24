// A real page, real audio clock, and a forced outcome so we hear a voluntary surrender.
// Run with tools/serve.js on PORT. The optional SHOTS directory receives screenshots.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const problems = [];
  page.on('pageerror', e => { problems.push(e.message); console.error(e); });
  page.on('console', m => {
    if (/^(Voice left out|voice:|voice |No sound here:|Subtitles:|intro: voice|intro sound:)/.test(m.text())) problems.push(m.text());
    if (m.type() === 'error' || m.text().startsWith('Heard ')) console.log(m.text());
  });
  await page.goto('http://127.0.0.1:' + (process.env.PORT ?? 5173) + '/?webgl&low&still&rt&least&nowarm&without=addCity,addFacadeDetail,addStatues,addInterior');
  await page.waitForFunction(() => document.body.classList.contains('ready') || /could not start/i.test(document.getElementById('step')?.textContent), null, { timeout: 480000 });
  await page.setViewportSize({ width: 1100, height: 650 });
  console.log('Game ready');
  await page.evaluate(async () => {
    const g = window.colosseum, c = g.ctx, v = c.voice;
    g.renderer.setAnimationLoop(null);
    const ui = window.ui = await import('/src/ui/kit.js');
    ui.setPref('calm', true);
    window.spoken = [];
    window.observe = () => v.listen(l => {
      if (!l) return;
      spoken.push(l);
      console.log('Heard ' + [l.cue, l.who, l.name, l.la].join(' / '));
    });
    let last = performance.now(), audioTime;
    // Keep game time and speech time together without drawing the whole building in software.
    setInterval(() => {
      // A software audio device can advance more slowly than the wall clock.
      // Keep the scripted entrance in sync with actual buffer playback.
      const t = performance.now(), ac = c.sound?.mixer?.ac;
      const now = ac?.state === 'running' ? ac.currentTime : undefined;
      const dt = Math.min(0.08, now != null && audioTime != null ? Math.max(0, now - audioTime) : (t - last) / 1000);
      audioTime = now;
      last = t;
      for (const f of c.updates) f(dt, t / 1000);
      c.view?.();
    }, 1000 / 30);
  });
  async function press(words) {
    const b = page.getByRole('button', { name: words, exact: true }).last();
    await b.click({ timeout: 15000 }); console.log('Selected', words);
  }
  const heard = (cue, timeout = 30000) => page.waitForFunction(cue => spoken.some(l => l.cue === cue), cue, { timeout: timeout * 2 });
  const shot = async name => { if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/' + name + '.png' }); };
  const backToTitle = async () => {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.career') && !colosseum.ctx.voice.speaking.length);
  };
  await press('Career');
  await press('Condemned');
  await press('Murmillo');
  await page.locator('.career.names nav button').first().click();
  await page.waitForFunction(() => document.getElementById('voice-line')?.textContent.includes('Dominus'), null, { timeout: 15000 });
  await shot('order');
  await page.evaluate(() => { window.unlisten = observe(); });
  await heard('career.order');
  await press('Your record');
  await heard('career.record');
  assert.match(await page.evaluate(() => spoken.find(l => l.cue === 'career.record').la), /murmillo, tiro\./i);
  await shot('record');
  await press('Back');
  assert.deepEqual(await page.evaluate(() => colosseum.ctx.voice.speaking), []);
  await press('Train');
  await heard('career.trainer');
  await backToTitle();
  // Use only the temporary browser context's save. Make each scene through the career's own rules.
  await page.evaluate(async () => {
    const life = await import('/src/career/life.js');
    window.visit = scene => {
      const man = scene && life.born({ origin: 'volunteer', name: 'Pugnax', kind: 'murmillo', seed: 1234 });
      if (scene === 'wound') man.wounds.push({ left: 10, weeks: 10, value: 0.37, part: 'armL' });
      if (scene === 'eve') for (let i = 0; i < 3; i++) life.spend(man, 'train');
      if (scene === 'sword') life.fought(man, { winner: 'me', sword: true });
      if (scene === 'stone') life.fought(man, { winner: 'foe', killed: 'me' });
      if (!life.save({ v: 1, man, past: [] })) throw Error('Could not prepare ' + scene);
      spoken.length = 0;
    };
    visit(null);
  });
  await press('Career');
  await press('Volunteer');
  await press('Murmillo');
  await page.locator('.career.names nav button').first().click();
  await heard('career.oath');
  await backToTitle();
  for (const [scene, cue, who] of [['wound', 'doctor', 'doctor'], ['eve', 'eve', 'guest'],
    ['sword', 'sword', 'herald'], ['stone', 'died', 'comrade']]) {
    await page.evaluate(scene => visit(scene), scene);
    await press('Career');
    if (scene === 'wound') await press('Rest');
    await heard('career.' + cue);
    const line = await page.evaluate(() => spoken.at(-1));
    assert.equal(line.who, who);
    if (scene === 'stone') assert.match(line.la, /Pugnax, pugnae unius/i);
    await backToTitle();
  }
  assert.equal(await page.evaluate(() => colosseum.ctx.sound.mixer.menu), 0.35);
  await page.evaluate(async () => {
    spoken.length = 0;
    if (!await colosseum.ctx.school.start('murmillo')) throw Error('Could not start lesson');
  });
  await heard('train.look', 15000);
  await page.waitForFunction(() => colosseum.ctx.sound.mixer.menu === 1);
  assert.ok(await page.evaluate(() => spoken.find(l => l.cue === 'train.look').shown));
  await page.evaluate(() => { colosseum.ctx.fight.leave(); spoken.length = 0; });
  assert.deepEqual(await page.evaluate(() => colosseum.ctx.voice.speaking), []);
  const who = await page.evaluate(async () => {
    const c = colosseum.ctx, f = c.fight;
    if (!f.start('murmillo', 0, { intro: 'full' })) throw Error('Could not start a fight');
    return f.bout.names.foe;
  });
  console.log('Opponent on the card', who);
  await heard('gate.name', 20000);
  assert.equal(await page.evaluate(() => colosseum.ctx.sound.mixer.menu), 1);
  await heard('gate.wait');
  await heard('gate.helmet', 18000);
  await heard('gate.luck');
  await heard('gate.go');
  await page.evaluate(() => colosseum.ctx.intro.skip(true));
  await heard('crowd.emperor');
  await heard('herald.pair');
  assert.ok(await page.evaluate(name => spoken.find(l => l.cue === 'herald.pair').en.includes(name), who));
  await page.evaluate(() => colosseum.ctx.intro.skip());
  await heard('ref.ready');
  await heard('ref.begin');
  await page.evaluate(() => {
    const b = colosseum.ctx.fight.bout;
    b.decide = function () { this.released = true; this.with = true; };
    b.yield(b.player);
  });
  await heard('ref.hold');
  await heard('foe.yield');
  assert.equal(await page.evaluate(() => spoken.find(l => l.cue === 'foe.yield').who), 'me');
  await heard('herald.quiet', 15000);
  await heard('ref.free', 15000);
  await heard('herald.won');
  await page.evaluate(() => colosseum.ctx.fight.leave());
  assert.deepEqual(await page.evaluate(() => colosseum.ctx.voice.speaking), []);

  const rival = await page.evaluate(() => {
    window.spoken.length = 0;
    const f = colosseum.ctx.fight;
    if (!f.start('murmillo', 1, { intro: 'off' })) throw Error('Could not start the second fight');
    return f.bout.names.foe;
  });
  await heard('ref.ready');
  await heard('ref.begin');
  await page.evaluate(() => {
    const b = colosseum.ctx.fight.bout;
    b.decide = function () { this.released = true; this.with = true; };
    if (!b.yield(1 - b.player)) throw Error('Could not surrender');
  });
  await heard('foe.yield');
  await heard('ref.free', 20000);
  await heard('herald.won');
  await heard('foe.thanks', 45000);
  for (const cue of ['foe.yield', 'foe.thanks']) {
    const l = await page.evaluate(cue => spoken.find(l => l.cue === cue), cue);
    assert.equal(l.who, 'gladiator');
    assert.equal(l.name, rival);
  }
  await page.evaluate(() => { colosseum.ctx.fight.leave(); unlisten(); });
  assert.deepEqual(await page.evaluate(() => colosseum.ctx.voice.speaking), []);
  assert.deepEqual(problems, []);
  console.log('Passed career, lesson, gate, entrance, both surrenders, mercy, thanks and exit in the game.');
} finally {
  await browser.close();
}
