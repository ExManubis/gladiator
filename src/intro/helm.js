// The helmet that is put on the player before a bout, seen with his own eyes (docs/INTRO.md, beat `helmet`): held before him, turned, lifted over his brow, let down.
// makeHelm(ctx) gives { begin, beat, update, end, at, gaze, grips }.
//   at, gaze: a point worth looking at and how much, 0..1, for whoever draws his look. grips: [[x, y, z], [x, y, z]], the two places by which the helmet (or the net) can be held just now.
// It is a copy of his own helmet with the same points and materials, which has a real inner side. The moment it sits it gives way, behind a blink, to the picture of the rim that the fight has always had (view.js).
// Helmet on last: R, after Pseudo-Quintilian, Declamation 9. How it was handed over, turned and tied: S. The retiarius has no helmet: he gets his net, and his shoulder guard is pulled tight.
import * as THREE from 'three/webgpu';
import { normalWorld, positionLocal, smoothstep, vec3 } from 'three/tsl';
import { MOVING, CLOSE } from '../shadows.js';

const { sin, cos, exp, PI, min } = Math, soft = (a, b, x) => { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
// All places in metres from his eye: right, up, backwards. The frame is that of his body, and while the helmet comes down that of his head.
const EYE = new THREE.Vector3(0, 0.082, 0.075), HOLES = 0.092, MIDDLE = new THREE.Vector3(0, 0.11, 0); // his eye and the middle of the helmet, in the frame of the helmet ; HOLES: the height of the two holes of the secutor (measured on murmillo, thraex and secutor; it looks along +z)
// S  the way of the helmet: seconds of the beat, right, up, back, then turned to him (1) or away as he will wear it (0), then how far it tips, radians, beyond facing his eyes: below 0 its crown goes away from him and he looks up into it
const WAY = [
  [0, 0.26, -0.62, -0.62, 0.86, 0.1], [0.7, 0.06, -0.33, -0.52, 0.96, 0.02], [1.2, 0, -0.17, -0.46, 1, 0], [1.6, 0, -0.08, -0.43, 0.93, 0], [2.0, -0.005, 0.02, -0.4, 0.45, -0.1],
  [2.4, 0, 0.16, -0.34, 0.02, -0.5], [3.05, 0, 0.35, -0.12, 0, -0.42], [3.45, 0, 0.31, 0.0, 0, -0.12], [4.12, 0, 0.028, 0.075, 0, 0], [6, 0, 0.028, 0.075, 0, 0]];
const NET_WAY = [[0, 0.3, -0.7, -0.75, 0, 0], [0.7, 0.05, -0.34, -0.66, 0, 0], [1.3, -0.04, -0.26, -0.6, 0, 0], [2, -0.1, -0.3, -0.52, 0, 0], [6, -0.1, -0.3, -0.52, 0, 0]]; // S  the same for the folded net: the place of its loop before it is in his hand
const HELD = [3, 3.5], TAKEN = [1.7, 2.75];  // S  between these times the hands of the attendant let go of the way: of the helmet, of the net
const SEAT = 4.12, WINK = [4.66, 4.84, 4.92, 5.35], USED = 8; // S  it sits; the blink behind which the picture takes its place: closes from, shut from, opens from, open; his eyes are used to the dark in there
const TUGS = [4.3, 4.52], PULLS = [3.75, 4.2, 4.65]; // S  when the ties are drawn: of the helmet, of the shoulder guard
const HEAVY = 18;                            // S  1/s  how quickly it follows the hands
const LARGE = 2;                             // so much larger and further off it is drawn while it passes his face. From the eye that looks the same, and the near plane does not cut it open
const SHOULDER = new THREE.Vector3(-0.5, -0.2, -0.6); // S  where he looks while the guard is tied, from his eye: past its edge, or he would have to wring his neck
const HALF = 0.142, PALM = 0.025;            // m  from its middle to a hand on each side; so far a hand lies below its middle
const SHADE = { grille: 0.45, holes: 1 };    // S  darkness round the edge of the view that comes with it, until his eyes are used to it, 0..1
const RING_OF = 'background:radial-gradient(ellipse 62% 66% at 50% 47%,transparent 30%,rgba(5,3,2,.72) 66%,#050302 100%);opacity:0', FLAT = 'background:linear-gradient(to bottom,#050302 0%,#050302 41%,transparent 51%,#050302 61%,#050302 100%);opacity:0';

// a smooth way through the rows of a table, n: which number
function along(W, t, n) {
  let i = 0; while (i < W.length - 2 && t > W[i + 1][0]) i++; const a = W[i], b = W[i + 1], o = W[i ? i - 1 : 0], p = W[min(W.length - 1, i + 2)], h = b[0] - a[0], x = min(1, Math.max(0, (t - a[0]) / h)), m0 = i ? (b[n] - o[n]) / (b[0] - o[0]) : 0, m1 = p !== b ? (p[n] - a[n]) / (p[0] - a[0]) : 0;
  const x2 = x * x, x3 = x2 * x; return a[n] * (2 * x3 - 3 * x2 + 1) + b[n] * (3 * x2 - 2 * x3) + h * (m0 * (x3 - 2 * x2 + x) + m1 * (x3 - x2));
}
const jerk = (t, at, long = 0.28) => { const x = (t - at) / long; return x <= 0 || x >= 1 ? 0 : sin(PI * x) ** 2; }; // a short pull and back
const settle = (t) => (t <= 0 ? 0 : exp(-9 * t) * sin(26 * t)); // swings out after it has come to rest

// From inside, against the light, the metal is only a dark shape. The lamps throw no shadows here and would light it through the bronze, so close before his eyes it has a material of its own:
// a little warm light that comes in at the neck, from below. Drawn from behind (BackSide): the front of the metal, with its holes, not the lining.
let gloomy = null; const gloom = () => { if (gloomy) return gloomy; const m = (gloomy = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide })), low = smoothstep(0.12, -0.06, positionLocal.y); m.colorNode = vec3(0.026, 0.016, 0.0085).mul(low.mul(0.8).add(0.12)).mul(normalWorld.y.abs().mul(0.5).add(0.6)); m.name = 'inside of the helmet'; return m; };

