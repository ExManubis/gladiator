// The gate and victory lap use recorded walks, unlike the duel's guard steps.
// Measure feet in world space so a planted foot sliding with the hips fails.
import { strict as assert } from 'node:assert';
import { arena, man } from '../fight/setup.mjs';

const routes = [['carry',1.6],['carry',2],['carry',2.4],['carry',2.7],['carry',2.9],
  ['palmWalk',1.7],['lower',1.25],['tired',1.1]];
arena.setSeed(7);
let worst = 0, count = 0;
const cast = ['murmillo','thraex','secutor','retiarius','provocator','hoplomachus'].map(k => [k,routes]);
cast.push(['attendant',[['walk',1.5],['rakewalk',1.2],['palm',1.5]]],
  ['referee',[['watch',1.2],['staffwalk',1.5]]]);
for (const [kind, journeys] of cast) {
  for (const [pose,speed] of journeys) {
    const m=man(kind);
    m.setBase(pose);
    m.place(0,0,0);
    m.walks=true;
    m.wantZ=speed;
    const hz = speed===2.9 ? 60 : speed===2.7 ? 144 : speed===2 ? 30 : 60;
    const label = [kind,pose,speed,hz].join(' ');
    const legs=m.feet.map(()=>({down:true,steps:0,lift:0,slide:0,total:0}));
    let last=-1, lo=Infinity, hi=-Infinity;
    for (let frame=0;frame<5*hz;frame++) {
      m.update(1/hz);
      if (frame<hz) continue;
      lo=Math.min(lo,m.body.X[1]); hi=Math.max(hi,m.body.X[1]);
      for (let i=0;i<2;i++) {
        const f=m.feet[i], q=legs[i];
        if (!f.on) q.lift=Math.max(q.lift,f.y);
        else if (!q.down) {
          if (q.steps) {
            assert.notEqual(i,last,label+' repeated foot');
            assert.ok(q.lift>.04,label+' insufficient clearance '+q.lift);
          }
          q.steps++;
          last=i;
          q.lift=q.slide=0;
        } else if (q.steps) {
          const slip = Math.hypot(f.x-q.x,f.z-q.z);
          q.slide+=slip;
          worst=Math.max(worst,q.slide);
          q.total+=slip;
          // Bound individual corrections as well as sustained drift.
          assert.ok(q.slide<.03,label+' planted slip '+q.slide);
        }
        q.down=f.on; q.x=f.x; q.z=f.z;
      }
    }
    assert.ok(legs.every(l=>l.steps>=3),label+' stalled');
    for (const leg of legs) assert.ok(leg.total / leg.steps < .01,label+" mean slip "+leg.total / leg.steps);
    if (!m.fighter) assert.ok(hi-lo<.10,label+' hip excursion '+(hi-lo));
    count++;
  }
}
console.log(count,'walks, worst planted slip', (1000*worst).toFixed(1),'mm');
