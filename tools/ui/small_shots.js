// The men and their gear on nothing, as models for the small paintings (python3 tools/ui/paint_wall.py small DIR). Runs in the page kept open by tools/ui/stage_shot.mjs with WATCH=dir: copy it there.
// It gives back { name: picture as text }; each one is written to DIR/name.png.
const S = g.ctx.stageScenes;
const T=g.ctx.THREE, R=g.renderer, group=g.ctx.scene.getObjectByName('arena games'), out={};
const take=async(name,w,h,cam,only,hero)=>{ const back=S.wall.alone(group,[],0); S.wall.root.visible=false; group.visible=true; const off=[]; if(only) hero.root.traverse(m=>{ if(m.isMesh&&m.visible){ let p=m,ok=false; while(p){ if(only.includes(p)) ok=true; p=p.parent;} if(!ok){m.visible=false;off.push(m);} } });
 const rt=new T.RenderTarget(w,h,{type:T.HalfFloatType,samples:4}); const c0=R.getClearColor(new T.Color()),a0=R.getClearAlpha(),tm=R.toneMapping; R.setMRT(null); R.toneMapping=T.NoToneMapping; R.setRenderTarget(rt); R.setClearColor(0,0); cam.layers.mask=g.ctx.camera.layers.mask; cam.updateMatrixWorld(); R.render(g.ctx.scene,cam); const px=await R.readRenderTargetPixelsAsync(rt,0,0,w,h); R.setRenderTarget(null); R.setClearColor(c0,a0); R.toneMapping=tm; back?.(); for(const m of off)m.visible=true; rt.dispose();
 const c=document.createElement('canvas'); c.width=w;c.height=h; const x=c.getContext('2d'),d=x.createImageData(w,h),f=T.DataUtils.fromHalfFloat, s=px.length/(w*h*4); for(let y=0;y<h;y++)for(let i=0;i<w;i++){const a=(y*w+i)*4,b=((h-1-y)*w+i)*4; const al=f(px[a+3]); for(let k=0;k<3;k++){let v=f(px[a+k])*EXP; v=(v*(2.51*v+.03))/(v*(2.43*v+.59)+.14); d.data[b+k]=255*Math.pow(Math.min(1,v),1/2.2);} d.data[b+3]=255*Math.min(1,al);} x.putImageData(d,0,0); out[name]=c.toDataURL('image/png'); };
let EXP=0.9;
const fit=(box,dir,w,h,fov=12,pad=1.12,up=[0,1,0])=>{ const c=box.getCenter(new T.Vector3()),cam=new T.PerspectiveCamera(fov,w/h,.05,60),d=new T.Vector3(...dir).normalize(); cam.up.set(...up); cam.position.copy(c).addScaledVector(d,5); cam.lookAt(c); cam.updateMatrixWorld(); let mx=0; for(let i=0;i<8;i++){const p=new T.Vector3(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z).applyMatrix4(cam.matrixWorldInverse); mx=Math.max(mx,Math.abs(p.y),Math.abs(p.x)*h/w);} cam.position.copy(c).addScaledVector(d,mx*pad/Math.tan(fov/2*Math.PI/180)); cam.updateProjectionMatrix(); return cam; };
for(const kind of ['murmillo','thraex','secutor','retiarius']){
 S.shots.man={ at:[-35.2,1], dir:90, men:[[kind,0,0,34,'show',[2,1.6,2.2]]], cam:[0,1.42,3,0,32], cx:0.5, push:0, light:1, lamps:[[1.6,2.6,1.6,34,[1,.93,.82],9],[-1.6,2.1,-1,16,[1,.8,.6],5],[-1.4,1.4,2,5,[1,.8,.6],6]], wall:{kind:'title',at:[0,-2],turn:0} };
 W.scene('place',{i:8},.05); W.scene('title',{look:'man'},2); await g.render(1); await g.render(1);
 const hero=S.men[0].hero, man=S.men[0].man; const n=S.now.to, P=(x,y,z)=>{const q=n(x,z);return new T.Vector3(q[0],S.now.floor+y,q[1]);};
 // the man was given back: put him in the picture's pose for one draw
 const go=async(name,w,h,from,to,fov,only)=>{const cam=new T.PerspectiveCamera(fov,w/h,.05,60);cam.position.copy(P(...from));cam.lookAt(P(...to)); await take(name,w,h,cam,only,hero);};
 const hd=hero.nodes.helmet?new T.Box3().setFromObject(hero.b.B.head):null; const hc=hero.b.B.head.getWorldPosition(new T.Vector3());
 const inv=(v)=>{const o=P(0,0,0),r=P(1,0,0).sub(o),f=P(0,0,1).sub(o),q=v.clone().sub(o);return [q.dot(r),q.y,q.dot(f)];}; const H=inv(hc);
 await go(kind+'_bust',480,560,[H[0]+.0,H[1]+.0,H[2]+5],[H[0]-.0,H[1]-.02,H[2]],10.5);
 await go(kind+'_full',420,840,[0,1.05,9],[0,1.02,0],14);
 for(const [k,o] of Object.entries({weapon:hero.hold.weapon?.o,shield:hero.hold.shield?.o,helmet:hero.nodes.helmet,galerus:hero.nodes.galerus,net:hero.nodes.net})){ if(!o) continue; o.updateMatrixWorld(true); const b=new T.Box3().setFromObject(o); if(b.isEmpty()) continue; const d=P(k==='weapon'?0.1:k==='shield'?1.1:-.35,k==='helmet'?.05:.1,1).sub(P(0,0,0)); await take(kind+'_'+k,480,480,fit(b,d.toArray(),1,1),[o],hero); }
}
return out;
