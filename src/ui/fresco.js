// Static line drawings for the title. No text is included in the SVGs.
const shapes={
career:'M4 4h16l-1 6q-1 4-7 6-6-2-7-6z M5 6H1q0 6 6 6m12-6h4q0 6-6 6m-5 4v4m-5 1h10M8 7h8',
fight:'M3 2l5 2 11 12-3 3L4 7zM14 20l6-6m-3 4 5 4M14 8l3-4 5-2-2 5-4 4M9 14l-2 4-2-2 2-3m-4 1 7 6m-4-3-4 5',
school:'M4 4q8-4 16 0v7q0 6-8 11-8-5-8-11zM12 2v20M5 8h14M8 4v10l4 4 4-4V4',
walk:'M2 21V8L22 3v18zM2 14l20-3M5 20v-3a1 1 0 012 0v3m3 0v-4a1 1 0 013 0v4m3 0v-5a1 1 0 013 0v5M5 10v2m6-4v3m6-5v4',
settings:'M10 2h4l.6 3 2 .9 2.8-1.6 2 3.4-2.2 2.1v4.4l2.2 2.1-2 3.4-2.8-1.6-2 .9-.6 3h-4l-.6-3-2-.9-2.8 1.6-2-3.4 2.2-2.1V9.8L2.6 7.7l2-3.4 2.8 1.6 2-.9zM16 12a4 4 0 11-8 0 4 4 0 018 0',
know:'M4 3h14q4 0 3 5h-4M4 3q3 0 3 3v12q0 4-3 3t-2-4h14q-1 4 2 4H4m14 0q3 0 2-4V8M10 9h6m-6 4h5',
};
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+shapes[k]+'"/></svg>'
let branch='<path d="M58 67Q18 59 17 20" fill="none" stroke="currentColor" stroke-width="1.6"/>'
for(let i=0;i<8;i++){let a=i*.185;branch+='<g transform="translate('+(17+46*(1-Math.cos(a)))+' '+(24+42*Math.sin(a))+') rotate('+(-i*10)+')"><path d="M0 0Q-10-4-10-13Q0-8 0 0M1 0Q0-9 8-13Q9-6 1 0"/></g>'}
const sword='<g transform="rotate(42 60 36)"><path d="M60 1l4 10v34h-8V11zM49 46h22v4H49zM58 50h4v11h-4z"/><circle cx="60" cy="63" r="3.5"/></g>'
const crest='<svg class="crest" viewBox="0 0 120 74" fill="currentColor">'+branch+sword+'<g transform="translate(120 0) scale(-1 1)">'+branch+sword+'</g></svg>'

export function paintTitle(intro, list) {
  const signs = ['career', 'fight', 'school', 'walk', 'walk', 'settings', 'know'];
  Array.from(list.children).forEach((item, i) => item.insertAdjacentHTML('afterbegin', icon(signs[i])));
  intro.insertAdjacentHTML('afterbegin', crest);
  intro.querySelector('.crest').setAttribute('aria-hidden', 'true');
  const dust = document.createElement('div');
  dust.className = 'dust';
  dust.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 48; i++) {
    const mote = document.createElement('i');
    mote.style.left = Math.random() * 100 + '%';
    mote.style.top = Math.random() * 115 + '%';
    mote.style.animationDelay = -Math.random() * 11 + 's';
    dust.append(mote);
  }
  intro.append(dust);
}
