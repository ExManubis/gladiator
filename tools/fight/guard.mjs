// Watches the blows of a bout for feel_check.mjs and bout_check.mjs: every stop belongs to one drive, and what is told comes in an order that makes sense.
//   const g = guard(fighters, { tell(what, who) {} }); g.event(kind, who, data) for every event; g.stop(sort, seconds, by) for every stop of feel.js.   g.wrong {fault: times}, g.n counts
const unit = (v) => Math.abs(Math.hypot(...v) - 1) < 0.02;
export function guard(f, { tell = null } = {}) {
  const B = f.map(() => null), wrong = {}, n = { blows: 0, cuts: 0, flowed: 0, met: 0, same: 0, through: 0, hooked: 0, stops: 0, riposte: 0, feint: 0, flow: 0 }, bad = (w, i) => { wrong[w] = (wrong[w] ?? 0) + 1; tell?.(w, i); };
  const stop = (sort, T, by) => { const b = by && B[by.i]; n.stops++; if (T < 0.0299 || T > 0.0951) bad(`stop of ${T.toFixed(3)} s`, by?.i ?? 0); if (!b) return bad(`stop (${sort}) without a blow`, by?.i ?? 0); if (++b.stops > 1) bad('second stop for one blow', by.i); };
  function event(kind, who, d) {
    d ??= {}; const i = f.indexOf(who), j = d.by ? f.indexOf(d.by) : 1 - i, b = B[j];
    if (kind === 'drive') { n.blows++; if (/^cut/.test(d.line)) n.cuts++; if ((d.flow ?? 0) > 1) n.flowed++; B[i] = { stops: 0, met: 0, line: d.line, praised: 0 }; return; }
    if (kind === 'miss') { if (!B[i]) bad('miss before the drive', i); else if (B[i].met) bad('missed and met', i); else B[i].missed = true; return; }
    if (kind === 'fine') { n[d.what]++; if (!B[i]?.met) bad('praise before the hit', i); else if (++B[i].praised > 1) bad('praised twice', i); return; }
    if (kind === 'through') { n.through++; if (!b?.met) bad('through before the hit', j); if (!d.dir || !unit(d.dir)) bad('through without dir', j); return; }
    if (!/^(block|parry|armour|wound|shove|hooked)$/.test(kind)) return; if (!b) return bad('contact before the drive', j);
    n.met++; if (kind === 'hooked') n.hooked++; if (b.missed) bad('met after a miss', j); if (b.over) bad(`${kind} after the blow was stopped`, j); if (d.same) { n.same++; if (!b.met) bad('same without a first', j); if (b.met > 3) bad('more than three parts', j); } else if (b.met) bad('two first contacts of one blow', j); b.met++;
    if (/block|parry|shove|hooked/.test(kind)) b.over = true; if (/block|parry|armour|wound/.test(kind)) for (const k of ['dir', 'axis']) if (d[k] && !unit(d[k])) bad(`${k} is no unit`, j); if (/armour|wound/.test(kind) && d.cut && ![d.len, d.depth, d.speed].every(Number.isFinite)) bad('no len, depth or speed', j);
  }
  return { n, wrong, event, stop };
}
