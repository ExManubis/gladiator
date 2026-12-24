// Exercise the same pose, changing only the incoming impulse. Compare
// solved joints to a seeded idle pose to remove breathing and sway.
import assert from 'node:assert/strict';
import { arena, man } from './setup.mjs';
import { reaction } from '../../src/fight/reaction.js';

function sample(hz, what, [x,y,z], k=1, event='wound', yaw=.7) {
  arena.setSeed(17);
  const m=man('thraex'), dt=1/hz;
  m.base=m.kit.guard;
  m.modeL=m.modeR=1;
  m.place(0,0,yaw);
  for(let i=0;i<hz;i++) m.update(dt);
  const c=Math.cos(yaw), s=Math.sin(yaw);
  if(k) m.reaction=reaction(m,event,{what,k,wound:26},[c*x+s*z,y,c*z-s*x]);
  const frames=[];
  for(let i=0;i<hz;i++) {
    m.update(dt);
    const local=p=>m.toBody(...p,[]);
    const a=local(m.head), b=local(m.hipW), wrist=local(m.mid), shield=local(m.shieldC);
    const row=[...a,...b,...wrist,...shield,...m.head2];
    assert.ok(row.every(Number.isFinite));
    frames.push(row);
  }
  assert.equal(m.reaction,null);
  return frames;
}

for(const hz of [30,60,144]){
  const front=[0,0,-1], baseline=sample(hz,'head',front,0);
  function offset(what,dir,k=1,event='wound',yaw=.7){
    const frames=sample(hz,what,dir,k,event,yaw);
    return (at,i)=>{
      const index=Math.round(at*hz)-1;
      return frames[index][i]-baseline[index][i];
    };
  }
  const left=offset('head',[1,0,0]), right=offset('head',[-1,0,0]);
  assert.ok(left(.07,12)>.25 && right(.07,12)<-.25,'opposed helmet turns');
  assert.ok(left(.2,0)>.04 && right(.2,0)<-.04,'torso follows');
  assert.ok(offset('head',[0,1,0])(.07,13)>.15 && offset('head',[0,-1,0])(.07,13)<-.15,'vertical strikes');
  assert.ok(offset('head',[1,0,0],.45)(.07,12)<left(.07,12)*.6,'light hit');
  assert.ok(offset('chest',front)(.22,2)<-.06 && offset('belly',front)(.22,2)>.05,'back vs fold');
  assert.ok(offset('thighL',front)(.27,3)>.02 && offset('shinR',front)(.27,3)<-.02,'load struck side');
  assert.ok(offset('thighR',front)(.27,4)<-.06,'buckle');
  assert.ok(offset('armR',front)(.13,8)<-.06,'weapon gives');
  assert.ok(offset('armL',front)(.13,11)<-.07,'shield arm gives');
  assert.ok(offset('shield',front,1,'block')(.13,11)<offset('shield',front,1,'parry')(.13,11),'brace vs parry');
  assert.ok(Math.abs(left(1,0))<.015,'recover');
  console.log('Opponent hit reactions passed at',hz,'Hz');
}