// The kit closes the cheek pieces behind their grilles, so nothing shines through. For the look from inside, the same points with a shorter list of triangles: the cheek pieces lack what lies behind the pierced field.
// Parts of the helmet are told apart by what hangs together. Once for each kind, some 50 ms, while the picture is still black.
const RING = 0.008, AXIS = 0.02, cutOut = new WeakMap(); // m  width of the frame round the pierced field; the upright line about which the face of the helmet is bent, before its root
function pierced(g, M) {
  if (cutOut.has(g)) return cutOut.get(g); const P = g.attributes.position, I = g.index?.array; if (!I) return g; const n = P.count, X = new Float32Array(n * 3), v = new THREE.Vector3(), first = new Map(), up = new Int32Array(n), top = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M).toArray(X, i * 3); const k = `${P.getX(i)} ${P.getY(i)} ${P.getZ(i)}`, f = first.get(k); if (f === undefined) first.set(k, i); up[i] = f ?? i; } for (let q = 0; q < I.length; q += 3) { const a = top(I[q]); up[top(I[q + 1])] = a; up[top(I[q + 2])] = a; }
  const parts = new Map(), turn = (i) => Math.atan2(X[i * 3], X[i * 3 + 2] - AXIS); for (let i = 0; i < n; i++) { const k = top(i); let b = parts.get(k); if (!b) parts.set(k, (b = { x0: 9, x1: -9, y0: 9, y1: -9, z1: -9, a0: 9, a1: -9 })); const x = X[i * 3], y = X[i * 3 + 1], a = turn(i); b.x0 = min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = min(b.y0, y); b.y1 = Math.max(b.y1, y); b.z1 = Math.max(b.z1, X[i * 3 + 2]); b.a0 = min(b.a0, a); b.a1 = Math.max(b.a1, a); }
  const side = (b) => (b.x0 > -0.004 ? 1 : b.x1 < 0.004 ? -1 : 0), field = {}, cheek = new Set(); for (const [k, b] of parts) { const s = side(b), high = b.y1 - b.y0, wide = b.x1 - b.x0; if (!s || b.z1 < 0.11) continue; if (high > 0.15 && wide > 0.08) cheek.add(k); else if (high > 0.055 && high < 0.11 && wide > 0.06) field[s] ??= b; }
  const out = []; for (let q = 0; q < I.length; q += 3) { const [i, j, k] = [I[q], I[q + 1], I[q + 2]], t = top(i); if (cheek.has(t)) { const f = field[side(parts.get(t))]; if (f) { const y = (X[i * 3 + 1] + X[j * 3 + 1] + X[k * 3 + 1]) / 3, a = (turn(i) + turn(j) + turn(k)) / 3, m = RING / 0.11; if (y > f.y0 + RING && y < f.y1 - RING && a > f.a0 + m && a < f.a1 - m) continue; } } out.push(i, j, k); }
  let h = g; if (out.length < I.length) { h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(new THREE.BufferAttribute(new I.constructor(out), 1)); h.boundingSphere = g.boundingSphere; } cutOut.set(g, h); return h;
}

