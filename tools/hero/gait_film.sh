#!/bin/sh
# Films one man walking up to a still opponent and back again, from the side, once the bout has begun. First: PORT=5240 node tools/serve.js
# tools/hero/gait_film.sh out-dir [kind]     W, H, COLS, PORT as in tools/fight/film.mjs. About two minutes without a graphics card
export EVAL="(()=>{const s=window.colosseum.film,b=s.begin,g=window.colosseum,look=g.onlooker;s.begin=(o)=>{b(o);for(let i=0;i<3000&&g.ctx.fight.bout.state!=='fight';i++)s.go(1/30,true);const f=g.ctx.fight,A=f.me.man,B=f.foe.man,y=Math.atan2(B.x-A.x,B.z-A.z);B.place(A.x+Math.sin(y)*4.2,A.z+Math.cos(y)*4.2,y+Math.PI);};g.onlooker=(on)=>look(on,{near:4.2});return 'ready to walk'})()"
cd "$(dirname "$0")/../.." && W=${W:-360} H=${H:-270} COLS=${COLS:-7} exec node tools/fight/film.mjs "$1" "walk=${2:-murmillo}; foe still; at 0 down KeyW; at 1.3 up KeyW; at 1.3 down KeyS; from 0.1 to 2.3 every 0.16; nofp; side"
