// The visual response reads a committed action or a confirmed result.
// Vary render rate while keeping the input and the simulated body fixed.
import assert from 'node:assert/strict';
import { Presence } from '../../src/fight/presence.js';

function setup(hz) {
  const dt = 1/hz;
  const foe = {state:'free', attacking:false, line:'cutD',
    blade:{speed:6, was:[[.21,1.63,.37]], now:[[.21,1.63,-.31]]}};
  const f = {man:{head:[0,1.6,0],yaw:0,vx:0,vz:0}, foe, wounds:{}, order:{},
    state:'free',cover:0,breath:100,reel:0,far:()=>1.9};
  const motion = new Presence(f);
  function run(seconds) {
    for(let i=0;i<Math.round(seconds*hz);i++) motion.update(dt,true);
    return structuredClone(motion.p);
  }
  run(1);
  return {f,foe,motion,run};
}

for (const hz of [30,60,144]) {
  const a=setup(hz), b=setup(hz);
  const model=structuredClone(a.f.man);
  const swing = ({foe,motion,run}, distance) => {
    foe.blade.was[0][0]=foe.blade.now[0][0]=distance;
    foe.attacking=true;
    foe.state='drive';
    motion.hear('drive',foe,{});
    run(.08);
    assert.equal(motion.startle,null);
    motion.hear('miss',foe,{});
    foe.attacking=false;
    foe.state='back';
    return run(.07);
  };
  const close=swing(a,.21), far=swing(b,.75);
  assert.ok(close.blink>.75 && far.blink===0, 'only a close pass makes him blink');
  assert.ok(close.head[1]<far.head[1]-11, 'turns away from the passing edge');
  assert.deepEqual(a.run(.5),b.run(.5),'flinch clears');
  assert.deepEqual(a.f.man,model,'no change to simulated body');

  const c=setup(hz), d=setup(hz);
  c.foe.attacking=d.foe.attacking=true;
  c.f.order.cover=true;
  c.f.cover=1;
  assert.ok(c.run(.22).board[0]<d.run(.22).board[0]-7,'only an active defence braces');
  c.f.cover=0;
  c.f.order.cover=false;
  c.f.wounds.belly=.7;
  assert.ok(c.run(.8).chest[0]>d.run(.8).chest[0]+2,'protect the belly');
  c.f.wounds.armR=1;
  assert.ok(c.run(.3).sword[0]>d.run(.3).sword[0]+8,'tuck an injured weapon arm');

  const left=setup(hz), right=setup(hz);
  const strike=({motion,f},side)=>motion.hear('armour',f,{what:'head',k:1,dir:[side,0,0]});
  strike(left,1);
  strike(right,-1);
  const l=left.run(.065), r=right.run(.065);
  assert.ok(l.head[1]-r.head[1]>29,'head snaps with direction');
  assert.ok(left.run(.13).chest[1]-right.run(.13).chest[1]>19,'chest follows');
  assert.ok(left.run(.28).chest[1]<right.run(.28).chest[1],'catch balance');
  assert.deepEqual(left.run(.5),right.run(.5),'back on guard');
  strike(right,1);
  const turned=right.run(.13);
  strike(right,-1);
  assert.deepEqual(right.run(0),turned,'the second hit begins in the first recoil');
  right.f.state='drive';
  right.f.t=.115;
  right.f.toward=.04;
  const contact=right.run(.04);
  for (const [k,v] of Object.entries(contact)) if (k!=='blink')
    assert.ok(v.every(n=>n===0),'weapon follows the simulation during the contact window');
  left.motion.hear('blow',left.f,{death:true});
  assert.ok(left.run(.27).wrist[0]>8,'hand releases');
  assert.ok(left.run(.2).head[0]>9,'head follows');
  left.run(.5);
  assert.ok(left.motion.dead);
}
console.log('Near passes, active guard, injuries, directional recovery and collapse passed at 30, 60 and 144 Hz');
