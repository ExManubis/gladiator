// Run with tools/serve.js on PORT. Exercise the real MP3 decoder and spatial mixer.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium',
  args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', e => console.error(e));
  await page.goto(`http://127.0.0.1:${process.env.PORT ?? 5173}/tools/sound/test.html`);
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 120000 });
  console.log(await page.evaluate(async () => {
    const { THREE, Mixer, c, light, index, rooms } = window.kit;
    const { makeVoice } = await import('/src/voice/voice.js');
    const ac = new AudioContext(), camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 1.65, 0);
    const bout = { state: 'fight', refs: [{ m: { head: [0, 1.7, -3] } }], fighters: [], player: 0 };
    const ctx = { camera, bvh: c.bvh, light, fight: { mode: 'bout', on: true, bout } };
    const mixer = new Mixer(ac, ctx, index);
    mixer.buf.fx = {};
    mixer.addRooms(rooms);
    ctx.sound = { mixer };
    const voice = makeVoice(ctx), wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const analyser = ac.createAnalyser(), samples = new Float32Array(analyser.fftSize);
    mixer.master.connect(analyser);
    voice.listen(() => {});
    await ac.resume();
    for (let i = 0; i < 500 && (!voice.loaded || !voice.kept); i++) { voice.update(0); await wait(10); }
    if (!voice.loaded || !voice.kept) throw Error('Referee audio did not load');
    const heard = [];
    async function check(cue, trigger) {
      trigger();
      voice.update(0.15);
      const line = voice.speaking.find(l => l.cue === cue);
      if (!line) throw Error('Missing ' + cue);
      let peak = 0;
      const end = ac.currentTime + line.time + 0.15;
      while (ac.currentTime < end) {
        await wait(20);
        voice.update(0.02);
        analyser.getFloatTimeDomainData(samples);
        for (const v of samples) peak = Math.max(peak, Math.abs(v));
      }
      if (!(peak > 0.001)) throw Error('Silent ' + line.id);
      heard.push(line.id);
    }
    for (const kind of ['ready', 'begin', 'stop', 'resume'])
      await check('ref.' + kind, () => voice.on(kind, null, {}, bout));
    for (const [cue, max] of Object.entries({ hold: 1.5, free: 1, strike: 1, draw: 2.1 }))
      await check('ref.' + cue, () => voice.say('ref.' + cue, { max, at: bout.refs[0].m.head }));
    const hold = voice.say('ref.hold', { at: bout.refs[0].m.head });
    if (!hold) throw Error('Missing referee hold');
    const expectLevel = (want) => {
      const gain = mixer.speechGain.gain.value;
      if (Math.abs(gain - want) > 0.04) throw Error(`Crowd gain ${gain}, wanted ${want}`);
    };
    await wait(250); expectLevel(0.55);
    mixer.volumes({ voice: 0 }); await wait(250); expectLevel(1);
    mixer.volumes({ voice: 1 }); await wait(250); expectLevel(0.55);
    hold.stop(); await wait(1100); expectLevel(1);
    await ac.close();
    return heard;
  }));
} finally { await browser.close(); }
