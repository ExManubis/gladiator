// Directions in the defender's frame. Positive x is his left, y is up,
// and a positive depth drives him backwards. The clip still owns the
// step and the rig solves both planted feet after these offsets.
const clamp = (x,lo=0,hi=1) => Math.min(hi,Math.max(lo,x));
function pulse(t, peak, end) {
  const x = t < peak ? t/peak : (end-t)/(end-peak);
  const u = clamp(x);
  return u*u*(3-2*u);
}

export function reaction(m, event, hit, direction) {
  const part = hit.what, head = /^(head|neck)$/.test(part);
  const leg = /^(thigh|shin)/.test(part), arm = /^(arm|hand)/.test(part);
  const belly = part==='belly', guard = event==='block' || event==='parry';
  const side = /L$/.test(part) ? 1 : -1;
  const c = Math.cos(m.yaw), s = Math.sin(m.yaw);
  const length = Math.hypot(...direction) || 1;
  const x = (direction[0]*c-direction[2]*s)/length;
  const y = direction[1]/length;
  const depth = clamp(-(direction[0]*s+direction[2]*c)/length);
  // A point off the centre line turns the near shoulder back.
  const lever = hit.at && m.chest ? clamp(((hit.at[0]-m.chest[0])*c-(hit.at[2]-m.chest[2])*s)/.26,-1,1) : 0;
  const resistance = event==='parry' ? .26 : guard ? .67 : event==='armour' ? (hit.crack ? .97 : .62)
    : hit.cut==='graze' ? .32 : .76+.31*clamp((hit.wound ?? 0)/26);
  const force = clamp((hit.k ?? 1)*Math.sqrt(clamp(hit.power ?? 1,.15,1))*resistance*(hit.knock ? .66 : 1),.12,1.35);
  const time = .82+.21*force+(leg ? .08 : 0);
  const out = new Float32Array(27);
  // Carry the current displacement into a second hit without adding
  // unbounded rotations or losing the first hit in a single frame.
  const previous = m.reaction?.out.slice();
  return {
    out, age:0,
    step(dt) {
      this.age += dt;
      const t = this.age/time;
      if (t>=.51) return null;
      const strike = force*pulse(t,.068,.25);
      const turn = force*pulse(t,.142,.405);
      const settle = force*pulse(t,.205,.51);
      const brace = force*pulse(t,.077,.32);
      out.fill(0);
      out[0] = (.038*x+(leg ? .042*side : 0))*settle;
      out[1] = -((leg ? .092 : belly ? .046 : .012)+.042*Math.max(0,-y))*settle;
      out[2] = -.057*depth*settle;
      out[4] = 4*x*settle;
      out[5] = leg ? -6*side*brace : 0;
      out[6] = ((belly ? 16 : leg ? 7 : -8*depth)-9*y)*turn;
      out[7] = (12*x+depth*(arm ? 11*side : 9*lever))*turn;
      out[8] = -8*x*turn+(leg ? 6*side*settle : 0);
      // The face turns first on a helmet hit and trails a body blow.
      out[9] = head ? (17*y+10*depth)*strike : (belly ? -8 : 4*y+3*depth)*settle;
      out[10] = x*(head ? 21*strike : 7*settle);
      if (arm || guard) {
        const left = guard || side>0, i = left ? 21 : 12;
        const give = (guard ? .73 : 1)*brace;
        out[i] = (left ? .14 : -.23)*x*give;
        out[i+1] = (.18*y-(guard ? .035 : .105))*give;
        out[i+2] = -(.055+.115*depth)*give;
        out[i+3] = 13*x*strike;
        out[i+4] = 11*y*strike;
      }
      if (previous && t<.1) {
        const fade = 1-t/.1;
        for (let i=0;i<out.length;i++) out[i] = fade*previous[i]+(1-fade)*out[i];
      }
      return out;
    }
  };
}