// The leather is conjectural. Keep it confined to the inside of the
// fitting copy, with no change to the fighter's kit or shadow geometry.
// One mesh for the brow and stitching, one swinging tongue on each side.
function furnishings(parent, narrow) {
  const hide = new THREE.MeshStandardNodeMaterial({
    vertexColors: true, roughness: .82, side: THREE.DoubleSide,
    emissive: 0x140905
  });
  const inverse = new THREE.Quaternion(), point = new THREE.Vector3(), colour = new THREE.Color();
  let pos=[], tint=[], indices=[];
  function surface(rows, sides, at) {
    const start = pos.length/3;
    for (let i=0;i<=rows;i++) for (let j=0;j<=sides;j++) {
      const [x,y,z,c] = at(i/rows,j/sides);
      pos.push(x,y,z);
      colour.setHex(c).toArray(tint,tint.length);
      if (i && j) {
        const d=start+i*(sides+1)+j, b=d-sides-1;
        indices.push(b-1,b,d, b-1,d,d-1);
      }
    }
  }
  function finish(name) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
    g.setIndex(indices); g.computeVertexNormals();
    const m=new THREE.Mesh(g,hide);
    m.name=name; m.layers.set(MOVING); m.layers.enable(CLOSE);
    m.frustumCulled=false; parent.add(m);
    pos=[]; tint=[]; indices=[];
    return m;
  }
  const width=narrow ? .089 : .094;
  // The rolled lower seam of the brow pad sits just above the holes.
  function brow(a,r,y,c) {
    return [(width+r)*sin(a), .137+y-.019*(1-cos(a)), AXIS+(.096+r)*cos(a), c];
  }
  surface(84,12,(u,v)=>{
    const a=3.36*(u-.5), b=2*PI*v;
    return brow(a,.009*cos(b)+.00065*sin(a*28),.012*sin(b),
      v<.4 ? 0x492416 : v<.65 ? 0x69331b : 0x814026);
  });
  for (let i=-18;i<=18;i++) {
    surface(1,4,(u,v)=>brow(i*.086+(u-.5)*.045,-.0088+.00075*cos(v*2*PI),
      -.003+.00075*sin(v*2*PI)+.0008*u,0xd1a677));
  }
  for (const sign of [-1,1]) for (const angle of [.82,1.43]) {
    surface(5,10,(u,v)=>{
      const r=.004*sin(u*PI);
      return brow(sign*angle+10*r*cos(v*2*PI),-.009+.0022*cos(u*PI),
        .003+r*sin(v*2*PI),u>.6 ? 0xdda75b : 0x825127);
    });
  }
  const pad=finish('stitched brow pad');
  const ties=[-1,1].map(sign=>{
    // A flat strip with a rolled edge, a darker back and two bronze studs.
    const length=sign<0 ? .179 : .155;
    surface(16,8,(u,v)=>{
      const t=2*PI*v, edge=.008*(1-.4*soft(.9,1,u));
      return [sign*(.01*sin(u*PI)-.021*u*u+.0017*cos(t)),
        -length*u, .019*sin(PI*u)+edge*sin(t), cos(t)<-.4 ? 0x492418 : cos(t)>.4 ? 0x834326 : 0xc07d48];
    });
    for (const y of [.006,.018]) surface(6,8,(u,v)=>{
      const r=.0038*sin(PI*u);
      return [sign*(.01*sin(PI*y/length)+.0027*cos(u*PI)), -y+r*cos(2*PI*v),
        .019*sin(PI*y/length)+r*sin(2*PI*v),0xd19a50];
    });
    const m=finish('cheek strap');
    m.position.set(sign*(width+.004),.044,.023);
    return m;
  });
  return {
    move(t,rotation) {
      // The free ends hang down as the bowl tips over the forehead.
      point.set(0,-1,0).applyQuaternion(inverse.copy(rotation).invert());
      const catchUp=soft(3.64,4.27,t);
      for (let i=0;i<2;i++) {
        const m=ties[i], sign=i ? 1 : -1;
        const tug=jerk(t,TUGS[i]), tight=soft(TUGS[i],TUGS[i]+.16,t);
        const swing=.32*jerk(t,1.56,.74)-.19*jerk(t,2.25,.78)+.17*jerk(t,3.04,.63);
        m.rotation.set((-Math.atan2(point.z,-point.y)+swing)*(1-catchUp)-.58*catchUp-.31*tight,
          sign*(.17+.29*catchUp),sign*(.1+.08*sin(t*7+i)-.29*catchUp-.22*tight-.09*tug),'ZXY');
        m.scale.y=1-.19*catchUp-.16*tight+.035*tug;
      }
    },
    dispose() { for (const m of [pad,...ties]) m.geometry.dispose(); hide.dispose(); }
  };
}

