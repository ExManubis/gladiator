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
