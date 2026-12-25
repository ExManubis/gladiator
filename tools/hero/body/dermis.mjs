// A repeatable 164 mm patch. RG = micro slopes, B = pigment absorption,
// A = rounded sweat beads. Bake before shipping so the mips filter all
// four signals together without evaluating noise per light or per frame.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const n=768, height=new Float32Array(n*n), ink=height.slice(), beads=height.slice();
let seed=731;
const rnd=()=> (seed=seed*16807%2147483647)/2147483647;
const at=(x,y)=>((y+n)%n)*n+(x+n)%n;
function dab(x,y,r,stretch,angle,depth,pigment,water=0) {
  const c=Math.cos(angle), s=Math.sin(angle), w=Math.ceil(r*stretch*1.6);
  for(let j=Math.floor(y)-w;j<=y+w;j++) for(let i=Math.floor(x)-w;i<=x+w;i++){
    const a=i-x,b=j-y,d=(((a*c+b*s)/stretch)**2+(b*c-a*s)**2)/(r*r);
    if(d>2.56) continue;
    const k=at(i,j), f=Math.exp(-2*d);
    height[k]+=depth*(f-.14*Math.exp(-7*(d-.86)**2));
    ink[k]+=pigment*f;
    if(water) beads[k]=Math.max(beads[k],water*Math.sqrt(Math.max(0,1-d)));
  }
}
// Pores and raised rims, with occasional pigmented follicles.
for(let i=0;i<23000;i++){
  const x=rnd()*n,y=rnd()*n,r=.58+rnd()**2*1.28;
  dab(x,y,r,1+rnd()*.6,Math.sin(x*.024)+rnd(),-.11-rnd()*.36,.07+rnd()*.24);
  if(rnd()<.062) dab(x,y,r*1.6,1.18,0,.135,.26+rnd()*.35);
}
// Small sun spots with broken, fading edges.
for(let i=0;i<185;i++){
  const x=rnd()*n,y=rnd()*n,r=1.2+rnd()**3*5.7;
  for(let j=0;j<5;j++)
    dab(x+(rnd()-.5)*r,y+(rnd()-.5)*r,r*.75,1.22,rnd()*3,0,.035+rnd()*.18);
}
for(let i=0;i<430;i++){
  const x=rnd()*n,y=rnd()*n,r=1.2+rnd()**4*5.6;
  dab(x,y,r,1+rnd()*.62,1.57+(rnd()-.5)*.8,0,0,.48+.52*rnd());
}
const pixels=new Uint8ClampedArray(n*n*4);
for(let y=0;y<n;y++) for(let x=0;x<n;x++){
  const k=at(x,y);
  pixels[4*k]=128+114*(height[at(x-1,y)]-height[at(x+1,y)]);
  pixels[4*k+1]=128+114*(height[at(x,y+1)]-height[at(x,y-1)]);
  pixels[4*k+2]=255*ink[k];
  pixels[4*k+3]=1+254*beads[k]; // retain RGB even outside beads
}
const path=fileURLToPath(new URL('../../../assets/hero/dermis.webp',import.meta.url));
execFileSync('convert',['-size',n+'x'+n,'-depth','8','rgba:-','-define','webp:lossless=true',path],{input:pixels});