export function makeHelm(ctx) {
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Vector3(), v = new THREE.Vector3(), eye = new THREE.Vector3(), U = new THREE.Quaternion(), R = new THREE.Quaternion(), q = new THREE.Quaternion(), at = new THREE.Vector3(), grips = [[0, 0, 0], [0, 0, 0]];
  // off: not begun or ended. bare: he has none on. brought: the attendant has it in his hands and waits. held: it comes to him. on: he wears it
  let fitting = null, roll = 0;
  let state = 'off', t = 0, now = null, hero = null, own = [], copy = null, parts = [], warm = 0, dark = null, lids = 0, since = 0, net = null, guard = null, guardAt = null, guardTurn = null;
  const helm = { at, gaze: 0, grips, begin, beat, update, end };
  const men = () => ctx.intro?.parts?.men, view = () => ctx.fight?.view, rim = () => ctx.fight?.hud?.rim?.firstElementChild, hands = () => { const h = now?.hands ?? men()?.hands; if (!(h?.length === 2)) return null; const p = ctx.camera.position, d = Math.hypot((h[0][0] + h[1][0]) / 2 - p.x, (h[0][1] + h[1][1]) / 2 - p.y, (h[0][2] + h[1][2]) / 2 - p.z); return d < 3 ? h : null; /* not a number: null too */ };

  // ---- the copy. Placed when the scene is about to be drawn, after the camera: a picture late it would tremble before his eyes
  class Copy extends THREE.Group { updateMatrixWorld(force) { if (state === 'held' || state === 'brought') place(); super.updateMatrixWorld(force); } }
  function make() {
    if (!hero?.nodes?.helmet) return; copy = new Copy(); copy.name = 'helmet before his eyes'; copy.visible = false;
    hero.nodes.helmet.updateWorldMatrix(true, true); for (const from of [hero.nodes.helmet, hero.nodes.crest]) from?.traverse((m) => { if (!m.isMesh || parts.some((p) => p.from === m)) return; const hold = new THREE.Group(), o = new THREE.Mesh(m.geometry, m.material); o.userData = m.userData; /* the sway of the crest reads it */ o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.layers.set(MOVING); o.layers.enable(CLOSE); hold.matrixAutoUpdate = false; hold.add(o); copy.add(hold); parts.push({ from: m, o, hold }); });
    fitting = furnishings(copy, hero.kind==='secutor' || hero.kind==='provocator');
    same(); for (const p of parts) p.open = pierced(p.o.geometry, p.hold.matrix); ctx.scene.add(copy);
  }
  const I = new THREE.Matrix4(); function same() { for (const p of parts) { p.o.geometry = p.from.geometry; p.hold.matrix.identity(); for (let a = p.from; a && a !== hero.nodes.helmet && a !== hero.root; a = a.parent) { a.updateMatrix(); p.hold.matrix.premultiply(I.copy(a.matrix)); } } } // far off the helmet has other points: always those of his own
  function dress(within) { for (const p of parts) { if (within) p.o.geometry = p.open; const m = !within ? p.from.material : p.from.material.transparent || p.from.material.alphaTest ? null : gloom(); p.o.visible = !!m; if (m) p.o.material = m; } } // within: he looks at it from inside
  function frame(w) { // U: from his body's frame to the world, w: 0 his body, 1 his head
    const cam = ctx.camera; eye.copy(cam.position); U.setFromAxisAngle(Y, (now?.me?.man?.yaw ?? view()?.yaw + PI) + PI); if (w > 0) U.slerp(cam.quaternion, w);
  }
  const palms = new THREE.Vector3(), held = new THREE.Vector3(), speed = new THREE.Vector3(); let follows = false; function follow(dt) { // between his hands, but with weight: a hand that jerks does not jerk the bronze
    const h = hands(); if (!h) { follows = false; roll *= exp(-9*dt); return; }
    const slope = Math.atan2(h[0][1]-h[1][1], Math.max(.18,Math.hypot(h[0][0]-h[1][0],h[0][2]-h[1][2])));
    roll += (Math.max(-.17,min(.17,slope))-roll)*(1-exp(-11*dt));
    X_.set((h[0][0] + h[1][0]) / 2, (h[0][1] + h[1][1]) / 2, (h[0][2] + h[1][2]) / 2); palms.copy(X_); if (!follows) { follows = true; held.copy(X_); speed.set(0, 0, 0); return; }
    for (let n = Math.max(1, Math.ceil(dt / 0.01)), s = dt / n; n > 0; n--) { speed.addScaledVector(v.copy(X_).sub(held).multiplyScalar(HEAVY * HEAVY).addScaledVector(speed, -2 * HEAVY), s); held.addScaledVector(speed, s); }
  }
  let aside = 0; // how far the man who holds it stands turned out of the line, radians
  function middle(W, hold) { // where the way leads now, or where the attendant has his hands
    c.set(along(W, t, 1), along(W, t, 2), along(W, t, 3)); const k = follows ? 1 - soft(hold[0], hold[1], t) : 0; if (k > 0) { v.copy(held).sub(eye).applyQuaternion(q.copy(U).invert()); v.y += W === WAY ? PALM : 0; // Keep the bronze within a finger width of the support while the
      // acceleration of the lift still gives it a little lag.
      X_.copy(palms).sub(held);
      if (X_.length() > .018) X_.setLength(X_.length()-.018); else X_.setScalar(0);
      X_.applyQuaternion(q);
      v.add(X_);
      c.lerp(v, k); const h = hands(); if (!h) { aside = 0; return; } X_.set(h[0][0] - h[1][0], 0, h[0][2] - h[1][2]).applyQuaternion(q); aside = X_.lengthSq() > 1e-4 ? Math.atan2(-X_.z, X_.x) * k : 0; } else aside = 0;
  }
  function place() {
    if (warm > 0 && state !== 'held') { copy.position.set(0, 0, 1.2).applyQuaternion(ctx.camera.quaternion).add(ctx.camera.position); copy.scale.setScalar(0.5); return; } // behind him, so that the machine has it ready
    frame(soft(2.9, 3.9, t)); middle(WAY, HELD); const turned = along(WAY, t, 4), down = soft(3.2, SEAT, t), tug = jerk(t, TUGS[0]) - jerk(t, TUGS[1]), jar = settle(t - SEAT);
    R.setFromAxisAngle(X, along(WAY, t, 5) - 0.9 * turned * Math.atan2(-c.y, -c.z) + 0.02 * jar + 0.035 * (jerk(t, TUGS[0]) + jerk(t, TUGS[1]))); R.multiply(q.setFromAxisAngle(Y, PI * (1 + turned) + 0.05 * tug + aside * turned)); // turned about its own height, then tipped
    const lean = roll*(1-soft(2.95,3.8,t)) + .019*jar - .024*tug;
    R.premultiply(q.setFromAxisAngle(Z,lean));
    v.copy(MIDDLE).sub(EYE).applyQuaternion(R); c.lerp(v, down); c.y += 0.009 * jar - 0.004 * jerk(t, TUGS[1]);
    const s = 1 + (LARGE - 1) * soft(0.5, 0.28, c.length()); copy.quaternion.copy(U).multiply(R); copy.scale.setScalar(s);
    fitting?.move(t,copy.quaternion);
    v.copy(c).applyQuaternion(U).add(eye); for (let i = 0; i < 2; i++) { const g = grips[i], x = i ? HALF : -HALF; q.copy(U); X_.set(x, x*sin(lean), 0).applyQuaternion(q).add(v); g[0] = X_.x; g[1] = X_.y; g[2] = X_.z; } at.copy(v);
    X_.copy(MIDDLE).applyQuaternion(copy.quaternion); copy.position.copy(v).sub(X_).sub(eye).multiplyScalar(s).add(eye);
  }
  const X_ = new THREE.Vector3();

  // ---- his own helmet: drawn only into his shadow while the picture is taken from inside his head (view.js)
  // hero.level() lays skin and hair on him anew when he goes over from his far to his near form, as after the jump to the gate: his own lips and locks hung before his eyes
  function mask() { const b = hero.b; if (!b || !view()?.on) return; if (b.hair) b.hair.visible = false; if (b.apart && b.body.geometry !== b.apart.trunk) b.body.geometry = b.apart.trunk; }
  function wears(on) { for (const m of own) m.visible = on; const hair = hero?.b?.hair; if (!hair) return; if (view()?.on) hair.visible = false; else if (own.length) hair.visible = !on; }
  // ---- the picture of the rim, and the dark
  let shown = -1; function picture(k) { // k: 0 not there, 1 as the fight has it; between: it comes to rest
    const e = rim(); if (!e) return; if (k >= 1) { if (shown !== 1) { e.style.opacity = e.style.scale = e.style.translate = ''; shown = 1; } return; } if (k <= 0) { if (shown !== 0 || e.style.opacity !== '0') e.style.opacity = '0'; shown = 0; return; }
    const x = since; shown = k;
    const breath = .48*sin(x*3.35)*soft(.05,.4,x)*(1-soft(1.38,USED-WINK[1],x)); e.style.opacity = '1'; e.style.scale = String(1 + 0.05 * exp(-4 * x)); e.style.translate = `0 ${(breath - 2.2 * exp(-7 * x) * cos(17 * x)).toFixed(2)}%`;
  }
  // k: the lids, 0 open to 1 shut. e: the dark round the edge, 0..1
  let wasK = 0, wasE = 0; function shade(k, e) {
    if (!dark) { const rims = ctx.fight?.hud?.rim; if (!rims?.parentNode || (k <= 0 && e <= 0)) return; dark = [RING_OF, FLAT].map((css) => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;inset:0;pointer-events:none;'+css; return d; }); rims.after(...dark); wasK = wasE = 0; }
    k = Math.round(k * 200) / 200; e = Math.round(e * 200) / 200; if (k !== wasK) {
      // The upper lid sweeps farther. Fully opaque during the mesh swap.
      const lid = dark[1].style;
      lid.background = k>=.985 ? '#050302' :
        `linear-gradient(to bottom,#050302 ${63*k-6}%,transparent ${63*k+3}%,transparent ${100-37*k+3}%,#050302 ${100-37*k+10}%)`;
      lid.opacity = min(1,k*2.7);
      wasK=k;
    } if (e !== wasE) dark[0].style.opacity = wasE = e;
  }

  // ---- the net and the shoulder guard of the man without a helmet
  // The net hangs from a place beside his fist until he has it: so it sways by its own weight, and its cord runs to his wrist as always.
  const beside = new THREE.Vector3(); function hangs(off) { const n = hero.man.thrown; if (!n) return; if (!off) { delete n.fist; return; } const own = Object.getPrototypeOf(n).fist; n.fist = function (s, out) { const o = own.call(this, s, out) ?? out; if (s === 0) { o[0] += beside.x; o[1] += beside.y; o[2] += beside.z; } return o; }; }
  function offer(k) { // k: how far it is in his hand
    if (!net) return; for (const m of net) m.visible = state !== 'bare'; const n = hero.man.thrown; if (!n || k >= 1 || state === 'on' || state === 'off') { beside.set(0, 0, 0); if (n && Object.hasOwn(n, 'fist')) hangs(false); return; }
    const f = Object.getPrototypeOf(n).fist.call(n, 0, F) ?? F; frame(0); middle(NET_WAY, TAKEN); c.applyQuaternion(U).add(eye); v.set(f[0], f[1], f[2]); at.copy(c).lerp(v, 0.4 * k); for (let i = 0; i < 2; i++) { grips[i][0] = c.x + (v.x - c.x) * k; grips[i][1] = c.y + (v.y - c.y) * k - i * 0.12; grips[i][2] = c.z + (v.z - c.z) * k; }
    beside.copy(c).sub(v).multiplyScalar(1 - k);
    // The lead weights drop as the second hand releases the folded net.
    const drop = sin(PI*k);
    beside.y -= drop*(.043+.014*sin(PI*k*3));
    beside.addScaledVector(X_.set(1,0,0).applyQuaternion(U),.031*drop*sin(PI*k*2));
  }
  const F = new Float64Array(3);
  function tie() { // it hangs loose on his arm and is drawn up against the shoulder in three pulls
    if (!guard) return; if (state === 'on') { guard.position.copy(guardAt); guard.quaternion.copy(guardTurn); return; } let up = 0; if (state === 'held') for (const a of PULLS) up += soft(a, a + 0.16, t) / PULLS.length; const loose = 1 - up, over = state === 'held' ? jerk(t, PULLS[0]) + jerk(t, PULLS[1]) + jerk(t, PULLS[2]) : 0;
    let recoil = 0;
    for (const a of PULLS) recoil += settle(t-a-.14);
    guard.position.copy(guardAt);
    guard.position.y += -.05*loose + .011*over - .005*recoil;
    guard.position.x += .012*loose - .006*over;
    guard.quaternion.setFromAxisAngle(Z,-.16*loose+.044*over-.028*recoil).multiply(guardTurn);
  }
  const Z = new THREE.Vector3(0, 0, 1);

  function put() { state = 'on'; if (now) now.helmet = 1; helm.gaze = 0; if (copy) copy.visible = false; wears(true); offer(1); tie(); }
  function clean() { const edge = rim(); if (edge) edge.style.filter = ''; put(); picture(1); if (dark) for (const d of dark) d.remove(); dark = null; lids = 0; copy?.removeFromParent(); fitting?.dispose(); fitting = null; follows = false; roll = 0; copy = null; parts = []; own = []; net = guard = null; state = 'off'; now = hero = null; }

  function begin(S = {}) {
    if (state !== 'off') clean(); now = S; hero = S.hero ?? ctx.arena?.actors?.find((a) => a.man === (S.me ?? ctx.fight?.me)?.man) ?? null; t = 0; since = 9; shown = -1; if (!hero?.nodes) { now.helmet = 1; hero = null; return; }
    own = [hero.nodes.helmet, hero.nodes.crest].filter(Boolean); net = !own.length && hero.apart ? [...hero.apart.children] : null; if (net && !S.short) hangs(true); const g = !own.length && hero.nodes.galerus?.children[0]; if (g) { guard = g; guardAt = g.position.clone(); guardTurn = g.quaternion.clone(); }
    EYE.y = hero.kind === 'secutor' ? HOLES : 0.082; if (S.short) return put(); state = 'bare'; now.helmet = 0; if (own.length) { make(); warm = 6; } wears(false); picture(0); offer(0); tie();
  }
  function beat(name, S = now) {
    if (state === 'off') return; if (S && now) now = S; if (name === 'helmet') { if (state === 'bare' || state === 'brought') { state = 'held'; t = 0; warm = 0; } return; }
    if (name === 'dark' || name === 'wait' || state === 'on') return; const late = t; put(); if (late < WINK[0]) { lids = 1; since = 0; } // he was not ready yet: his eyes close for a moment and it is on
  }
  const edge = (x) => (hero.kind === 'secutor' ? SHADE.holes : SHADE.grille) * (1 - soft(WINK[2], USED, x));
  function update(dt, S = now) {
    if (state === 'off' || !hero) return; now = S ?? now; mask(); if (state !== 'on') follow(dt); if (state === 'bare' || state === 'brought') { const ready = !!(now.holding ?? men()?.holding) && !!hands(); state = ready ? 'brought' : 'bare'; t = 0; if (warm > 0 && copy) { same(); dress(warm <= 3); copy.visible = true; warm--; if (state === 'bare') place(); } else if (copy) { copy.visible = ready; if (ready) { same(); dress(false); } } wears(false); picture(0); offer(0); tie(); now.helmet = 0; helm.gaze = 0; return; }
    if (state === 'held') {
      t = now.beat === 'helmet' && Number.isFinite(now.t) ? Math.max(t, now.t) : t + dt; const bare = !own.length; now.helmet = bare ? soft(1.7, 4.8, t) : soft(3.45, SEAT, t);
      if (bare) { offer(soft(TAKEN[0], TAKEN[1], t)); wears(true); tie(); const g = soft(3.1, 3.5, t); if (g > 0) { frame(0); v.copy(SHOULDER).applyQuaternion(U).add(eye); at.lerp(v, g); } helm.gaze = soft(0.2, 0.7, t) * (1 - soft(4.9, 5.3, t)); if (t > 5.3) put(); return; }
      if (copy) { same(); const near = t > 3.6; dress(t > 3.2); for (const p of parts) p.o.castShadow = !near; copy.visible = t < WINK[1] && view()?.on !== false; wears(near); } helm.gaze = soft(0.2, 0.7, t) * (1 - soft(2.7, 3.3, t));
      const wink = soft(WINK[0], WINK[1], t) * (1 - soft(WINK[2], WINK[3], t));
      const brace = .16*jerk(t,SEAT-.065,.21) + .075*jerk(t,TUGS[1],.2);
      shade(Math.max(wink,brace), edge(t) * soft(3.3, SEAT, t)); if (t >= WINK[1]) { since = t - WINK[1]; picture(0.5); } else picture(0);
      if (t >= 5.9) { put(); lids = -t; } return;
    }
    if (own.length && lids <= 0) {
      const metal = rim();
      if (metal) {
        const sun = soft(.1,.94,now.at ?? 0);
        const light = .51+.23*(now.gate ?? 0)+.26*sun;
        metal.style.filter = light > .995 ? '' : 'brightness('+light.toFixed(2)+')';
      }
    }
    // it sits: what is left of the dark goes, the rim comes to rest
    if (lids > 0) { since += dt; lids = Math.max(0, 1 - since / 0.5); shade(lids * lids * (3 - 2 * lids), 0); picture(lids > 0 ? 0.5 : 1); if (lids <= 0 && since < 1.6) lids = 1e-6; if (since >= 1.6) { lids = 0; picture(1); shade(0, 0); } }
    else if (lids < 0) { lids -= dt; const e = -lids; since = e - WINK[1]; picture(e > USED ? 1 : 0.5); shade(0, edge(e)); if (e > USED) lids = 0; }
  }
  function end() { if (state === 'off') { if (now) { now.helmet = 1; now = null; } return; } const S = now; clean(); if (S) S.helmet = 1; }
  return helm;
}
