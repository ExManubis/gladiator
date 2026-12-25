// Short beard detail under the separate locks. Draw in the same UVs as
// portrait_paint.mjs. R is coverage, G follows the silver in each tuft,
// B is relief. Fully opaque so the mips keep thin pale strands.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const path=fileURLToPath(new URL('../../../assets/hero/whiskers.webp',import.meta.url));
const width=1280,height=1024, map=new Uint8Array(width*height*3);
let seed=433;
const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const scatter=()=>rnd()+rnd()-1;
const sat=x=>Math.max(0,Math.min(1,x));
const bell=x=>Math.exp(-x*x);
const soft=(a,b,x)=>{
  const t=sat((x-a)/(b-a));
  return t*t*(3-2*t);
};
const byte=x=>Math.round(sat(x)*255);
const amount=(x,y)=>{
  const curve=348+Math.min(x,503)*.87+19*Math.sin(x*.021);
  const cheek=soft(curve+64,curve-56,y)*soft(124,198,x);
  const chin=soft(331,262,y)*soft(239,162,x);
  const lip=bell(x/52)*bell((y-272)/37);
  const side=soft(402,511,x)*soft(936,829,y);
  const point=56+.00106*x*x;
  const jaw=soft(point,point+112,y)*soft(614,528,x);
  const stache=soft(238,154,x)*soft(752-.16*x,696-.27*x,y)*soft(608-80*(x/155)**2,657-68*(x/155)**2,y);
  const corner=bell((x-177)/36)*bell((y-552)/114);
  return sat(jaw*(cheek+.95*chin+.42*lip+side+stache+.71*corner));
};
for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
  const k=(y*width+x)*3;
  const w=amount(Math.abs(x-width/2),y);
  map[k]=byte(w*.64);
  map[k+1]=byte(.21*w);
  map[k+2]=128;
}
function comb(x,y,r,fade,grey,h) {
  const i0=Math.max(0,Math.floor(x-r-1)), j0=Math.max(0,Math.floor(y-r-1));
  const i1=Math.min(width-1,Math.ceil(x+r+1)), j1=Math.min(height-1,Math.ceil(y+r+1));
  for (let j=j0;j<=j1;j++) for(let i=i0;i<=i1;i++) {
    const d=Math.sqrt((i-x)**2+(j-y)**2);
    const w=fade*soft(r+.66,r-.66,d);
    const k=(i+j*width)*3;
    map[k]=Math.max(map[k],byte(w));
    map[k+1]=byte((1-w)*map[k+1]/255+w*grey);
    map[k+2]=byte((1-w)*map[k+2]/255+w*h);
  }
}
for(const side of [-1,1]) for(let i=0;i<22881;i++) {
  const x=rnd()*621, y=62+rnd()*935;
  const q=amount(x,y);
  if(rnd()>q) continue;
  const curl=.44*Math.cos(x*.113+y*.037)+.17*scatter();
  const upper=bell((y-622)/113)*bell((x-98)/174);
  const walk=soft(255,513,x);
  const steel=.15+.61*bell(x/171)*soft(524,298,y)+.19*walk+.22*scatter()+.083*curl;
  const grey=rnd()<steel ? .55+.38*rnd() : .28*rnd();
  const angle=.15+.68*upper+.67*walk-.37*bell((y-242)/98)+curl+.43*scatter();
  const length=(8+22*rnd()**1.4)*(.46+.54*q), radius=.51+.64*rnd();
  const dye=.79+.21*rnd();
  const dx=side*Math.sin(angle)*length, dy=-Math.cos(angle)*length;
  const bend=side*(.35*scatter()+.27*Math.sin(y*.071));
  const n=Math.ceil(length*.78);
  for(let j=0;j<=n;j++) {
    const t=j/n, wave=t*(1-t)*bend;
    const px=width/2+side*x+dx*t-dy*wave, py=y+dy*t+dx*wave;
    comb(px,py,radius*(1-.82*t*t),dye*(1-.32*t*t),grey*(.46+.58*t),.25+.71*Math.sin(t*2.7));
  }
}
execFileSync('convert',['-size',width+'x'+height,'-depth','8','rgb:-',
  '-sampling-factor','4:4:4','-quality','94',path],{input:map});
