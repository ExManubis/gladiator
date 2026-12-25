// A detail plate in the common UV island. On the lower face G is
// clipped beard, A is lips. At the brow R and G are two different
// arches. R below and A above soften existing whiskers on m1. B is
// pigmentation throughout (128 leaves the skin tone untouched).
// From the repository root, run node tools/hero/body/portrait_paint.mjs.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const path = fileURLToPath(new URL('../../../assets/hero/portrait.webp',import.meta.url));
const size=1536, mid=1028, left=mid-size/2, bottom=2352;
const map = new Uint8Array(size*size*4);
let seed=1741;
const rnd = () => (seed=seed*16807%2147483647)/2147483647;
const scatter = () => rnd()+rnd()-1;
const bell = x => Math.exp(-x*x);
const sat = x => Math.max(0,Math.min(1,x));
const soft = (a,b,x) => {
  const t = sat((x-a)/(b-a));
  return t*t*(3-2*t);
};
const byte = x => Math.round(255*sat(x));
function mark(x,y,r,channel,amount,feather=.65) {
  x-=left;
  y-=bottom;
  const x1=Math.min(size-1,Math.ceil(x+r+1)), y1=Math.min(size-1,Math.ceil(y+r+1));
  for (let j=Math.max(0,Math.floor(y-r-1));j<=y1;j++) for (let i=Math.max(0,Math.floor(x-r-1));i<=x1;i++) {
    const d = Math.sqrt((i-x)**2+(j-y)**2);
    const w=amount*soft(r+feather,r-feather,d);
    const k=(i+j*size)*4+channel;
    map[k]=channel===2 ? Math.min(255,Math.max(0,map[k]+Math.round(w*255))) : Math.max(map[k],byte(w));
  }
}
function stroke(x,y,dx,dy,kink,r,channel,dye) {
  const n = Math.ceil(Math.hypot(dx,dy)*1.4);
  for (let i=0;i<n;i++) {
    const f=i/n, curl=f*(1-f);
    mark(x+dx*f-dy*curl*kink,y+dy*f+dx*curl*kink,
      r*(1-.88*f*f),channel,dye*(1-.25*f*f));
  }
}

function brow(x,side,high) {
  // Crests follow the different angle of the sockets on each source.
  const t=sat((x-83)/302);
  if (high) {
    const crest = 3624-61*t*t+side*(4-7*t);
    const spread = (23+9*Math.sin(1.33+t*3.1))*soft(71,142,x)*soft(406,268,x);
    return [crest,spread];
  }
  const crest = 3575+38*Math.sin(t*2.83)-28*t**4+side*(1+4*t);
  const spread = (26+12*Math.sin(1.09+t*2.7))*(.36+.64*soft(61,131,x))*soft(406,308,x);
  return [crest,spread];
}

function fadeWhiskers(x,y) {
  // The pencilled moustache in one scan otherwise shows through
  // a clean shave or a change of beard length.
  const ridge=3035+8*bell((x-44)/26)-.364*x-.46*Math.max(x-140,0);
  const stache=soft(247,195,x)*soft(53,19,Math.abs(y-ridge))*soft(2991-.41*x,3008-.41*x,y);
  const chin=bell(x/91)*bell((y-2652)/22);
  return Math.max(stache,chin*.87);
}
function lips(x,y) {
  // The mouth is open in UV space. Upper and lower lip rims lie at
  // separate heights even when the mouth is closed in the game.
  if (x>185||y<2615||y>3040) return 0;
  const t=x/166;
  const lower = 2662+103*t*t+30*t**5;
  const bow = 2994+12*bell((x-38)/19)-76*t*t-59*t**5;
  const wave = 2.7*Math.sin(.11*x)+1.4*Math.cos(x*.21);
  const edge = Math.min(y-lower,bow-y)+wave;
  return soft(-6,13,edge)*soft(168,132,x);
}
function beard(x,y) {
  const jaw=soft(2374,2550,y)*soft(659,495,x);
  const wing=soft(285,473,x)*soft(3210,2970,y);
  const diagonal = 2658+.895*x+13*Math.sin(x*.021);
  const cheek=soft(diagonal+44,diagonal-74,y)*soft(146,239,x)*soft(3270,3110,y);
  const chin=soft(2670,2582,y)*soft(363,145,x);
  const soul=bell(x/56)*bell((y-2630)/32);
  const chinEdge=soft(300,186,x)*soft(2680,2560,y);
  const stache=soft(196,125,x)*soft(3084-.16*x,3042-.24*x,y)*soft(2953-86*(x/158)**2,3010-91*(x/158)**2,y);
  const curl=bell((x-170)/36)*bell((y-2889)/101);
  return sat(jaw*(1.1*cheek+.25*wing+.77*chin+.38*chinEdge+.81*soul+1.23*stache+.48*curl));
}

for (let j=0;j<size;j++) for (let i=0;i<size;i++) {
  const k=(i+j*size)*4, x=Math.abs(i-size/2), y=j+bottom;
  const lip=lips(x,y);
  // One step away from zero alpha keeps colour in the compressed
  // texture even on areas without lip pigment.
  map[k+2]=128;
  map[k+3]=1+Math.round(lip*254);
  if (y>3430&&y<3710&&x>42&&x<445) {
    const side=i>size/2?1:-1;
    const [cy,w]=brow(x,side,false), [other,r]=brow(x,side,true);
    const fade=soft(72,152,x)*soft(394,308,x);
    map[k]=byte(.28*bell((y-cy)/Math.max(1,w*1.03))*fade);
    map[k+1]=byte(.27*bell((y-other)/Math.max(1,r*1.35))*fade);
    const edge=3643-74*Math.max(0,(x-125)/237)**1.62;
    const erase=soft(68,109,x)*soft(388,313,x)*soft(64,27,Math.abs(edge-y));
    map[k+3]=1+Math.round(erase*254);
  }
  if (y<3350) {
    map[k]=byte(fadeWhiskers(x,y));
    map[k+1]=byte(.18*beard(x,y)*(1-lip));
  }
}

