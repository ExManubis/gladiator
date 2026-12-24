import assert from 'node:assert/strict';
import { HeadMotion } from '../../src/fight/head.js';

for(const hz of [30,60,144]){
  const dt=1/hz;
  function step(left,quiet=false,move=1.6){
    const head=new HeadMotion(), m={feet:[{on:true},{on:true}],vx:move,vz:0,breath:.16};
    const me={breath:100,state:'free'};
    m.feet[left].on=false;
    const run=()=>head.update(m,me,dt,0,0,quiet);
    for(let i=0;i<Math.round(.38*hz);i++) run();
    m.feet[left].on=true;
    let min=0,roll=0;
    for(let i=0;i<hz*.48;i++){
      run();
      if(head.y<min){min=head.y;roll=head.roll;}
    }
    assert.ok(Math.abs(head.y)<.00001 && Math.abs(head.roll)<.00001);
    return {min,roll};
  }
  const a=step(0),b=step(1);
  assert.ok(a.min<-.003 && a.min>-.007 && a.min===b.min,'short dip when the foot plants');
  assert.ok(a.roll<0 && a.roll===-b.roll,'roll follows support foot');
  assert.equal(step(0,true).min,0,'no landing pulse with reduced motion');
  assert.equal(step(0,false,0).min,0,'no pulse at rest');
  const head=new HeadMotion(), m={vx:1.75,vz:0,breath:.16};
  const f={breath:100};
  for(let i=0;i<hz;i++)head.update(m,f,dt,.03,-.035,false);
  assert.ok(head.x<-.008 && head.y>.007,'stabilises fast head movement while walking');
  m.vx=0;
  m.breath=.16+Math.PI/2;
  for(let i=0;i<hz;i++)head.update(m,f,dt,0,0,false);
  const rest=head.y;
  f.breath=0;
  for(let i=0;i<hz;i++)head.update(m,f,dt,0,0,false);
  assert.ok(head.y>rest*2.7 && head.y<.006 && head.pitch<.0017,'breathing reflects exertion');
  head.reset();
  assert.ok(head.x===0 && head.y===0 && head.pitch===0);
}
console.log('Planted steps, settling, reduced motion, stabilisation and breathing passed at 30, 60 and 144 Hz');
