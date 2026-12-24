// Does every way of pressing give the blow that was meant, and can the hands be locked? Real fighters and the real hands (src/fight/hands.js), no picture.
// node tools/fight/hands_check.mjs [lines] [fuzz] [aim] [kick]     fuzz: SEEDS=20, SECONDS=60
import { readFileSync } from 'node:fs'; import { arena, man } from './setup.mjs';
const { Fighter } = await import('../../src/fight/fighter.js'), { Mind } = await import('../../src/fight/mind.js'), { Input, Hands } = await import('../../src/fight/hands.js');
const { wrap, rnd, setSeed } = arena, DEG = 180 / Math.PI, FOE = { murmillo: 'thraex', thraex: 'murmillo', secutor: 'retiarius', retiarius: 'secutor', hoplomachus: 'murmillo', provocator: 'provocator' }, what = process.argv.slice(2), all = !what.length;
// a small copy of what play.js does with the view: eyes at the head of the man, no help
export class Table {
  constructor(kind, { skill = null, cutBy = 'mouse', hz = 60, apart = 1.6 } = {}) {
    const a = man(kind), b = man(FOE[kind]); for (const m of [a, b]) { m.shown = true; m.modeL = m.hasShield ? 1 : m.fork ? 2 : 0; m.modeR = 1; m.fatigue = 0; m.base = m.kit.guard; } a.place(0, -apart / 2, 0); b.place(0, apart / 2, Math.PI);
    const F = [new Fighter(a), new Fighter(b)]; F[0].foe = F[1]; F[1].foe = F[0]; this.log = []; this.me = F[0]; this.foe = F[1]; this.mind = skill === null ? null : new Mind(F[1], { skill }); this.input = new Input(); this.hands = new Hands(F[0], this.input, { cutBy }); this.yaw = 0; this.pitch = -0.08; this.dt = 1 / hz; this.turned = [0, 0]; this.pads = []; this.sky = 0; this.was = null;
    F[0].on = (k, w, d) => { this.hands.heard(k, d); this.log.push([this.input.now, k, d]); }; F[1].on = (k, w, d) => { if (d?.by) this.log.push([this.input.now, `his ${k}`, d]); }; this.lost = []; this.hands.onLost = (x, why) => this.lost.push([this.input.now, x, why]);
  }
  step() {
    const { me, foe, input: i, dt, turned } = this, m = me.man, e = foe.man, o = me.order; i.tick(dt); i.clock = null; i.gamepad(this.pads); const tracking = this.hands.steer(true,dt), st = this.hands.stick; if (i.pad && !tracking) i.turn(i.pad.rx * 2.9 * st * dt, i.pad.ry * 1.7 * st * dt, i.now, false); this.yaw -= i.turnX; this.pitch = Math.max(-1.05, Math.min(0.9, this.pitch - i.turnY)); turned[0] = i.turnX * DEG; turned[1] = i.turnY * DEG; i.turnX = i.turnY = 0;
    const dx = e.x - m.x, dz = e.z - m.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, dz), up = (y) => Math.atan2(y - m.head[1], d) * DEG, p = this.pitch * DEG; if (this.was !== null) this.sky -= wrap(to - this.was) * DEG; this.was = to; const alive = !me.gaveUp, s = { alive, pitch: this.pitch - this.hands.led[1] / DEG, far: d, turned, foe: [this.sky, -up(e.y + 1.1), -wrap(to - this.yaw) * DEG, p - up(e.head[1] + 0.1), p - up(e.y)] };
    this.hands.direction.project(this.pitch,o);
    o.yaw = this.yaw + o.aimYaw - this.hands.led[0] / DEG; o.pitch = s.pitch += o.aimPitch; o.right = i.has('KeyD') - i.has('KeyA'); o.forward = i.has('KeyW') - i.has('KeyS'); this.hands.update(dt, o, s); this.hands.show(s);
    if (this.mind) this.mind.think(dt); else Object.assign(foe.order, { yaw: Math.atan2(-dx, -dz), pitch: -0.1 }); for (const f of [me, foe]) f.before(dt); m.update(dt); e.update(dt); for (let k = 0; k < 3; k++) { m.yield(e); e.yield(m); }
  }
  // plays a list of [second, function] and stops after so many seconds
  run(list, seconds) { const t0 = this.input.now, l = list.slice().sort((a, b) => a[0] - b[0]); while (this.input.now - t0 < seconds) { while (l.length && l[0][0] <= this.input.now - t0 + this.dt) l.shift()[1](this.input, this); this.step(); } return this; }
  drives() { return this.log.filter((l) => l[1] === 'drive').map((l) => l[2].line); }
}
const flick = (t, x, y, d = 0.1) => Array.from({ length: 20 }, (_, n) => { const j = (u) => u * u * u * (10 - 15 * u + 6 * u * u), k = (j((n + 1) / 20) - j(n / 20)) / DEG; return [t + (d * (n + 1)) / 20, (i) => i.turn(x * k, y * k, i.now + 0.004)]; }), press = (t, k, long = 0.08) => [[t, (i) => i.down(k, i.now)], [t + long, (i) => i.up(k)]], pad = (o = {}) => ({ connected: true, mapping: 'standard', axes: o.axes ?? [0, 0, 0, 0], buttons: Array.from({ length: 12 }, (_, n) => ({ value: o.b?.includes(n) ? 1 : 0 })) });
const WAYS = { cutR: [-10, 0], cutL: [10, 0], cutD: [0, 9], cutU: [0, -9] };
let bad = 0; const check = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) { bad++; console.log('  WRONG', name, 'got', got, 'wanted', want); } return ok; };
if (all || what.includes('directional')) {
  for (const hz of [30,60,144]) {
    const duel = () => new Table('murmillo',{hz,cutBy:'directional',apart:4});
    for (const [x,y,line,next] of [[1,0,'cutR','cutL'],[-1,0,'cutL','cutR'],[0,-1,'cutD','cutU'],[0,1,'cutU','cutD']]) {
      const t = duel();
      t.run([...flick(.1,x*8,y*8), ...press(.55,'Left'), ...press(1.6,'Left')],2.5);
      check([hz,line],t.drives(),[line,next]);
      check('lock consumes look',t.yaw,0);
      for (const delay of [.11,.32]) {
        const c = duel();
        c.run([...flick(.1,x*8,y*8), ...press(.55,'Left',.04),
          ...press(.55+delay,'Left',.04), ...press(1.23,'Left',.04)],2.3);
        check([hz,line,delay,'chain'],c.log.filter(e=>e[1]==='drive').map(e=>[e[2].line,e[2].flow]),
          [[line,1],[next,2],[line,3]]);
      }
    }
    for (const [x,first] of [[1,'cutR'],[-1,'cutL']]) {
      for (const next of ['thrust','cutD']) {
        const c = duel();
        c.run([...flick(.1,x*8,0), ...press(.4,'Left',.05),
          ...(next==='cutD' ? flick(.62,0,-8,.06) : []),
          ...press(.71,next==='cutD' ? 'Left' : 'Middle',.05),
          ...(next==='cutD' ? press(1.23,'Middle',.05) : [])],2.2);
        check([hz,first,next],c.log.filter(e=>e[1]==='drive').map(e=>[e[2].line,e[2].flow]),
          next==='cutD' ? [[first,1],[next,2],['thrust',3]] : [[first,1],[next,2]]);
      }
    }
    const t = duel();
    t.run([...press(.1,'Left',.65), ...flick(.11,0,-7)],1.5);
    check('redirect held cut',t.drives(),['cutD']);
    t.run([...press(.1,'Tab'), ...flick(.25,8,0)],.5);
    check('free look',[t.hands.direction.locked,Math.abs(t.yaw)>.1],[false,true]);
    t.run(press(.1,'Tab'),.3);
    check('relock',t.hands.direction.locked,true);
    for (const [name,list,want] of [
      ['feint',[...press(.1,'Left',.6),...press(.4,'Right',.6)],[]],
      ['thrust',press(.1,'Middle'),['thrust']],
      ['shove',press(.1,'KeyF'),['bash']],
      ['covered stab',[...press(.1,'Right',.9), ...press(.4,'Left')],['thrust']]
    ]) {
      const a = duel(); a.run(list,1.3); check([hz,name],a.drives(),want);
    }
    for (const key of ['Left','Middle']) {
      const target = duel(), h = target.hands, d = h.direction;
      target.run([...press(.05,key,.65), ...flick(.35,11,18)],.58);
      check([key,hz,'aiming'],[h.view.precision,h.view.offsetX>0,h.view.offsetY>0,d.line],[true,true,true,'cutR']);
      const ray = {}; d.project(-.1,ray);
      check('right and low',ray.aimYaw<0 && ray.aimPitch<-.2,true);
      target.run([], .18);
      check('release retains aim',d.aiming,true);
      // Orders are sampled before the fighter advances to recovery.
      for (let frame=0; frame<2*hz && target.me.attacking; frame++) target.step();
      target.step();
      check(['aim clears',key,hz,target.me.state,target.me.t,target.drives()],[d.aiming,d.u,d.v],[false,0,0]);
      check('same guard',target.drives(),[key==='Left'?'cutR':'thrust']);
    }
    const game = duel();
    game.pads = [pad({axes:[0,0,-1,0]})]; game.step();
    check('stick left',game.me.order.guardLine,'cutL');
    game.pads = [pad({axes:[0,0,0,-1]})]; game.step();
    check('stick rotates',game.me.order.guardLine,'cutD');
    game.pads = [pad({b:[11]})]; game.step(); game.step();
    check('RS toggles once',game.hands.direction.locked,false);
    const touch = duel(); touch.input.touch = true;
    check('touch keeps swipe controls',touch.hands.directional,false);
    const b = duel(); b.run(press(.1,'ShiftLeft',.5),.3);
    check('sprint',[b.me.order.sprint,b.me.order.dash],[true,false]);
  }
  // Same thrust, same stance and distance. Let collision decide what the
  // point reaches, including an intervening shield.
  for (const [kind,down,part] of [['secutor',-12,'head'],['secutor',14,'chest'],['secutor',34,'thighL'],['murmillo',34,'shield']]) {
    setSeed(12);
    const t = new Table(kind,{apart:1.55,cutBy:'directional'});
    t.run([...press(.2,'Middle',.62),...flick(.51,0,down)],1.9);
    const hit = t.log.find(l=>/^his (wound|armour|block|parry)$/.test(l[1]));
    check(['precision contact',kind,down],hit?.[2].what,part);
  }
  console.log('Directional controls checked at 30, 60 and 144 Hz');
}
if (all || what.includes('buttons')) {
  let total = 0;
  for (const kind of Object.keys(FOE)) for (const hz of [30,60,144]) {
    const cases = [
      ['KeyJ',false,'cutR'], ['Left',true,'cutL'], ['Middle',false,'cutD'], ['KeyR',true,'cutU'],
      ['KeyH',false,'cutL'], ['KeyT',false,'cutU'], ['KeyE',false,'thrust'],
      [7,false,'cutR'], [7,true,'cutL'], [1,false,'cutD'], [1,true,'cutU'],
      [[-1,0],false,'cutR'], [[1,0],false,'cutL'], [[0,1],false,'cutD'], [[0,-1],false,'cutU']
    ];
    for (const [k,reverse,line] of cases) for (const aim of [-1,1]) {
      const t = new Table(kind,{hz,cutBy:'buttons'}), i = t.input;
      i.turn(aim * 0.13,0);
      if (typeof k === 'number') t.pads = [pad({axes:[0,0,aim,0],b:reverse?[4,k]:[k]})];
      else if (Array.isArray(k)) { i.swipe(...k); i.tap('Left'); }
      else { if (reverse) i.down('ShiftRight'); i.tap(k); i.up('ShiftRight'); }
      t.step(); t.pads = []; t.run([],0.72);
      const want = line === 'thrust' ? [t.hands.thrust(-0.08)] : t.hands.can(line) ? [line] : [];
      check([kind,hz,k,reverse,aim],t.drives(),want);
      total++;
    }
  }
  console.log(total,'direct input cases');
}
if (all || what.includes('lines')) for (const hz of [30, 60, 144]) for (const kind of Object.keys(FOE)) {
  let n = 0, good = 0; const t = (name, list, want, o = {}, len = 1.6) => { n++; setSeed(5); const T = new Table(kind, { hz, ...o }); T.run([], 0.3); T.run(list, len); good += check(`${kind} ${hz} ${name}`, T.drives(), Array.isArray(want) ? want : [want]); return T; };
  const probe = new Table(kind), H = probe.hands, own = H.lines(), has = (l) => own.includes(l), stab = H.thrust(-0.08), main = H.main(-0.08); if (hz === 60) console.log(kind, own.join(' '));
  for (const l in WAYS) { const w = has(l) ? l : stab, [x, y] = WAYS[l]; for (const lead of [0.1, 0.05, 0]) { t(`mouse ${l}, flick ${lead} s before`, [...flick(0.2 - lead, x, y), ...press(0.2, 'Left')], w); } t(`mouse ${l} gathered`, [...flick(0.14, x, y), ...press(0.2, 'KeyJ', 0.7)], w);
    const key = { cutR: 'KeyA', cutL: 'KeyD', cutD: 'KeyS', cutU: 'KeyW' }[l]; t(`step ${l}`, [...press(0.1, key, 0.3), ...press(0.2, 'Left')], w, { cutBy: 'step' }); const ax = [0, 0, Math.sign(x), Math.sign(y)]; t(`pad ${l}`, [[0.15, (i, T) => { T.pads = [pad({ axes: ax })]; }], [0.2, (i, T) => { T.pads = [pad({ axes: ax, b: [7] })]; }], [0.3, (i, T) => { T.pads = [pad()]; }]], w); }
  t('still mouse', press(0.2, 'Left'), main); t('tap within one picture', [[0.2, (i) => i.tap('Left')]], main); for (const k of ['KeyE', 'Side']) t(`thrust ${k}`, press(0.2, k), stab); t('thrust wheel', [[0.2, (i) => i.tap('WheelUp')]], stab); t('thrust pad', [[0.2, (i, T) => { T.pads = [pad({ b: [5] })]; }], [0.3, (i, T) => { T.pads = [pad()]; }]], stab);
  t('thrust low', [[0.1, (i) => i.turn(0, 0.3, i.now, false)], ...press(0.3, 'KeyE')], H.thrust(-0.4)); t('thrust over', [[0.1, (i) => i.turn(0, -0.3, i.now, false)], ...press(0.3, 'KeyE')], H.thrust(0.2)); if (probe.me.man.hasShield) { const T = t('behind the shield', [...press(0, 'Right', 1.2), ...press(0.4, 'Left')], stab); if (!T.log.some((l) => l[1] === 'drive' && l[2].behind)) check(`${kind} behind`, false, true); for (const gap of [0, 0.017, 0.04]) t(`both buttons, left ${gap} s sooner`, [...press(0.4, 'Left', 0.4), ...press(0.4 + gap, 'Right', 0.8)], stab, {}, 2); const S = t('shove', press(0.2, 'KeyF'), ['bash']); void S; }
  t('feint', [...press(0.2, 'Left', 0.6), ...press(0.36, 'Right', 0.4)], []); if (has('hook')) t('hook', press(0.2, 'KeyQ'), 'hook'); if (has('cutR') && has('cutL')) { t('change while gathering', [...flick(0.14, -10, 0), ...press(0.2, 'Left', 1), ...flick(0.75, 24, 0)], 'cutL', {}, 2); t('cut into thrust while gathering', [...flick(0.14, -10, 0), ...press(0.2, 'Left', 0.8), ...press(0.6, 'KeyE')], stab, {}, 2); t('thrust into cut while gathering', [...press(0.2, 'KeyE', 0.8), ...flick(0.55, -12, 0), ...press(0.6, 'Left')], 'cutR', {}, 2); t('flow: right, left, by hand', [...flick(0.14, -10, 0), ...press(0.2, 'Left'), ...flick(0.62, 10, 0), ...press(0.68, 'Left')], ['cutR', 'cutL'], {}, 2.4); }
  if (main === 'cutR') t('flow, still mouse', [...press(0.2, 'Left'), ...press(0.7, 'Left')], ['cutR', 'cutL'], {}, 2.4); console.log(kind, `${hz} pictures a second: ${good} of ${n}`);
}
if (all || what.includes('fuzz')) { const seeds = +(process.env.SEEDS ?? 12), long = +(process.env.SECONDS ?? 60), sum = {}; for (const kind of Object.keys(FOE)) { const R = { presses: 0, blows: 0, silent: 0, stuck: 0, dead: 0 }; for (let s = 0; s < seeds; s++) {
  setSeed(100 + s); let q = 7919 * (s + 1); const r = () => (q = (q * 48271) % 2147483647) / 2147483647, T = new Table(kind, { skill: 0.6, hz: [30, 60, 144][s % 3] }), I = T.input, KEYS = ['Left', 'Left', 'Left', 'Left', 'KeyE', 'WheelUp', 'Right', 'KeyF', 'Space', 'KeyQ', 'KeyW', 'KeyS', 'KeyA', 'KeyD'], up = {}, mine = [], real = T.hands.press.bind(T.hands); T.hands.press = (p) => { mine.push(p); real(p); }; let next = 0, t = 0, inState = 0, was = 'free', rate = 0.1;
  while (t < long) {
    if (T.me.gaveUp || T.foe.gaveUp || T.me.strength < 40 || T.foe.strength < 40) for (const f of [T.me, T.foe]) { f.gaveUp = false; f.strength = 100; f.breath = f.wind = 100; f.bleeding = 0; f.wounds = {}; f.dregs = 0; } t += T.dt; if ((next -= T.dt) < 0) { if (r() < 0.05) rate = [0.03, 0.1, 0.3, 0.8][(r() * 4) | 0]; next = r() * 2 * rate; const k = KEYS[(r() * KEYS.length) | 0]; if (k === 'WheelUp') { I.tap(k); } else if (!I.keys.has(k)) { I.down(k); up[k] = t + r() * r() * 1.5; } if (r() < 0.4) I.turn((r() - 0.5) * 0.3, (r() - 0.5) * 0.2); }
    for (const k in up) if (up[k] < t) { I.up(k); delete up[k]; } T.yaw += 0.1 * wrap(Math.atan2(T.foe.man.x - T.me.man.x, T.foe.man.z - T.me.man.z) - T.yaw); T.pitch += 0.1 * (-0.1 - T.pitch); T.step();
    inState = T.me.state === was && T.me.state !== 'free' ? inState + T.dt : 0; was = T.me.state; if (inState > (was === 'haul' ? 7 : 2.4)) { R.stuck++; console.log('  STUCK', kind, s, was, t.toFixed(2)); inState = -99; } }
  for (const k of [...I.keys]) I.up(k); T.mind = null; Object.assign(T.foe.order, { strike: false, bash: false, net: false, forward: 0, right: 0 }); T.foe.man.place(T.me.man.x + 8, T.me.man.z, 0); T.me.caught = T.me.caught && null; T.run([], 3); const n = T.drives().length; if (T.me.state !== 'free') { R.dead++; console.log('  NOT FREE', kind, s, T.me.state); } T.yaw = 0; T.run(press(0.05, 'Left'), 1); if (T.drives().length !== n + 1) { R.dead++; console.log('  DEAD', kind, s, T.me.state, T.me.busy, T.lost.at(-1)); }
  R.presses += mine.length; R.silent += mine.filter((p) => !p.fate).length; for (const p of mine) R[p.fate] = (R[p.fate] ?? 0) + 1; R.blows += n; for (const l of T.lost) sum[`${l[1]} ${l[2]}`] = (sum[`${l[1]} ${l[2]}`] ?? 0) + 1; } bad += R.silent + R.stuck + R.dead; console.log(kind, JSON.stringify(R)); } console.log('presses that came to nothing, all told to him:', JSON.stringify(sum)); }
