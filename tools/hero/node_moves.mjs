// The clips for node, from the same reader as the page: moves.bin and every file laid beside it (end.bin ...). readClips(folder)
import { existsSync, readFileSync } from 'node:fs'; import { readMoves } from '../../src/hero_moves.js';
const HERO = new URL('../../assets/hero/', import.meta.url).pathname;
export const readClips = (dir = HERO) => readMoves(async (n) => { const f = `${dir}${n}`; if (!existsSync(f)) return null; const b = readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
