import {CORE} from '../../src/hero_moves.js';
const leftFoot=3*CORE.indexOf('foot_l'),rightFoot=3*CORE.indexOf('foot_r');
export const cast = {
  attendant: 'Attendant', referee: 'Referee', murmillo: 'Murmillo', thraex: 'Thraex',
  retiarius: 'Retiarius', secutor: 'Secutor', provocator: 'Provocator', hoplomachus: 'Hoplomachus',
};
export const modes = {
  motion: {label:'Movement', scenes:{turn:'Walk, turn and settle', traverse:'Cross the sand', watch:'Sidestep and return', reverse:'Approach and back away', rest:'Rest and look around'}},
  model: {label:'Character', scenes:{}},
  combat: {label:'Combat', scenes:{chain:'Forehand and return', shield:'Strike a raised shield', thrust:'Step into a thrust', miss:'Cut out of range', circle:'Circle and close', custom:'Recorded inputs'}},
  entrance: {label:'Entrance', scenes:{call:'Open the gates', dark:'Dress for the arena'}},
};
// Frame numbers are absolute. Keep simultaneous button edges in recording order.
export const scripts = {
  chain:[[10,'KeyJ',1],[23,'KeyJ',0],[48,'KeyH',1],[59,'KeyH',0]],
  shield:[[12,'KeyJ',1],[34,'KeyJ',0]],
  thrust:[[1,'KeyW',1],[18,'KeyW',0],[22,'KeyE',1],[39,'KeyE',0]],
  miss:[[10,'KeyR',1],[28,'KeyR',0]],
  circle:[[0,'KeyD',1],[50,'KeyW',1],[78,'KeyD',0],[90,'KeyW',0],[96,'KeyJ',1],[112,'KeyJ',0]],
};
export const keys = {KeyW:'Forward',KeyA:'Left',KeyS:'Back',KeyD:'Right',KeyJ:'Cut',KeyH:'Return',KeyR:'Overhead',KeyE:'Thrust',KeyK:'Guard',KeyF:'Shove or net',KeyQ:'Hook',KeyT:'Rising cut',Space:'Step'};
export const fighters=['murmillo','thraex','secutor','retiarius'];
export const duration = (o) => o.mode==='entrance' ? (o.scene==='call'?20:40) : o.mode==='combat' ? (o.scene==='custom'?10:4) : 6;
export function orders(m, scene, frame, pace) {
  const t=frame/60, v=pace;
  m.wantX=m.wantZ=0;
  if(scene==='rest') {
    m.watch(2*Math.sin(t*1.6),1.5,2);
    return;
  }
  if(scene==='turn'||scene==='traverse') {
    m.walks=true;
    const corner=scene==='turn';
    m.wantYaw=corner ? (t<1.95?0:t<3.6?1.57:2.6) : 0;
    const run=t>.25 && t<5.05;
    const approach=corner && (Math.abs(t-1.95)<.22||Math.abs(t-3.6)<.22);
    const speed=run ? v * (approach?.52:1) : 0;
    m.wantX=speed*Math.sin(m.yaw);
    m.wantZ=speed*Math.cos(m.yaw);
    return;
  }
  const sign=t<.3||t>5?0:t<2.1?1:t<2.55?0:-1;
  if(scene==='watch') m.wantX=sign*v*.68;
  else m.wantZ=sign*v*.74;
}

// Both the node report and the interactive stage run exactly this setup.
export function prepare(m,scene) {
  Object.assign(m,{shown:true,walks:false,look:null,fatigue:0,ph:0,fidgetT:7,
    last:1,clock:9,nod:0,breath:0,shoved:0,pace:1});
  m.cur.fill(0);
  m.swing.fill(0);
  if(m.fighter&&['watch','reverse','rest'].includes(scene))m.base=m.kit.guard;
  else m.setBase(m.fighter?'carry':m.kind==='referee'?'watch':'stand');
  m.modeL=m.hasShield?1:m.fork?2:0;
  m.modeR=m.gear?.weapon?1:0;
  m.place(0,0,0,0);
  for(let i=0;i<30;i++)m.update(1/60);
}

export function contactTrace(m) {
  const anchors=m.feet.map(f=>[f.x,f.z,f.on]);
  const steps=[];
  let minWidth=Infinity,slip=0,narrowest=0,ankleWidth=Infinity,ankleFrame=0;
  return {
    add(frame) {
      const [l,r]=m.feet;
      const width=(l.x-r.x)*Math.cos(m.yaw)-(l.z-r.z)*Math.sin(m.yaw);
      // X is the solved ankle in actor coordinates. Foot targets lie farther
      // out than the ankle when the toes turn out, especially on the staff.
      const ankles=m.body.X[leftFoot]-m.body.X[rightFoot];
      if(ankles<ankleWidth){ankleWidth=ankles;ankleFrame=frame;}
      if(width<minWidth){minWidth=width;narrowest=frame;}
      for(let i=0;i<2;i++) {
        const a=anchors[i],f=m.feet[i];
        if(f.on&&!a[2]) {
          a[0]=f.x;a[1]=f.z;
          steps.push([frame,i?'R':'L']);
        }
        if(f.on)slip=Math.max(slip,Math.hypot(f.x-a[0],f.z-a[1]));
        a[2]=f.on;
      }
    },
    summary() {
      return {ankleMM:Math.round(ankleWidth*1000),ankleFrame,minWidthMM:Math.round(minWidth*1000),narrowest,
        driftMM:Math.round(slip*10000)/10,landings:steps.map(s=>s[1]).join(''),steps};
    }
  };
}
