// Sweep the displayed blade through camera space on the actual first-person rig.
// Prints normalized device coordinates. A full screen spans two units.
import assert from 'node:assert/strict';
import { THREE, stage } from './own_stage.mjs';
const cases = {cutR:'KeyJ', cutL:'KeyH', cutD:'KeyR', cutU:'KeyT', thrust:'KeyE'};
const tip = new THREE.Vector3();
for (const kind of process.argv.length > 2 ? process.argv.slice(2) : ['murmillo','thraex','secutor','retiarius']) {
  const S = await stage(kind), {f, camera, hero} = S;
  const {o,local,box} = hero.hold.weapon, blade = local.clone().invert();
  for (const [line,key] of Object.entries(cases)) {
    if (kind==='retiarius' && line==='cutU') continue;
    if (f.mode!=='off') f.leave();
    S.again(); f.settings.cutBy='buttons'; f.start(kind,1);
    f.bout.minds[f.bout.minds.findIndex(Boolean)] = { think() {
      const me=f.me.man, m=f.foe.man;
      Object.assign(f.foe.order,{yaw:Math.atan2(me.x-m.x,me.z-m.z),pitch:-.1,right:0,forward:0,cover:false,strike:false,net:false,bash:false});
    }};
    for (let i=0;i<1200 && f.bout.state!=='fight';i++) S.go(1/60);
    assert.equal(f.bout.state,'fight');
    for(let i=0;i<22;i++) S.go(1/60);
    const trace=[], arm=[];
    const sword=kind!=='retiarius';
    const slash=sword && (line==='cutR' || line==='cutL');
    const joint=name=>hero.b.B[name].getWorldPosition(new THREE.Vector3()).applyMatrix4(camera.matrixWorldInverse);
    let active=false;
    for(let n=0;n<57;n++) {
      if(n===1) f.input.down(key);
      if(n===11) f.input.up(key);
      S.go(1/60);
      camera.updateMatrixWorld(true); o.updateWorldMatrix(true,false);
      tip.set(0,0,box.max.z).applyMatrix4(blade).applyMatrix4(o.matrixWorld).project(camera);
      assert.ok(tip.toArray().every(Number.isFinite));
      if(f.me.state==='drive') {
        active=true;
        if(line==='thrust') assert.ok(['low','over','thrust'].includes(f.me.line)); else assert.equal(f.me.line,line);
      }
      if (sword) arm.push({
        shoulder:joint('upperarm_r'), elbow:joint('lowerarm_r'),
        wrist:joint('hand_r'), knuckle:joint('middle_01_r'),
        grip:hero.b.B.hand_r.quaternion.clone(), roll:hero.b.arms[1].all
      });
      trace.push([n,f.me.state, ...tip.toArray().map(v=>+v.toFixed(4))]);
    }
    assert.ok(active,kind+' '+line);
    if (sword) {
      const label=kind+' '+line;
      const draw=arm[10], follow=arm[28];
      if (line==='cutD' || line==='cutU') {
        const down=line==='cutD'?1:-1;
        assert.ok(down*(draw.wrist.y-follow.wrist.y)>.41,label+' vertical stroke');
        assert.ok(down*(draw.elbow.y-follow.elbow.y)>.14,label+' follows with the elbow');
      }
      if (line==='thrust') {
        assert.ok(draw.wrist.z-arm[20].wrist.z>.27,label+' extends from the ribs');
        assert.ok(arm[32].wrist.z-arm[20].wrist.z>.15,label+' withdraws after contact');
      }
      const upper=arm[0].shoulder.distanceTo(arm[0].elbow);
      const lower=arm[0].wrist.distanceTo(arm[0].elbow);
      for (const [i,p] of arm.entries()) {
        const frame=label+' at '+i;
        const forearm=p.wrist.clone().sub(p.elbow);
        const hand=p.knuckle.clone().sub(p.wrist);
        assert.ok(forearm.angleTo(hand)<.79, frame+' wrist bend');
        assert.ok(Math.abs(forearm.length()-lower)<.001,frame+' forearm length');
        assert.ok(Math.abs(p.shoulder.distanceTo(p.elbow)-upper)<.001,frame+' upper arm length');
        if (i) {
          const prev=arm[i-1];
          assert.ok(p.grip.angleTo(prev.grip)<.27,frame+' grip continuity');
          assert.ok(Math.abs(p.roll-prev.roll)<1.3,frame+' forearm roll continuity');
          assert.ok(p.wrist.distanceTo(prev.wrist)<.14,frame+' wrist continuity');
        }
      }
    }
    if (slash) {
      const label=kind+' '+line, side=line==='cutR'?1:-1;
      const draw=arm[10], follow=arm[28];
      assert.ok(side*(draw.elbow.x-follow.elbow.x)>.24, label+' elbow sweeps across');
      assert.ok(side*(draw.wrist.x-follow.wrist.x)>.35, label+' follows through');
      assert.ok(draw.wrist.z-Math.min(...arm.slice(16,24).map(p=>p.wrist.z))>.05, label+' extends into contact');
      if (line==='cutL') {
        // The return loads across the chest and opens out before the strike.
        const lift=arm.slice(11,18);
        assert.ok(draw.wrist.x<0 && draw.wrist.z>-.34, label+' draws close on the left');
        assert.ok(Math.max(...lift.map(p=>p.wrist.y))>draw.wrist.y+.055, label+' lifts the grip');
        assert.ok(draw.wrist.z-arm[22].wrist.z>.16, label+' drives the forearm forward');
        assert.ok(follow.wrist.x>.38, label+' clears to the right');
      }
      for (const [i,p] of arm.entries()) {
        assert.ok(p.shoulder.distanceTo(p.elbow)<.34, label+' upper arm length at '+i);
        if (line==='cutL' && i>=9 && i<=30) {
          const forearm=p.wrist.clone().sub(p.elbow), hand=p.knuckle.clone().sub(p.wrist);
          const bend=forearm.angleTo(hand);
          assert.ok(bend < (i<=15 ? .40 : .86), label+' wrist bend at '+i);
        }
        if (i) assert.ok(p.wrist.distanceTo(arm[i-1].wrist)<.14, label+' wrist continuity at '+i);
      }
    }
    console.log(JSON.stringify({kind,line,trace}));
  }
}
