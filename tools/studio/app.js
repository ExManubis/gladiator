import {cast,modes,keys,fighters,scripts} from './scenes.js';
const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search);
$('joints').checked=query.has('joints');
const pick=(all,v)=>Object.hasOwn(all,v)?v:Object.keys(all)[0];
const entries=(el,dict,value)=>{
  el.replaceChildren(...Object.entries(dict).map(([v,s])=>new Option(s,v)));
  el.value=pick(dict,value);
};
const human=s=>s.split('/').pop().replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase());
const views={
  motion:{full:'Full body',feet:'Foot placement',chest:'Torso and hands',face:'Face'},
  model:{full:'Full body',face:'Face',chest:'Torso and hands',feet:'Foot placement'},
  combat:{side:'Ringside',eyes:'First person'},
  entrance:{pov:'First person',gate:'Gate detail',helper:'Attendant at work'},
};
const ranges={pace:' m/s',angle:'°',rise:' m',zoom:'×',light:'°',exposure:'×'};
const revision=await fetch('/revision.json').then(r=>r.json());
$('rev').textContent=revision.sha;
$('compare').title='Compare with '+revision.sha+(revision.shared?' using the same assets':'');
let mode=pick(modes,query.get('mode')), compare=query.has('compare'),generation=0;
let panes=[],total=360,current=0,desired=0,playing=false,recording=false,ready=false;
let last=0,residue=0,pending=false,dirty=false,history=[],events=[];
let initial=Math.min(2400,Math.max(0,Number(query.get('f'))||0));
const held=new Set();
try {
  const data=JSON.parse(query.get('take')||localStorage.getItem('gladiatores.take')||'[]');
  if(Array.isArray(data))events=data.filter(v=>Array.isArray(v)&&v.length===3&&Number.isInteger(v[0])&&v[0]>=0&&v[0]<=600&&Object.hasOwn(keys,v[1])&&[0,1].includes(v[2])).slice(0,600).sort((a,b)=>a[0]-b[0]);
} catch { $('note').textContent='The saved take could not be read.'; }
const note=s=>{$('note').textContent=s;};
const settings=()=>({
  mode,scene:$('scene').value,who:$('who').value,view:$('view').value,seed:7,events,
  angle:+$('angle').value,rise:+$('rise').value,zoom:+$('zoom').value,light:+$('light').value*Math.PI/180,
  pace:+$('pace').value,exposure:+$('exposure').value,grid:$('grid').checked,unmask:$('unmask').checked,
});
function sceneURL(){
  const o=settings(),url=new URL(location.href);
  url.search='';
  for(const key of ['mode','scene','who','view'])url.searchParams.set(key,o[key]);
  for(const id in ranges)url.searchParams.set(id,$(id).value);
  if($('joints').checked)url.searchParams.set('joints','1');
  if(compare)url.searchParams.set('compare','1');
  if(o.unmask)url.searchParams.set('unmask','1');
  if(!o.grid)url.searchParams.set('grid','0');
  if(o.scene==='custom')url.searchParams.set('take',JSON.stringify(events));
  url.searchParams.set('f',current);
  return url.href;
}
function labels(){
  for(const [id,suffix] of Object.entries(ranges))$(id+'Out').textContent=$(id).value+suffix;
  const {scene,who,view}=settings();
  const single=mode==='motion'||mode==='model';
  $('paceRow').hidden=mode!=='motion'||scene==='rest';
  $('orbit').hidden=mode==='entrance'||view==='eyes';
  const bones=$('joints').checked;
  $('lightRow').hidden=!single;
  $('light').closest('label').hidden=bones;
  $('exposureRow').hidden=bones||mode==='combat';
  $('helmetRow').hidden=bones||['referee','attendant','retiarius'].includes(who);
  $('recorder').hidden=mode!=='combat';
  $('landings').hidden=$('support').hidden=mode!=='motion';
  $('save').disabled=!events.length||recording;
  $('compare').setAttribute('aria-pressed',compare);
  $('record').setAttribute('aria-pressed',recording);
  $('record').textContent=recording?'■ Stop take':'● Record';
  $('play').textContent=playing?'Pause':'Play';
  $('joints').disabled=recording;
  $('compare').disabled=recording;
  for(const [key] of Object.entries(modes))$(key).setAttribute('aria-pressed',key===mode);
  const list=scene==='custom'?events:scripts[scene]??[];
  $('events').textContent=list.filter(e=>e[2]).map(([t,k])=>(t/60).toFixed(2)+' '+keys[k]).join(' · ');
  for(const id of ['scene','who','play','start','next','prev','frame','record','snap','link','speed','loop'])$(id).disabled=!ready||(recording&&id!=='record');
}
function clock(){
  $('time').textContent=(current/60).toFixed(2)+' / '+(total/60).toFixed(2)+' s · '+current+'f';
  $('frame').value=current;
}
function timeline(){
  $('frame').max=total;
  $('ticks').replaceChildren(...Array.from({length:5},(_,i)=>{
    const t=document.createElement('span');t.textContent=+(total*i/240).toFixed(2)+'s';return t;
  }));
}
function stop(){
  playing=false;
  if(recording){
    for(const key of held)events.push([current,key,0]);
    held.clear();recording=false;
    try{localStorage.setItem('gladiatores.take',JSON.stringify(events));}catch{}
    note('Last take retained in this browser. Save a JSON file or copy its scene link.');
  }
  labels();
}
function fail(err){
  window.studioReady=ready=false;stop();
  $('busy').hidden=false;
  $('busy').textContent=err.message+' · Change workspace or refresh to retry.';
  console.error(err);
}
async function loadPane(id,tag){
  const before=id==='old';
  const base=(before?'/baseline':'')+'/tools/studio/stage.html';
  const iframe=document.createElement('iframe');
  iframe.title=before?'Baseline stage':'Working stage';
  const who=$('who').value;
  const foe={murmillo:'thraex',thraex:'murmillo',secutor:'retiarius',retiarius:'secutor'}[who];
  const params=new URLSearchParams({mode,who,me:who,foe:foe||'thraex',seed:'7',webgl:'1',low:'1',still:'1'});
  if(mode==='combat' && ['secutor','retiarius'].includes(who))params.set('also','secutor,retiarius');
  if($('joints').checked)params.set('joints','1');
  iframe.src=base+'?'+params;
  $(id).append(iframe);
  const start=performance.now();
  while(tag===generation){
    const w=iframe.contentWindow;
    if(w?.failure)throw Error(w.failure);
    if(w?.studio)return w.studio;
    if(performance.now()-start>480000)throw Error('Stage timed out');
    await new Promise(resolve=>setTimeout(resolve,80));
  }
}
function configure(frame){
  const o=settings();
  total=Math.min(...panes.map(p=>p.configure(o)));
  current=desired=Math.min(total,frame);
  history=[];last=0;residue=0;
  $('rate').textContent=$('p95').textContent='—';
  timeline();clock();labels();
}
async function load(frame=0,selected=$('scene').value){
  window.studioReady=ready=false;stop();dirty=false;
  const tag=++generation;
  $('old').hidden=!compare;
  for(const el of document.querySelectorAll('iframe'))el.remove();
  $('busy').textContent='Preparing '+cast[$('who').value]+'…';
  $('busy').hidden=false;
  try {
    const data=await Promise.all((compare?['old','new']:['new']).map(id=>loadPane(id,tag)));
    if(tag!==generation)return;
    panes=data;
    if(mode==='model'){
      const clips=panes.at(-1).clips.filter(c=>panes.every(p=>p.clips.includes(c)));
      const preferred=clips.find(c=>c.endsWith('/guard')||c==='referee/watch'||c==='people/stand');
      entries($('scene'),Object.fromEntries(clips.map(n=>[n,human(n)])),clips.includes(selected)?selected:preferred);
    }
    $('busy').textContent='Fitting the first frame…';
    configure(frame);
    await show(tag);
    if(tag!==generation)return;
    ready=true;$('busy').hidden=true;labels();
    window.studioReady=true;
  }catch(e){if(tag===generation)fail(e);}
}
function switchMode(next,first=false){
  stop();
  mode=next;
  const prev=first?query.get('who'):$('who').value;
  const all=['combat','entrance'].includes(mode)?Object.fromEntries(fighters.map(v=>[v,cast[v]])):cast;
  entries($('who'),all,prev);
  entries($('scene'),modes[mode].scenes,first?query.get('scene'):'');
  entries($('view'),views[mode],first?query.get('view'):'');
  resetCamera();
  if(first){
    for(const key of Object.keys(ranges))if(query.has(key))$(key).value=query.get(key);
    $('unmask').checked=query.has('unmask');$('grid').checked=query.get('grid')!=='0';
  }
  load(first?initial:0,first?query.get('scene'):'');
}
function resetCamera(){
  for(const key of Object.keys(ranges))if(key!=='pace')$(key).value=$(key).defaultValue;
  if(mode==='combat')$('angle').value=0;
  $('unmask').checked=false;$('grid').checked=true;
}
function metrics(stats){
  const {name,speed,feet,hip,combat,draws,triangles}=stats.at(-1);
  $('name').textContent=name;
  const trace=stats.at(-1).contacts;
  if(trace){
    const summary=stats.map((s,i)=>{
      const c=s.contacts;
      const label=compare?(i?'Working · ':'Baseline · '):'';
      return label+'ankles '+(c.ankleMM/10).toFixed(1)+' cm\nTargets '+(c.minWidthMM/10).toFixed(1)+' cm · drift '+c.driftMM+' mm';
    }).join('\n');
    $('distances').textContent=summary;
    $('narrow').onclick=()=>{stop();seek(trace.ankleFrame);};
    const track=$('landings');
    const marks=JSON.stringify(trace.steps);
    if(track.dataset.marks!==marks){
      track.dataset.marks=marks;
      track.replaceChildren(...trace.steps.map(([frame,foot])=>{
        const el=document.createElement('button');
        el.style.left=frame/total*100+'%';el.textContent=foot;
        el.title=(foot==='L'?'Left':'Right')+' foot · frame '+frame;
        el.onclick=()=>{stop();seek(frame);};
        return el;
      }));
    }
  }
  $('info').textContent=combat?combat.state+' · '+combat.thrown+' attacks · '+combat.distance.toFixed(2)+' m':
    mode==='model'?'Clip sample':(speed||0).toFixed(2)+' m/s · hip '+hip.toFixed(2)+' m · '+['air','left','right','both'][+feet[0]+2*feet[1]];
  $('cpu').textContent=stats.at(-1).cpu.toFixed(1);
  $('draw').textContent=$('joints').checked?'Projected joints':draws+' draws · '+Math.round(triangles/1000)+'k triangles';
  const chart=$('history'),ctx=chart.getContext('2d');
  ctx.clearRect(0,0,chart.width,chart.height);
  if(!history.length)return;
  const sorted=[...history].sort((a,b)=>a-b);
  $('rate').textContent=(history.length*1000/history.reduce((a,b)=>a+b,0)).toFixed(1);
  $('p95').textContent=sorted[Math.ceil(sorted.length*.95)-1].toFixed(1);
  for(let i=0;i<history.length;i++){
    const ms=history[i];ctx.fillStyle=ms>34?'#d58161':'#89bcae';
    ctx.fillRect(i*4,76,3,-Math.min(76,ms*1.6));
  }
}
async function show(tag){
  const target=desired, config=settings();
  const results=await Promise.all(panes.map(p=>p.seek(target,config,!ready)));
  if(tag!==generation)return;
  current=target;clock();metrics(results);
}
function seek(to){
  desired=Math.max(0,Math.min(total,to));
  // A new bout in the same stage retains the other pairs and their random
  // stream. Rebuild both stages together when the combat clock goes back.
  if(mode==='combat'&&desired<current){
    const resume=playing;
    load(desired).then(()=>{if(resume&&ready)play();});
    return;
  }
  dirty=true;
}
function play(){
  if(playing)return stop();
  $('play').blur();
  if(current>=total&&mode==='combat'){playing=true;seek(0);return;}
  if(current>=total)seek(0);
  last=0;residue=0;history=[];playing=true;labels();
}
async function update(t){
  if(ready&&!pending&&(playing||dirty)){
    if(playing){
      const interval=last?t-last:0;last=t;
      if(interval>0){history.push(interval);if(history.length>115)history.shift();}
      residue+=Math.min(interval,125)*.06*(recording?1:+$('speed').value);
      const n=Math.floor(residue);residue-=n;
      if(n>0)seek(desired+n);
    }
    if(dirty){
      pending=true;dirty=false;
      const tag=generation;
      try{
        await show(tag);
        if(tag===generation&&current===total&&playing){
          if(!recording&&$('loop').checked)seek(0);else stop();
        }
      }catch(e){if(tag===generation)fail(e);}
      pending=false;
    }
  }
  requestAnimationFrame(update);
}
for(const [id,m] of Object.entries(modes)){
  const b=document.createElement('button');b.textContent=m.label;b.id=id;b.onclick=()=>switchMode(id);$('modes').append(b);
}
$('compare').onclick=()=>{compare=!compare;load(current);};
$('joints').onchange=()=>load(current);
$('who').onchange=()=>load();
$('scene').onchange=()=>{stop();if(mode==='combat')return load(0);configure(0);seek(0);};
$('view').onchange=()=>{labels();dirty=true;};
$('play').onclick=play;
$('start').onclick=()=>{stop();seek(0);};
$('prev').onclick=()=>{stop();seek(current-1);};
$('next').onclick=()=>{stop();seek(current+1);};
$('frame').oninput=e=>{stop();seek(+e.target.value);};
$('reset').onclick=()=>{resetCamera();labels();dirty=true;};
for(const id of [...Object.keys(ranges),'grid','unmask'])$(id).oninput=()=>{
  if(id==='pace'&&ready){stop();configure(current);}
  labels();dirty=true;
};
let drag;
$('stages').onpointerdown=e=>{
  if(!ready||$('orbit').hidden)return;
  drag=[e.clientX,+$('angle').value];$('stages').setPointerCapture(e.pointerId);
};
$('stages').onpointermove=e=>{
  if(!drag)return;
  $('angle').value=((drag[1]+(e.clientX-drag[0])*.48+1980)%360)-180;labels();dirty=true;
};
$('stages').onlostpointercapture=()=>{drag=null;};
$('record').onclick=async()=>{
  if(recording)return stop();
  stop();events=[];$('scene').value='custom';
  await load(0);
  if(!ready||mode!=='combat'||$('scene').value!=='custom')return;
  recording=true;play();
  note('Recording keyboard input. Stop the take to replay it.');
};
function key(e,on){
  if(!ready||e.metaKey||e.ctrlKey||e.altKey||e.repeat)return;
  if(recording&&e.code==='Escape'){e.preventDefault();stop();return;}
  if(recording&&Object.hasOwn(keys,e.code)){
    e.preventDefault();
    if(on===held.has(e.code))return;
    if(on)held.add(e.code);else held.delete(e.code);
    if(events.length>=580){stop();return;}
    events.push([current,e.code,+on]);labels();
  } else if(on&&!recording&& !e.target.matches('input,select')){
    const id={ArrowLeft:'prev',ArrowRight:'next',Space:'play'}[e.code];
    if(id){e.preventDefault();$(id).click();}
  }
}
addEventListener('keydown',e=>key(e,true));addEventListener('keyup',e=>key(e,false));
addEventListener('blur',stop);
addEventListener('resize',()=>{dirty=true;});
function download(href,name){
  const a=document.createElement('a');a.download=name;a.href=href;a.click();
}
$('save').onclick=()=>{
  const text=JSON.stringify({version:1,hz:60,who:$('who').value,events,url:sceneURL()},null,2);
  download('data:application/json;charset=utf-8,'+encodeURIComponent(text),'studio-take.json');
};
$('link').onclick=async()=>{
  const url=sceneURL();window.history.replaceState(null,'',url);
  try{await navigator.clipboard.writeText(url);note('Scene link copied. It opens at this frame.');}
  catch{note('Copy the current address to reopen this frame.');}
};
$('snap').onclick=async()=>{
  stop();
  const w=panes[0].canvas.width,h=panes[0].canvas.height;
  const c=document.createElement('canvas');c.width=w*panes.length;c.height=h+32;
  const ctx=c.getContext('2d');ctx.fillStyle='#15171a';ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle='#ebcc9d';ctx.font='13px monospace';
  for(const [i,p] of panes.entries()){
    await p.seek(current,settings());
    ctx.drawImage(p.canvas,i*w,32);
    ctx.fillText((compare&&!i?revision.sha:'Working')+' · '+$('who').value+' · '+current+'f',i*w+10,21);
  }
  download(c.toDataURL(),'studio-'+mode+'-'+current+'.png');
};
switchMode(mode,true);
requestAnimationFrame(update);
