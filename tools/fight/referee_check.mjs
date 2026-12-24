import assert from 'node:assert/strict';
import {RefereeGaze} from '../../src/fight/referee.js';

const fighter = x => ({ man:{x,y:-.67,z:0,head:[x,1,0],mid:[x,.73,0],tip:[x,1.05,0]} });
for(const hz of [30,60,144]){
  const a=fighter(-1), b=fighter(1), bout={fighters:[a,b],fought:0,t:0};
  const refs=[0,1].map(n=>({gaze:new RefereeGaze(n),watch(...v){this.at=v;}}));
  function run(s,call) {
    for(let i=0;i<Math.round(s*hz);i++){
      bout.t=bout.fought+=1/hz;
      for(const r of refs) {
        const before=r.at;
        r.gaze.update(bout,1/hz,r,call);
        assert(r.at.every(Number.isFinite));
        if(before)assert(Math.hypot(...before.map((v,k)=>v-r.at[k]))<35/hz);
      }
    }
  }
  run(.5);
  assert(refs[0].at[0]<-.3 && refs[1].at[0]>.25,'each watches his own guard');
  b.state='drive';run(.32);
  assert(refs.every(r=>r.at[0]>.9),'follow weapon');
  b.state='back';
  bout.lastContact={time:bout.t,at:[-.8,-.25,0],man:a.man,hold:.6};
  run(.16);
  assert(refs.every(r=>r.at[1]<-.04 && r.at[0]<-.5),'follow low contact');
  run(.39);
  assert(refs.every(r=>r.at[1]>.8),'check wounded man');
  run(.4,b.man);
  assert(refs.every(r=>r.at[0]>.9),'referee call overrides gaze');
}
console.log('Referee gaze passed at 30, 60 and 144 Hz');
