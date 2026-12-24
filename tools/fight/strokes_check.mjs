// Exercise pose transitions without a renderer. Run the separate arc check
// for the in-game inputs, full skeleton, held weapon and camera projection.
import assert from 'node:assert/strict';
import { Stroke } from '../../src/own/strokes.js';

const lines = ['cutR','cutL','cutD','cutU','cutR2','low','low2','over','thrust','thrust2','hook','hook2','bash'];
let total = 0;
for (const hz of [30,60,144]) {
  const dt = 1/hz;
  for (const name of lines) {
    const s = new Stroke();
    s.reset();
    const rest = s.pose.slice();
    const act = { name, ready:.25, hit:.45 }, m = { act, speed:1 };
    const f = { move:act, top:.25, charge:0 };
    const step = t => {
      m.t = t;
      const p = s.update(m,f,dt);
      assert.ok(p.every(Number.isFinite), name+' at '+t);
      assert.ok(p[2]>10, name+' grip clear of camera');
      return p.slice();
    };
    const wait = (time, t) => {
      for (let i=0; i<Math.ceil(time*hz); i++) step(t);
    };
    for (let i=0; i<hz*.19; i++) step(.25*i/(hz*.19));
    wait(.2,.25);
    const drawn = step(.25);
    assert.deepEqual(step(.25),drawn, name+' steady while held');
    assert.notDeepEqual(drawn,rest);
    f.charge = 1;
    assert.ok(step(.25)[2]<drawn[2],name+' gathers under load');
    for (let i=0; i<hz*.18; i++) step(.25+.2*i/(hz*.18));
    const at = step(.45);
    if (name!=='bash') assert.equal(s.contact,1);
    f.halt = {what:'board',hold:.055};
    m.speed = 0;
    assert.deepEqual(step(.45),at, name+' checked at the current pose');
    m.speed = -1;
    wait(.105,.4);
    assert.equal(s.contact,0);
    wait(.4,.25);
    assert.deepEqual(s.pose,rest, name+' returns without reloading');
    f.halt = null;
    m.act = f.move = null;
    f.reel = .15;
    wait(.15,0);
    assert.ok(s.pose[1]<rest[1],name+' guard gives on impact');
    f.reel = 0;
    f.cover = 1;
    wait(1,0);
    assert.ok(s.pose[1]>rest[1],name+' hand rises behind cover');
    s.reset();
    assert.deepEqual(s.pose,rest);
    total++;
  }
}
console.log(total+' stroke, hold, check and recovery sequences passed');

// Compare outcomes from identical contact poses. Distances are centimetres.
for (const hz of [30,60,144]) for (const name of ['cutR','cutL','cutD','cutU','thrust']) {
  function outcome(material) {
    const s = new Stroke(), act = {name, ready:.25, hit:.45};
    const m = {act,speed:1}, f = {move:act,top:.25,charge:.7};
    const tick = t => { m.t=t; return s.update(m,f,1/hz).slice(); };
    for(let i=0;i<Math.ceil(.45*hz);i++) tick(i/hz);
    const at = tick(.45);
    f.impact = {material,force:1};
    f.landed = material!=='air';
    if (material==='board' || material==='metal') {
      f.halt = {what:material,hold:material==='board'?.06:.03};
      m.speed = -1;
    }
    let p;
    for(let i=1;i<=Math.round(.117*hz);i++) p=tick(.45+m.speed*i/hz);
    return p.map((v,i)=>v-at[i]);
  }
  const board=outcome('board'), metal=outcome('metal'), flesh=outcome('flesh'), air=outcome('air');
  const label = name+' '+hz+'Hz';
  assert.ok(board[2]<metal[2]-4,label+' shield folds the arm');
  assert.ok(Math.abs(metal[0])>8,label+' armour diverts the blade');
  assert.ok(board[8]<metal[8]-2,label+' shield compresses elbow');
  assert.ok(flesh[2]>air[2]+2,label+' flesh holds extension');
  if(name!=='thrust') {
    const axis = /[RL]$/.test(name)?0:1;
    assert.ok(Math.abs(air[axis])>Math.abs(flesh[axis]),label+' miss carries farther');
  }
}
console.log('Material responses passed at 30, 60 and 144 Hz');

// A rim intercepting the blade early must not freeze it above the target.
for (const hz of [30,60,144]) {
  const s = new Stroke(), act = {name:'cutR', ready:.25, hit:.47};
  const m = {act,speed:1}, f = {move:act,top:.25,charge:.5};
  for(let i=0;i<.4*hz;i++) { m.t=i/hz; s.update(m,f,1/hz); }
  const before = s.pose.slice();
  m.speed = 0;
  m.t = .414;
  f.halt = {what:'board',hold:.06};
  f.impact = {material:'board',force:.9,at:[0,1.3,1]};
  for (let i=0;i<Math.ceil(.05*hz);i++) s.update(m,f,1/hz);
  assert.ok(s.pose[2]>before[2]+4 && s.pose[1]<before[1]-5,'reach rim before rebound');
  assert.ok(s.contact>.9,'align to the collision during the hold');
}
