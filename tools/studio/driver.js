import {jointRenderer} from './project.js';
import {setSeed} from '../../src/arena_man.js';
import {scripts,orders,duration,prepare,contactTrace} from './scenes.js';
const dt=1/60;
export function create(mode) {
  const k=window.kit, g=window.colosseum, stage=window.stage;
  const source=k||g||stage.ctx;
  const camera=source.camera;
  const joints=!k&&new URLSearchParams(location.search).has('joints');
  const renderer=joints?jointRenderer(camera,(g||stage).actors):source.renderer;
  const canvas=renderer.domElement;
  const h=k?.h, m=h?.man, f=g?.fight;
  const clips=m ? Object.keys(m.M.clips).filter(n=>n.startsWith(m.kind+'/')||
    (n.startsWith('people/')&&!m.fighter)||(m.kind==='attendant'&&n.startsWith('staff/'))) : [];
  if(k) {
    k.sun.shadow.mapSize.set(1024,1024);
    k.sun.castShadow=true;
    const grid=new k.THREE.GridHelper(40,40,0x806543,0x806543);
    grid.position.y=.003;grid.material.transparent=true;grid.material.opacity=.24;
    k.scene.add(grid);k.grid=grid;
    h.level(0); h.show(true);
  }
  let frame=0, events=[], cursor=0, o, lastSide=null, len=0;
  let man=m,trace;
  function reset() {
    frame=cursor=0;
    setSeed(o.seed);
    if(k) {
      prepare(m,o.scene);
      trace=contactTrace(m);
      trace.add(0);
    } else if(stage) {
      stage.begin(o.scene);
      man=stage.actors.find(a=>a.man.kind==='attendant').man;
    } else {
      lastSide=null;
      if(f.mode!=='off'){g.onlooker(false);f.leave();}
      f.settings.cutBy='buttons';
      if(!f.start(o.who,1,{intro:'off'})) throw Error('Cannot start this matchup');
      f.input.pads=[];
      const b=f.bout, a=f.me.man, e=f.foe.man;
      man=a;
      const idx=b.minds.findIndex(Boolean);
      b.minds[idx]={think(){
        Object.assign(f.foe.order,{yaw:Math.atan2(a.x-e.x,a.z-e.z),pitch:-.1,right:0,forward:0,
          cover:o.scene==='shield',strike:false,line:null,net:false,bash:false});
      }};
      for(let n=0;n<240 && b.state!=='fight';n++) g.tick(1/30);
      if (b.state!=='fight') throw Error('Bout did not reach the fight');
      const x=e.x-a.x,z=e.z-a.z,d=Math.hypot(x,z);
      const gap=o.scene==='miss'?3:o.scene==='thrust'||o.scene==='circle'?2.08:1.55;
      e.place(a.x+x/d*gap,a.z+z/d*gap,e.yaw,e.y);
      for(let n=0;n<20;n++)g.tick(dt);
      events=o.scene==='custom'?o.events:scripts[o.scene];
    }
  }
  function next() {
    if(mode==='motion') {
      orders(m,o.scene,frame,o.pace);
      m.update(dt);
      trace.add(frame+1);
    } else if(stage) stage.go(dt);
    else if(g) {
      if(f.paused)f.resume();
      while(cursor<events.length && events[cursor][0]<=frame){
        const [,key,on]=events[cursor++];
        if(on) f.input.down(key); else f.input.up(key);
      }
      g.tick(dt);
    }
    frame++;
  }
  function look() {
    const turn=o.angle*Math.PI/180;
    if(k) {
      k.grid.visible=o.grid;
      const face=o.view==='face', foot=o.view==='feet', torso=o.view==='chest';
      const center=face?h.b.B.head.getWorldPosition(new k.THREE.Vector3()):new k.THREE.Vector3(m.x,foot?.34:torso?1.32:1,m.z);
      if(face) center.y+=.045;
      const r=(face?1.02:foot?1.82:torso?2.45:4.65)*o.zoom*Math.max(1,.74/camera.aspect);
      const angle=turn+(face?m.yaw:0);
      k.look([center.x+Math.sin(angle)*r,center.y+o.rise,center.z+Math.cos(angle)*r],center.toArray());
      k.sun.position.set(center.x+Math.sin(o.light)*16,center.y+16,center.z+Math.cos(o.light)*16);
      renderer.toneMappingExposure=.45*o.exposure;
      for(const key of ['helmet','crest'])if(h.nodes[key])h.nodes[key].visible=!o.unmask;
      if(h.nodes.helmet)h.b.hair.visible=o.unmask;
    } else if(stage) {
      const cam=o.view==='gate'?{at:[48.5,1.5,0],to:[44.6,.9,0],fov:60}
        :o.view==='helper'?{at:[51.2,2.1,-1.5],to:[53,1.55,-.8],fov:62}:{pov:true};
      stage.look(cam);
    } else {
      const side=o.view!=='eyes';
      const key=[side,turn,o.zoom,o.rise].join();
      if(lastSide!==key){
        g.onlooker(side,{turn,near:3.85*o.zoom*Math.max(1,1.12/camera.aspect),high:1.25+o.rise});
        lastSide=key;
      }
    }
  }
  return {
    clips,canvas,
    configure(config) {
      o=config;
      len=mode==='model'?Math.max(1,Math.round(m.M.get(o.scene).time*60)):duration(o)*60;
      reset();
      // Apply the camera mode before simulating a linked frame, just as on playback.
      if(g)look();
      return len;
    },
    async seek(target, config, wait=true) {
      o=config;
      target=Math.min(len,Math.max(0,Math.round(target)));
      if(canvas.width!==innerWidth||canvas.height!==innerHeight){
        renderer.setSize(innerWidth,innerHeight);
        camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
      }
      // Three updates skeletons once per browser frame. Consecutive seeks
      // in a single task would move rigid gear but keep the earlier skin.
      if(wait)await new Promise(resolve=>requestAnimationFrame(resolve));
      renderer.info.reset();
      const start=performance.now();

      if(mode==='model') {frame=target;k.pose(o.scene,frame/60);}
      else {
        if(target<frame)reset();
        while(frame<target)next();
        if(k)h.draw(frame*dt);
      }
      look();
      const cpu=performance.now()-start;
      if(k)renderer.render(k.scene,camera);
      else if(stage)await stage.draw(1.6*o.exposure);
      else await g.render();
      if(joints)renderer.render();
      const info=renderer.info.render;
      return {cpu,submit:performance.now()-start-cpu,draws:info.drawCalls,triangles:info.triangles,
        name:stage?stage.tell():mode==='model'?o.scene:man.now?.name,
        hip:man.body.X[1],speed:man.speedNow,feet:man.feet.map(a=>a.on),frame,
        contacts:mode==='motion'?trace.summary():null,
        combat:f?{...f.me.stats,state:f.me.state,distance:f.me.far()}:null};
    }
  };
}
