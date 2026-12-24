// Face, eyes and breath read the pose after collision and stance have been solved.
// The pose stays in charge of line of sight. A blink takes longer to open than
// to close. Let the brow lead the jaw when he braces, and let go more slowly.
const unit = x => Math.max(0, Math.min(1,x));
const ease = x => { x=unit(x); return x*x*(3-2*x); };
const pulse = (t, peak, end) => ease(t/peak)*ease((end-t)/(end-peak));
const follow = (x, target, dt, attack, decay) =>
  x + (target-x)*(1-Math.exp(-dt*(target>x ? attack : decay)));

export class Expression {
  constructor(index, kind) {
    this.phase = 2.4 * index + (kind==='referee' ? 1.7 : kind.length);
    this.convergence = .014;
    this.next = 1 + Math.random()*3;
    this.lid = this.work = this.jaw = this.notice = this.wince = 0;
  }
  draw(hero, dt, t, flinch, horn) {
    const {man:m,b,boutPose:pose} = hero;
    const a = m.act, h = pose?.hit, ref = m.kind==='referee';
    const live = pose?.dead ? 0 : 1-m.lifeless();
    const strain = m.fighter ? unit((m.fatigue-.35)/.65) : 0;
    const drive = a?.hit ? pulse(m.t-a.hit+.25,.22,.46) : 0;
    const impact = h && (h.kind==='wound'||h.kind==='armour'||h.kind==='shove') ?
      h.k*pulse(h.t,.115,.56)*(h.kind==='wound'?1:.58) : 0;
    const pain = Math.max(impact,/^(hit|stagger)/.test(a?.name) ? pulse(m.t,.074,.47) : 0);
    const attention = !!m.look || m.wary>0 || pose?.ready>.5;
    const shift = unit(Math.abs(m.turnV)*.35+Math.abs(m.eyes[0])*.65);
    const signal = ref && /\/(signal|show|point|stepIn|part|holdBack|resume)$/.test(m.now?.name);
    const speed = unit(m.speedNow/1.65);
    const intent = m.fighter ? Math.max(drive, m.bladeWard ? .64 : 0, a ? .38 : 0, strain*.42)
      : Math.max(signal ? .68 : 0, m.busy ? .19 : 0, speed*.27);
    const cue = m.ceremony;
    this.work = follow(this.work, Math.max(intent,cue?.effort ?? 0), dt, 20, 6);
    this.notice = follow(this.notice, Math.max(attention ? .68 : 0,shift), dt, 9, 3);
    this.wince = follow(this.wince, unit(pain), dt, 36, 7);
    const effort=this.work, focus=this.notice, hurt=this.wince;
    // Use the same breathing phase as the chest and clavicles in HeroMan.
    const air = Math.sin(m.breath), exhale = .5-.5*Math.cos(m.breath-.18);
    const force = m.fighter ? (.28*drive+.38*hurt+.29*strain*exhale)
      : signal ? .23+.08*Math.sin(m.ct*17) : (.03+.05*speed)*exhale;
    this.jaw = follow(this.jaw, Math.min(.48,force+(cue?.air ?? 0)*(.55+.45*exhale)), dt, 23, 9);
    const lift = .5+.5*Math.sin(this.phase+t*1.52+.45*Math.sin(this.phase+3.1*t));
    // Give a directed blink the whole gesture. Otherwise a random blink
    // can land just after it, or interrupt eye contact as he seats the rim.
    if (cue?.blink>0) {
      this.lid = 0;
      this.next = t+1.65;
    } else if (t>this.next && (this.lid || !cue || cue.effort<.26)) {
      this.lid += dt;
      if (this.lid>.174) {
        this.lid=0;
        this.next=t+1.6+Math.random()*3.8;
      }
    }
    const blink = Math.max(pulse(this.lid,.055,.174),flinch,1-live,cue?.blink ?? 0);
    // A downward glance lowers the upper lid. The blink and squint both
    // displace the lids, so damp the latter near closure.
    // The helmet passes quite close to the bearer's face. Track the
    // distance of the same target as his neck, easing off as he looks up.
    const helper = !m.fighter && cue;
    const target = helper && m.look && m.lookAt;
    const distance = target ? Math.hypot(target[0]-m.head[0],target[1]-m.head[1],target[2]-m.head[2]) : 2;
    const near = helper ? ease((1.32-distance)/.87) : 0;
    this.convergence = follow(this.convergence,.014+.044*near,dt,16,10);
    if (helper) b.look(m.eyes[0],-m.eyes[1],this.convergence);
    const down = unit(-m.eyes[1]*3)*(helper ? .35 : .22)+.055*near;
    const closed = Math.max(blink,down+(1-down)*(cue?.lid ?? 0),.36*hurt);
    b.face({
      blink:.5+.5*closed,
      brow:live*unit(.16*(+ref)+(helper ? .16 : .24)*focus+(helper ? .34 : .51)*effort+.27*hurt),
      up:live*unit(.36*hurt+.15*strain+(.21*shift+.15*lift*(1-effort))*(helper ? .52 : 1)),
      squint:live*(1-closed)*(.025+.05*focus+.12*effort+.17*hurt+(cue?.eyes ?? 0)),
      grit:live*(.10+.15*focus+(helper ? .25 : .46)*effort+.12*hurt)*(1-this.jaw),
      snarl:live*(.25*drive+.4*hurt+.08*strain),
      shout:horn ? 0 : live*(this.jaw+.085*near*exhale)+.085*(1-live)
    });
    if (b.inhale) b.inhale(live*(.5+.5*air)*(.52+.48*strain)*(1-.32*drive));
  }
}
