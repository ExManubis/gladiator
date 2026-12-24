import assert from 'node:assert/strict';
import { arena, man } from './setup.mjs';
import { Fighter } from '../../src/fight/fighter.js';
import { Mind } from '../../src/fight/mind.js';
import { Stroke } from '../../src/own/strokes.js';
import { Blade } from '../../src/fight/contact.js';

arena.setSeed(21);
function pair() {
  const a=new Fighter(man('murmillo')), b=new Fighter(man('thraex'));
  for (const f of [a,b]) {
    const m=f.man;
    m.modeL=m.modeR=1;
    m.shown=true;
    m.base=m.kit.guard;
    m.place(0,f===a ? 0 : 1.6,f===a ? 0 : Math.PI);
    f.foe=f===a ? b : a;
    f.order.yaw=m.yaw;
  }
  return [a,b];
}

// Simulate a blade sweeping across an exposed sword, clear of the board.
const attacker = {modeR:1,gear:{weapon:{length:1}},mid:[0,1,0],
  axisNow:()=>[0,0,1],toDir:(a,b)=>b.set(a)};
const blade=new Blade(attacker);
blade.follow(.02);
attacker.mid[0]=.1;
blade.follow(.02);
const target={...attacker,mid:[.05,.8,.82],axisNow:()=>[0,1,0],modeL:1,
  body:{},vx:0,vz:0,world:(_,p,out)=>out.fill(5)};
assert.equal(blade.sweeps(target,{done:[]}).length,0);
target.bladeWard=true;
const [cross]=blade.sweeps(target,{done:[]});
assert.ok(cross.blade && Math.abs(cross.s-.82)<.01);
target.mid[2]=1.1;
assert.equal(blade.sweeps(target,{done:[]}).length,0);

for (const hz of [30,60,144]) {
  const dt=1/hz;
  for (const early of [false,true]) {
    const [a,b]=pair();
    a.draw({line:'cutR'}); a.drive();
    b.order.cover=true;
    for (let n=0;n<Math.ceil((early?.5:.08)*hz);n++) b.before(dt);
    assert.equal(b.man.bladeWard,!early);
    b.struck(a,{what:'shield',at:[0,1,.8],u:.2,v:.4});
    assert.equal(b.guardHit.turned,!early);
    assert.equal(b.riposte>0,!early);
    if (!early) {
      assert.ok(a.deflected && a.reel>0);
      b.draw({line:'thrust'});
      assert.ok(b.paid && b.pullD<.07);
    }
  }
  const [a,b]=pair();
  const mind=new Mind(b,{skill:.9});
  for (const line of ['cutR','cutD','cutR','cutD','cutR']) {
    mind.now+=.45;
    mind.s={t:mind.now};
    mind.note(line);
  }
  assert.equal(mind.followUp(),'cutD');
  mind.now+=2;
  assert.equal(mind.followUp(),null);
  mind.s.state='free';
  mind.up=true;
  mind.calm=1;
  b.wounds.thighL=.8;
  mind.shield(b.order,1);
  assert.ok(b.order.cover && mind.pitch<0 && b.order.side<0,'protect the injured leg');
  b.wounds.head=.95;
  mind.shield(b.order,1);
  assert.ok(b.order.cover && mind.pitch>0,'raise guard after a worse head injury');
  const stroke=new Stroke();
  const act={name:'thrust',ready:.2,hit:.4};
  const m={act,t:.2,speed:1};
  const f={move:act,top:.2,extension:0,breath:100,wounds:{}};
  for(let n=0;n<hz*.3;n++) stroke.update(m,f,dt);
  const high=stroke.pose[1];
  f.wounds.armR=1; f.breath=8;
  assert.ok(stroke.update(m,f,dt)[1]<high-5);
  m.t=.3;
  const close=stroke.update(m,f,dt)[2];
  f.extension=1;
  assert.ok(stroke.update(m,f,dt)[2]>close+10);
  a.draw({line:'thrust'}); a.drive();
  b.man.place(0,3,Math.PI);
  a.walk(a.order,dt);
  const fresh=a.man.wantZ;
  a.wounds.thighL=1; a.walk(a.order,dt);
  assert.ok(a.man.wantZ<fresh);
}
console.log('Blade crossings, guard timing, counters, prediction, reach and fatigue passed');
