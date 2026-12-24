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

// The full-body action actually ends at release. Continuing to feed a
// live clip here would hide a rebound that disappeared in the game.
for (const hz of [30,60,144]) {
  const observe = (what,blade,release) => {
    const dt=1/hz, s=new Stroke(), move={name:'cutR',ready:.25,hit:.45};
    const m={act:move,speed:1}, f={move,top:.25,charge:.65,reel:-1};
    for (let i=0;i<Math.ceil(.45*hz);i++) {
      m.t=i*dt;
      s.update(m,f,dt);
    }
    m.t=.45;
    s.update(m,f,dt);
    f.impact={material:what,force:1,blade};
    f.halt={what,hold:what==='metal' ? .03 : .05};
    for (let i=0;i<Math.ceil(.122*hz);i++) {
      if (release && i*dt>=f.halt.hold) m.act=null;
      s.update(m,f,dt);
    }
    const answer=s.pose.slice();
    m.act=f.move={name:'cutL',ready:.22,hit:.42};
    m.t=.02;
    f.halt=null;
    s.update(m,f,dt);
    assert.equal(s.stop,null,'a queued answer can interrupt the recoil');
    return answer;
  };
  for (const what of ['board','shaft','metal'])
    assert.deepEqual(observe(what,false,true),observe(what,false,false),'recoil survives clip cancellation');
  const edge=observe('shaft',true,true), wood=observe('shaft',false,true);
  assert.ok(Math.abs(edge[9]-wood[9])>10,'blade clash rolls the grip clear');
}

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

// Feed the follow-through into another cut, including holds and checks.
// Compare with a fresh attack to ensure the result converges at contact.
for (const hz of [30,60,144]) {
  const dt = 1/hz;
  const cuts = [['cutR','cutL'],['cutL','cutR'],['cutU','cutD'],['cutD','cutU']];
  const stabs = cuts.flatMap(([first])=>['thrust','low','over'].map(next=>[first,next]));
  for (const [first,next] of [...cuts,...stabs,['cutR','cutD'],['cutL','cutD']]) {
    for (const material of ['air','flesh','board']) {
      const s = new Stroke(), m = {speed:1}, f = {top:.25,order:{line:next}};
      const begin = name => { m.act = f.move = {name,ready:.25,hit:.45}; };
      const tick = t => { m.t=t; return s.update(m,f,dt).slice(); };
      begin(first);
      for (let t=0;t<.45;t+=dt) tick(t);
      tick(.45);
      f.landed = material!=='air';
      f.impact = {material,force:.9};
      if (material==='board') f.halt = {what:'board',hold:.055};
      f.returnQueued = true;
      for (let t=dt;t<=(material==='air' ? .19 : .10);t+=dt) tick(.45+t);
      const end = s.pose.slice();
      if (material==='air' && first==='cutR' && next==='cutL') {
        assert.ok(end[0]<-25,'queued return stays outside the left guard');
      }
      if (material==='air' && next==='cutD' && first!=='cutU')
        assert.ok(end[1]>-31,'lift into the overhead before the slash ends');
      begin(next);
      Object.assign(f,{chained:true,halt:null,impact:null,landed:false,pullD:.085,returnQueued:false});
      const p = tick(.19);
      const distance = (a,b) => Math.hypot(...a.slice(0,3).map((v,i)=>v-b[i]));
      assert.ok(distance(end,p)<500*dt,'continuous wrist at '+first+' to '+next);
      for (let t=dt;t<.1;t+=dt) tick(.25);
      const turning = s.pose.slice();
      for (let t=0;t<.25;t+=dt) tick(.25);
      assert.ok(distance(turning,s.pose)>3,'wide turn before settling '+next);
      assert.deepEqual(s.pose.slice(),tick(.25),'held return steady');
      for (let t=0;t<.2;t+=dt) tick(.25+t);
      const at = tick(.45);
      const single = new Stroke();
      for (let t=0;t<.3;t+=dt) single.update(m,{...f,chained:false},dt);
      assert.ok(at.every((v,i)=>Math.abs(v-single.pose[i])<1e-8),'return meets contact key');
      assert.equal(s.contact,1);
    }
  }
}

// A turn can pull the guard aside but never the point at contact.
const { WeaponWeight } = await import('../../src/own/weight.js');
for (const hz of [30,60,144]) {
  const dt = 1/hz, w = new WeaponWeight(), s = new Stroke();
  const me = {man:{breath:0},state:'free',breath:100,t:0};
  const move = (yaw,pitch=0) => {
    w.update(me,dt,yaw,pitch);
    return w.arm(s,me,dt).slice();
  };
  const still = move(0);
  let turned;
  for (let i=1;i<=hz;i++) turned = move(3*i/hz);
  assert.ok(turned[0]>still[0]+4 && turned[0]<still[0]+5,'turn carries the weapon');
  const stop = move(3);
  assert.ok(stop[0]>still[0]+2 && stop[0]<turned[0],'turn settles progressively');
  for (let i=0;i<hz;i++) move(3);
  assert.ok(Math.abs(move(3)[0]-still[0])<.01);
  me.breath=4;
  for (let i=0;i<hz;i++) move(3);
  const spent=move(3);
  assert.ok(spent[7]<still[7]-7 && spent[1]<still[1]-5,'low stamina affects elbow and hand');
  me.state='hold';
  const levels=[];
  for (let i=1;i<=hz;i++) {
    me.t=i/hz;
    const p=move(3);
    if (me.t>.6) levels.push(p[1]);
  }
  const span=Math.max(...levels)-Math.min(...levels);
  assert.ok(span>.65 && span<1.6,'tremor is visible and bounded');
  s.contact=1;
  assert.deepEqual([...move(3.2,.3)],s.pose,'no steering error on the contact key');
  w.reset();
  assert.equal(w.side,0);
  assert.equal(w.tired,0);
}
console.log('Turn inertia, tired guard, loaded hold and contact alignment passed');
