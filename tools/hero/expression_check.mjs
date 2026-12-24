// Drive the live rig at a fixed camera distance without a graphics context.
// node tools/hero/expression_check.mjs [all]
import assert from 'node:assert/strict';
import { makeHero, pose } from './node_hero.mjs';
const { OpponentPose } = await import('../../src/fight/display.js');

const kinds = ['retiarius', 'referee', 'attendant', 'provocator'];
if (process.argv.includes('all')) kinds.push('murmillo', 'secutor', 'hoplomachus', 'thraex');
for (const kind of kinds) {
  const h = await makeHero(kind), { b, man } = h;
  const clip = man.fighter ? kind+'/guard' : kind==='referee' ? 'referee/watch' : 'people/stand';
  pose(h,clip,.3);
  const w = b.body.morphTargetInfluences, mouth = b.mouth.morphTargetInfluences;
  const face = name => w[b.H.morphs.indexOf(name)];
  const g = b.body.geometry, rib = mouth.length;
  assert.equal(w.length, rib + Number(man.fighter));
  assert.equal(g.attributes.complexion.count, g.attributes.position.count);
  // Check that opening the lips cannot expose the background through a gap.
  const lining = b.mouth.geometry, like = b.H.get('mouth_like'), half = (like.length-1)/2;
  const bag = lining.attributes.position, lip = g.attributes.position;
  const edges = new Set();
  for (let j=0;j<g.index.count;j+=3) for (let k=0;k<3;k++) {
    const a=g.index.array[j+k], c=g.index.array[j+(k+1)%3];
    if (lip.getY(a)>1.3) edges.add(a*lip.count+c);
  }
  for (let j=0;j<half;j++) {
    for (let k=0;k<3;k++) assert.equal(bag.getComponent(j,k),lip.getComponent(like[j],k));
    const a=lining.index.array[j*9], c=lining.index.array[j*9+1];
    assert.ok(edges.has(like[c]*lip.count+like[a]),kind+' lip edge');
  }
  let frame=0;
  function run(frames) {
    // Capture the solver's joint positions before each display pass.
    const expected = man.body.X.slice();
    for (let i=0; i<frames; ++i) {
      h.draw(++frame/60);
      assert.ok(w.every(v => Number.isFinite(v) && v>=0 && v<=1), kind);
      assert.deepEqual(w.slice(0,rib),mouth);
      assert.equal(face('blink'),b.lash.morphTargetInfluences[0]);
    }
    assert.deepEqual(man.body.X,expected);
  }
  run(4);
  if (man.fighter) {
    const d = g.morphAttributes.position[rib].array;
    let travel=0;
    for (let i=0;i<d.length;i+=3) travel=Math.max(travel, Math.hypot(d[i],d[i+1],d[i+2]));
    assert.ok(travel>.0035 && travel<.008, kind+' rib travel '+travel);
    man.breath = Math.PI/2;
    run(1);
    const rest = w[rib];
    man.fatigue = 1;
    run(1);
    if (kind==='provocator') assert.equal(w[rib],0,'under rigid breastplate');
    else assert.ok(w[rib] > rest && w[rib] > .95);
    man.breath = -Math.PI/2;
    man.fatigue = 0;
    run(1);
    assert.equal(w[rib],0);
    const f = {man,foe:{state:'free'},wounds:{},order:{},state:'free',cover:0,breath:85,reel:0,far:()=>1.9};
    h.boutPose = new OpponentPose(f,{state:'fight'});
    h.boutPose.hear('wound',f,{what:'armL',dir:[.7,0,-.8]});
    run(4);
    assert.ok(face('blink')>.9,kind+' flinch');
    run(7);
    assert.ok(face('snarl')>.26 && face('shout')>.23,kind+' recoil');
    h.boutPose.dead = true;
    run(1);
    assert.equal(face('blink'),1);
    assert.equal(w[rib],0);
    console.log(kind,'recoil and eyelids OK, rib travel limit',(travel*1000).toFixed(2),'mm');
  } else {
    const cloth = h.meshes.find(o => o.userData.skirtTop)?.userData;
    assert.ok(cloth,kind+' tunic');
    man.breath = Math.PI/2;
    run(1);
    assert.ok(cloth.inhale>.45);
    man.breath = -Math.PI/2;
    man.yaw += .32;
    run(2);
    assert.equal(cloth.inhale,0);
    assert.ok(cloth.swayTurn<-.03 && cloth.swayTurn>=-.12,kind+' turn lag');
    run(40);
    assert.ok(Math.abs(cloth.swayTurn)<.01,kind+' settled skirt');
    if (kind==='referee') {
      const watch = face('brow');
      pose(h,'referee/point',.35);
      run(12);
      assert.ok(face('brow') > watch+.25 && face('shout')>.14,'directing fighters');
      console.log(kind,'signal and tunic OK');
    } else {
      man.eyes[1]=-.35;
      run(1);
      assert.ok(face('blink')>.18,'follow downward gaze');
      console.log(kind,'gaze and tunic OK');
    }
  }
}
