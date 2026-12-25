// Three independent hair patterns in RGB, projected onto the front of
// the ribcage in rest space. Each channel covers 400 x 400 mm.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const path = fileURLToPath(new URL('../../../assets/hero/torso.webp',import.meta.url));
const size=1024, map=new Uint8Array(size*size*3);
let seed=6743;
const random=()=> (seed=seed*16807%2147483647)/2147483647;
const bell=x=>Math.exp(-x*x);
for (let c=0;c<3;c++) {
  for (let i=0;i<19000;i++) {
    const x=random()*326-163, y=random()*365-104, u=Math.abs(x);
    const breast=bell((y-153+.20*u)/53)*bell(u/101);
    const centre=bell(x/(18+8*c))*bell((y-114)/88);
    const trail=bell((x-3*Math.sin(y*.08))/15)*bell((y+54)/76);
    if(random()>breast*[.37,.68,.94][c]+centre*.72+trail*.65)continue;
    const length=4+random()*10, curl=(random()-.5)*3.3;
    const angle=Math.tanh(x/30)*(.4+.9*bell((y-140)/42))+
      .35*Math.sin(x*.13+y*.084)+(random()-.5)*1.8;
    let a=(x+200)*size/400, b=(280-y)*size/400;
    const alpha=60+random()*160;
    for(let j=0;j<length*3;j++) {
      const t=j/(length*3), dir=angle+curl*t;
      a+=.85*Math.sin(dir);
      b+=.85*Math.cos(dir);
      for(let dx=0;dx<2;dx++)for(let dy=0;dy<2;dy++) {
        const X=Math.floor(a)+dx,Y=Math.floor(b)+dy;
        const k=(Y*size+X)*3+c;
        map[k]=Math.max(map[k],alpha*(1-t*t)*(1-Math.abs(X-a))*(1-Math.abs(Y-b)));
      }
    }
  }
}
execFileSync('convert',['-size',size+'x'+size,'-depth','8','rgb:-','-define','webp:lossless=true',path],{input:map});