if (all || what.includes('aim')) for (const kind of ['murmillo', 'thraex', 'retiarius']) for (const l of ['cutR', 'cutL', 'cutD', 'cutU']) { const line = [`${kind} ${l}`.padEnd(18)]; for (const size of [6, 12, 25, 40]) { setSeed(5); const T = new Table(kind), [x, y] = WAYS[l], k = size / Math.hypot(x, y); let worst = 0; T.run([], 0.3); T.run([...flick(0.14, x * k, y * k, 0.075 + 0.0035 * size), ...press(0.2, 'Left', 0.1)], 0.01); const t0 = T.input.now; let left = [...flick(0.14, x * k, y * k, 0.075 + 0.0035 * size), ...press(0.2, 'Left', 0.1)].sort((a, b) => a[0] - b[0]), hit = null; for (let n = 0; n < 70; n++) { while (left.length && left[0][0] <= T.input.now - t0 + T.dt) left.shift()[1](T.input, T); T.step(); if (T.me.state === 'drive') { const o = T.me.order, e = T.foe.man, m = T.me.man; worst = Math.max(worst, Math.abs(wrap(o.yaw - Math.atan2(e.x - m.x, e.z - m.z))) * DEG, Math.abs(o.pitch + 0.08) * DEG); } } hit = T.log.find((q) => /his (wound|armour|block|parry)/.test(q[1])); line.push(`${size}: off ${worst.toFixed(1)}, look ${(wrap(T.yaw) * DEG).toFixed(0)}/${(T.pitch * DEG).toFixed(0)}, ${hit ? `${hit[1]} ${hit[2].what ?? ''}` : 'nothing'}`.padEnd(46)); } console.log(line.join(' ')); }
if (all || what.includes('kick')) { const src = readFileSync(new URL('../../src/fight/view.js', import.meta.url), 'utf8'), play = readFileSync(new URL('../../src/fight/play.js', import.meta.url), 'utf8'), num = (n) => +src.match(new RegExp(`${n} = ([\\d.]+)`))[1], KICK = eval(`(${play.match(/export const KICK = (\{.*\});/)[1]})`), S = num('SPRING'), D = num('DAMP'), W = num('SPREAD');
  for (const l in KICK) { if (/heavy|ebb/.test(l)) continue; const [r, u, f, k0] = KICK[l]; for (const c of [0, 1]) { const k = k0 * (1 + KICK.heavy * c), A = [r * 0.8 * k, u * 0.6 * k, f * 1.1 * k, (-f * 0.55 + u * 0.35) * k, -r * 0.45 * k, -r * 0.7 * k], P = A.map(() => 0), V = A.map(() => 0); let top = 0, when = 0, late = 0, far = 0; let ebb = false; for (let t = 0; t < 0.6; t += 0.001) { if (!ebb && t >= KICK.ebb[0]) { ebb = true; [r * 0.8 * k, u * 0.6 * k, f * 1.1 * k, (-f * 0.55 + u * 0.35) * k, -r * 0.45 * k, -r * 0.7 * k].forEach((a, i) => { A[i] -= a * KICK.ebb[1]; }); } for (let i = 0; i < 6; i++) { const come = A[i] * (1 - Math.exp(-0.001 / W)); A[i] -= come; V[i] += come + (-S * P[i] - D * V[i]) * 0.001; P[i] += V[i] * 0.001; } const a = Math.hypot(P[3], P[4], P[5]) * DEG; if (a > top) { top = a; when = t; } if (t > 0.25) late = Math.max(late, a); far = Math.max(far, Math.hypot(P[0], P[1], P[2])); } console.log(l.padEnd(7), c ? 'gathered' : 'light   ', `turns ${top.toFixed(2)} deg at ${when.toFixed(2)} s, at most ${late.toFixed(2)} deg after 0.25 s, moves ${(far * 1000).toFixed(0)} mm`); } } }
console.log(bad ? `${bad} WRONG` : 'all as meant'); process.exit(bad ? 1 : 0);
