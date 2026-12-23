// The clips for node, from the same reader as the page: moves.bin and every file laid beside it (end.bin ...). readClips(folder). CUTS=path without its ending: another pack in place of cuts; CUTS=none leaves it out
import { existsSync, readFileSync } from 'node:fs'; import { readMoves } from '../../src/hero_moves.js';
const HERO = new URL('../../assets/hero/', import.meta.url).pathname;
export const readClips = (dir = HERO) => readMoves(async (n) => { const f = n.startsWith('cuts.') && process.env.CUTS ? `${process.env.CUTS}.${n.slice(5)}` : `${dir}${n}`; if (!existsSync(f)) return null; const b = readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
