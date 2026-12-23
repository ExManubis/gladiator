// Copies in ordinary memory that the graphics card now has too: about 200 MB of them are emptied once the page is drawn.
// The men of the arena keep theirs (18 MB): src/own/look.js cuts the player's neck out of his skin only when a bout begins. Read from an emptied one, his place became NaN and no bout ever began.
// The stage of the fight does the same with ?tidy (tools/fight/stage.js), for checks that must see what the page sees.
import * as THREE from 'three/webgpu';
import { freePictures } from './assets.js';

export function tidy(renderer, scene, men = []) {
  const known = renderer._attributes, seen = new Set(), all = (g) => [g.index, ...Object.values(g.attributes)]; let n = 0; if (!known?.has) return 0; for (const m of men) m.root.traverse((o) => { if (o.geometry) for (const a of all(o.geometry)) seen.add(a); });
  scene.traverse((o) => { const g = o.geometry; if (!g) return; for (const a of all(g)) { if (!a || seen.has(a) || !a.isBufferAttribute || a.isInstancedBufferAttribute || a.usage !== THREE.StaticDrawUsage || a.array.byteLength < 2e5 || !known.has(a)) continue; seen.add(a); n += a.array.byteLength; a.array = new a.array.constructor(0); } });
  return n + freePictures((t) => renderer._textures?.get(t)?.initialized === true);
}
