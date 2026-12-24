// Example: node tools/studio/trace.mjs attendant referee --json
import {makeHero,ROOT} from '../hero/node_hero.mjs';
const arena=await import(new URL('src/arena_man.js',ROOT));
import {cast,modes,orders,prepare,contactTrace,duration} from './scenes.js';
const args=process.argv.slice(2),who=args.filter(n=>!n.startsWith('--'));
const routes=Object.keys(modes.motion.scenes);
const rows=[];
for(const kind of who.length?who:Object.keys(cast)) {
  if(!Object.hasOwn(cast,kind))throw Error('Unknown character '+kind);
  arena.setSeed(7);
  const {man:m}=await makeHero(kind);
  for(const scene of routes) {
    arena.setSeed(7);
    prepare(m,scene);
    const trace=contactTrace(m);
    for(let i=0;i<duration({mode:'motion'})*60;i++){
      orders(m,scene,i,1.4);
      m.update(1/60);
      trace.add(i+1);
    }
    const row={kind,scene,...trace.summary()};
    if(!Number.isFinite(row.minWidthMM+row.ankleMM+row.driftMM))throw Error('Invalid pose '+kind+' '+scene);
    if(scene==='watch'&&!m.fighter&&row.ankleMM<75)
      throw Error(kind+' closed the stance too far at frame '+row.ankleFrame+' ('+row.ankleMM+' mm)');
    rows.push(row);
  }
}
if(args.includes('--json'))console.log(JSON.stringify(rows));
else console.table(rows.map(({steps,...row})=>row));