for (const side of [-1,1]) {
  // Upright at the bridge, curving tangentially over the ridge and
  // trailing off into individual stray hairs toward the temple.
  for (const high of [false,true]) for (let i=0;i<1640;i++) {
    const t=rnd(),x=(high?94:83)+t*(high?272:292);
    const [y,w]=brow(x,side,high);
    const root=scatter()+.33*scatter();
    if (rnd()>.22+.78*soft(61,134,x)*soft(382,279,x)) continue;
    const shaft=(14+33*rnd())*(.63+.37*Math.sin(Math.PI*t));
    const a=1.48-.94*soft(0,.27,t)-1.12*t*t+scatter()*.43-.29*root-(high ? .19 : 0);
    stroke(mid+side*(x+scatter()*8),y+w*root-7*(1-t),side*shaft*Math.cos(a),
      shaft*Math.sin(a),side*(.4*scatter()+.32),.39+.61*rnd(),high?1:0,.51+.48*rnd());
  }
  // Wisps on the sideburns follow the cheek rather than the brow.
  for (let i=0;i<570;i++) {
    const x=585+35*scatter(),y=3170+385*rnd();
    if (rnd()>soft(3170,3450,y)) continue;
    stroke(mid+side*x,y,side*(3+scatter()*5),-5-14*rnd(),.35*scatter(),.72,1,.28+.44*rnd());
  }
  // Tiny freckles lie in clusters on the cheek, nose, and temples.
  for (let i=0;i<1430;i++) {
    const x=12+522*rnd(), y=2925+880*rnd();
    const weight=.71*bell((y-3190)/76)*bell((x-264)/284)+.31*bell((y-3210)/55)*bell(x/73)
      +.61*bell((y-3573)/192)*bell((x-473)/97)+.23*bell((y-3735)/97);
    if (rnd()>weight) continue;
    const r=.82+3.26*rnd()**3;
    mark(mid+side*x,y,r,2,-.029-.087*rnd(),r*.81);
    if (rnd()<.22) mark(mid+side*(x+4+scatter()*4),y+scatter()*10,r*.5,2,-.06,r*.61);
  }
  for (let i=0;i<38800;i++) {
    const x=rnd()*665, y=2386+937*rnd();
    const mask = beard(x,y)*(1-lips(x,y));
    if (rnd()>=mask) continue;
    const length=1.49+7.82*rnd()**1.64;
    const angle=.51*scatter()+.55*bell((y-3013)/104)*bell((x-107)/124)
      -.47*bell((y-2657)/130)-.37*soft(291,478,x);
    const dye=.44+.53*rnd();
    const x0=mid+side*x;
    mark(x0,y,.82,1,dye*.55,1.3);
    stroke(x0,y,side*length*Math.sin(angle),-length*Math.cos(angle),.13*scatter(),.5+.51*rnd(),1,dye);
  }
  // The folds on the lip run away from the seam. Break up the ridge
  // with short vertical creases and a slightly lighter edge.
  for (let i=0;i<132;i++) {
    const x=150*rnd(), t=x/164, h=rnd()<.42;
    const y=h?2974-84*t*t:2688+90*t*t;
    const q=(h?-1:1)*(.35+.65*rnd()), len=24+33*rnd();
    for(let n=0;n<Math.ceil(len);n++) {
      const px=mid+side*(x+q*(2*Math.sin(.087*n)+.13*n*t)), py=y+q*n;
      const weight=.027*Math.sin(n/len*Math.PI);
      mark(px,py,.68,2,-weight);
      mark(px+side*1.9,py,.5,2,weight*.38);
    }
  }
}

// The first few millimetres of hairs running down from the temple
// are short enough to lie against the skin. Use R outside the brows
// and moustache to carry them, the same way on all three base skins.
for (const side of [-1,1]) {
  const fine = (x,y) => {
    const t=soft(3159,3490,y);
    const mid=584+19*t;
    const spread=24+42*t;
    return soft(3158,3492,y)*soft(3654,3537,y)*
      soft(1.13,.37,Math.abs((x-mid)/spread))*(.48+.52*t);
  };
  for (let y=3154; y<3661; y++) for (let x=501; x<710; x++) {
    const k=(size/2+side*x+(y-bottom)*size)*4;
    map[k]=byte(fine(x,y)*.52);
  }
  for (let i=0; i<11460; i++) {
    const x=511+188*rnd(), y=3181+471*rnd();
    if (rnd()>fine(x,y)) continue;
    const length=3.1+15*rnd()**1.4;
    const bend=-.47-.16*soft(3370,3541,y)+scatter()*.43;
    stroke(mid+side*x,y,side*length*Math.sin(bend),-length*Math.cos(bend),
      side*(.32+.54*scatter()),.68+.46*rnd(),0,.55+.44*rnd());
  }
}

execFileSync('convert',['-size',size+'x'+size,'-depth','8','rgba:-',
  '-define','webp:lossless=true','-define','webp:method=5',path],{input:map});
