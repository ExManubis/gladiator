// Fast diagnostic camera for all four stages, including controlled fights.
import * as THREE from 'three/webgpu';
import {CORE} from '../../src/hero_moves.js';
export function jointRenderer(camera,actors){
const canvas=document.body.appendChild(document.createElement('canvas'));
const ctx=canvas.getContext('2d');
const info={render:{drawCalls:0,triangles:0},reset(){}};
const renderer={domElement:canvas,info,setSize(w,height){canvas.width=w;canvas.height=height;},render:draw};
const v=new THREE.Vector3();
const project=point=>[(point.x+1)*canvas.width*.5,(1-point.y)*canvas.height*.5,point.z];
function line(a,b,width,color) {
  if(a[2]>1||b[2]>1||a[2]<-1||b[2]<-1)return;
  ctx.lineWidth=width;ctx.strokeStyle=color;
  ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
}
function dot(point,r,color) {
  if(point[2]>1||point[2]<-1)return;
  ctx.fillStyle=color;
  ctx.beginPath();ctx.arc(point[0],point[1],r,0,Math.PI*2);ctx.fill();
}
function draw(){
  const w=canvas.width,height=canvas.height;
  const bg=ctx.createLinearGradient(0,0,0,height);
  bg.addColorStop(0,'#1c2028');bg.addColorStop(.7,'#333a41');bg.addColorStop(1,'#262b31');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,height);
  camera.updateMatrixWorld();
  // Use the same transforms as the two hinged leaves in the real stage.
  for(const [leaf] of window.stage?.leaves??[]){
    leaf.updateWorldMatrix(true,false);
    const corner=(y,z)=>project(leaf.localToWorld(v.set(0,y,z)).project(camera));
    const s=Math.sign(leaf.position.z);
    const edge=-1.96*s;
    for(const y of [0,1.05,2.7])line(corner(y,0),corner(y,edge),2,'#947960');
    for(const z of [0,edge])line(corner(0,z),corner(2.7,z),3,'#b49572');
  }
  const shown=actors.filter(h=>h.root.visible&&h.root.parent?.visible!==false);
  shown.sort((a,b)=>camera.position.distanceToSquared(b.root.position)-camera.position.distanceToSquared(a.root.position));
  for (const h of shown) figure(h,shown.length===1);
  ctx.font='12px system-ui';ctx.fillStyle='#eebb7c';ctx.fillText('● Left',18,height-20);
  ctx.fillStyle='#8fbfb8';ctx.fillText('● Right',72,height-20);
}
function figure(h,solo){
  const m=h.man,height=canvas.height;
  h.root.updateWorldMatrix(true,true);
  const world=(x,y,z)=>project(v.set(x,y,z).project(camera));
  if(solo&&window.kit?.grid.visible){
    const x=Math.floor(m.x), z=Math.floor(m.z);
    for(let i=-6;i<=6;i++)for(let j=-6;j<6;j++){
      const c=i%2?'#414849':'#515858';
      line(world(x+i*.5,0,z+j*.5),world(x+i*.5,0,z+(j+1)*.5),1,c);
      line(world(x+j*.5,0,z+i*.5),world(x+(j+1)*.5,0,z+i*.5),1,c);
    }
  }
  const pos=name=>project(h.b.B[name].getWorldPosition(v).project(camera));
  const points=CORE.map(pos);
  const scale=Math.min(2.5,height/475*4.65/camera.position.distanceTo(h.b.B.pelvis.getWorldPosition(v)));
  ctx.lineCap='round';
  for(const [i,f] of m.feet.entries()){
    if(f.on)dot(world(f.x,m.y,f.z),9*scale,i?'#8fbfb8':'#eebb7c');
  }
  const parents=[-1,0,1,2,3,4,3,6,7,8,3,10,11,12,0,14,15,0,17,18];
  const bones=points.map((to,i)=>({i,to,from:points[parents[i]]})).slice(1);
  bones.sort((a,b)=>b.to[2]+b.from[2]-a.to[2]-a.from[2]);
  for(const {from,to,i} of bones){
    const color=i<=5?'#e1e3df':CORE[i].endsWith('_l')?'#eebb7c':'#8fbfb8';
    const width=scale*(i<4?15:9);
    line(from,to,width+3,'#22272d');line(from,to,width,color);
    dot(to,width*.63,'#182328');dot(to,width*.4,color);
  }
  for(const side of ['l','r']){
    const toe=h.b.B['ball_'+side];
    if(toe)line(pos('foot_'+side),pos('ball_'+side),9*scale,side==='l'?'#eebb7c':'#8fbfb8');
  }
  const head=points[5],nose=project(h.b.B.head.localToWorld(v.set(0,.045,.125)).project(camera));
  dot(head,17*scale,'#dcdeda');line(head,nose,6*scale,'#f1bd76');
  if(m.modeR&&m.gear?.weapon)line(points[13],world(...m.tip),4*scale,'#f5f8ff');
}
  return renderer;
}
