// Detail for the head island of the skin material. Each setting belongs
// to one sculpt. The clothing and body can still be shared between men.
import { attribute, float, mix, mx_noise_float, smoothstep, texture, vec2, vec3 } from 'three/tsl';

const MELANIN = { m1: [1, 1.2, 1.15], r1: [0.98, 1.4, 1.7], y1: [0.98, 1.44, 1.85] }; // the scans' skins measure too red: brought to the ratios of tanned skin, about 1 : 0.55 : 0.33

// Brow, beard, shade and freckles scale the detail map. Wash controls
// how much of the original painted beard to take off. Finish and shine
// modify the facial oil film independently of sweat elsewhere.
const DETAIL = {
  att0: {brow:.98, beard:.37},
  att:  {brow:1.3, beard:1.56, wash:.33, strand:[.021,.013,.008], jaw:true},
  att2: {brow:.98, beard:.063, shade:.23, flush:.38, wash:.96},
  att3: {brow:1.16, beard:1.05, shade:1.29},
  ref:  {brow:1.37, beard:.953, freckles:1.63, wash:.31, jaw:true},
  ref2: {brow:1.30, beard:.55, freckles:1.46, lip:[1.12,.93,1.028], jaw:true, smooth:true},
  thr:  {brow:1.42, beard:1.37, shade:1.07, flush:.684, wash:.5, jaw:true, smooth:true, finish:.082, shine:.43, lip:[1.12,.835,.953]},
  hop:  {brow:1.33, beard:.33, shade:.55, wash:.87, flush:.42, jaw:true, finish:.12, shine:.53, lip:[1.19,.97,1.11]},
  mur2: {brow:1.75, beard:1.65, shade:1.42, freckles:2.06, wash:.23, flush:.81, jaw:true, strand:[.049,.021,.009], finish:.11, shine:.54, lip:[1.07,.83,.94]},
  sec:  {brow:1.26, beard:1.39, shade:1.32, freckles:1.54, wash:.3, flush:.84, strand:[.017,.012,.008], jaw:true, finish:.087, shine:.49, lip:[1.06,.814,.92]},
  pro:  {brow:1.34, beard:1.35, shade:1.31, freckles:1.63, wash:.66, flush:.64, jaw:true, strand:[.022,.013,.008], finish:.097, shine:.49, lip:[1.12,.84,.96]},
  pro2: {brow:1.55, beard:.74, shade:.51, freckles:.71, wash:.96, flush:.49, jaw:true, strand:[.006,.003,.002], finish:.097, shine:.52, lip:[1.22,.91,1.08]},
  horn: {brow:1.26, beard:1.07, shade:1.01, wash:.75, flush:.61, jaw:true, finish:.075, shine:.49, strand:[.014,.009,.006], lip:[1.14,.91,.958]},
  horn2:{brow:1.04, beard:.33, shade:.59, wash:.79, flush:.39, jaw:true, finish:.055, shine:.43, strand:[.012,.009,.007], lip:[1.16,.96,1.04]},
  tuba: {brow:1.55, beard:.89, shade:.81, wash:.87, flush:.64, jaw:true, finish:.075, shine:.49, strand:[.011,.006,.003], lip:[1.14,.91,.958]},
  mur:  {brow:1.61, beard:1.88, shade:1.63, flush:.38, wash:.48, jaw:true, finish:.086, shine:.47, lip:[1.27,1.04,1.28]},
  ret:  {brow:1.48, beard:1.54, lip:[1.07,.832,.958], jaw:true, smooth:true, finish:.092, shine:.56},
};

// Blend all skin properties together at a receding hairline. The
// underlying scan also encodes the edge in its transmission map.
export function hairline(body,at,fine) {
  if (body!=='pro2' && body!=='pro') return null;
  const p=at.mul(4096).sub(vec2(1028,2352)), x=p.x.abs();
  if (body==='pro') {
    const retreat=x.sub(349).abs().div(164).pow(2).negate().exp().mul(69).add(1517);
    return smoothstep(528,357,x).mul(smoothstep(1360,1469,p.y))
      .mul(smoothstep(retreat.add(48),retreat.sub(51),p.y.add(fine.mul(37))));
  }
  const edge=smoothstep(357,625,x).mul(-195).add(1472);
  return smoothstep(627,513,x).mul(smoothstep(1136,1276,p.y))
    .mul(smoothstep(edge.add(53),edge.sub(35),p.y.add(fine.mul(31))))
    .mul(smoothstep(142,317,x));
}

export function portraitSkin(body,name,bareHead,{c,n,paint,whiskers,at,q,rest,patch,hair,lost,fine,pore,wet,tone}) {
  const high = name==='m1', veteran = body==='ref', net = body==='ret';
  const bearer = body==='att' && name==='r1', porter = body==='att2';
  const detail = DETAIL[body] ?? {brow:name==='r1' ? .78 : .98, beard:.66};
  // The head island is common to the skins. A single UV-aligned plate
  // carries fine hairs and pigment, so they also move with expressions
  // and fade to the correct average through the texture's mip levels.
  const mask = attribute('complexion', 'vec4'), mottled = patch.mul(.5).add(.77);
  const p = at.mul(4096).sub(vec2(1028,2352));
  const x = p.x.abs();
  const layer = texture(paint, p.add(vec2(768,0)).div(1536).clamp());
  const face = smoothstep(143,248,p.y).mul(smoothstep(1514,1441,p.y))
    .mul(smoothstep(714,573,x)).mul(hair.oneMinus());
  const upper = smoothstep(1008,1072,p.y), lower = upper.oneMinus();
  const a = layer.a.sub(1/255).max(0), lip = a.mul(lower);
  let brow = (high ? layer.g : layer.r).mul(upper)
    .mul(smoothstep(495,450,x)).mul(detail.brow).clamp();
  let beard = layer.g.mul(lower).mul(smoothstep(636,564,x)).mul(detail.beard);
  const freckles = layer.b.sub(128/255).mul(face).mul(detail.freckles ?? 1);
  const blood = mask.r.mul(mottled).mul(detail.flush ?? .84);
  const tint = vec3(1).add(vec3(.085,-.055,-.05).mul(blood))
    .sub(vec3(.19,.13,.071).mul(mask.g).mul(detail.shade ?? .78))
    .sub(vec3(.046,.052,.059).mul(mask.b))
    .mul(mask.a.mul(bareHead ? -.53 : -.17).add(1))
    .mul(vec3(2.03,2.52,2.21).mul(freckles).add(1).max(.45));
  const colour = texture(c,at).rgb;
  let relief = texture(n,at).rgb;
  // Suppress the blur of the old painted brow and upper lip before
  // laying new hairs. Recover the local skin tone from above and beside.
  let shaven = colour, openness = q.r;
  if (high || detail.jaw) {
    const throat = smoothstep(288,71,x).mul(smoothstep(-122,7,p.y)).mul(smoothstep(119,52,p.y));
    const flank = lower.mul(.082).mul(p.x.sign());
    const nearby = mix(vec2(0,-.045),vec2(flank,upper.mul(.022)),smoothstep(122,177,p.y));
    const near = texture(c,at.add(nearby)).rgb;
    const dark = smoothstep(.213,.087,colour.r);
    const wash = mix(layer.r,a,upper).mul(face).mul(dark).mul(smoothstep(495,450,x));
    // A hard dark triangle is baked into the neck of the source.
    // Restore the skin below the jaw, retaining some of the fold.
    openness = mix(q.r,float(.80),throat.mul(.75));
    shaven = mix(colour,near.mul(.91),wash.mul(detail.wash ?? .63));
    shaven = mix(shaven,near.mul(.88),throat.mul(.84));
    if (detail.jaw) {
      // The old throat has a triangle of shade which stays as the
      // head turns. Extend the correction up to the underside of the jaw.
      const jaw=smoothstep(265,95,x).mul(smoothstep(-210,-94,p.y)).mul(smoothstep(166,73,p.y));
      const sideSkin=texture(c,at.add(vec2(.074,-.028))).rgb;
      shaven=mix(shaven,sideSkin.mul(.94),jaw.mul(.46));
      openness=mix(openness,float(.83),jaw.mul(.68));
      // Leave the fold in the mesh. The scan has a bright streak
      // along the upper lid from the original capture light.
      const ridge=smoothstep(1110,1186,p.y).mul(smoothstep(1250,1192,p.y))
        .mul(smoothstep(102,146,x)).mul(smoothstep(426,374,x));
      const muted=jaw.mul(.7).add(ridge.mul(.61));
      relief=mix(relief,vec3(.5,.5,1),muted);
      shaven=shaven.mul(ridge.mul(-.17).add(1));
    }
    if (name==='y1' || body==='sec') {
      // The captured skin has a thin strip of ear painted onto the
      // cheek and a black line at the outer corner of each eye.
      const ear=smoothstep(111,38,vec2(x.sub(651),p.y.sub(681).mul(.79)).length());
      const pinna=texture(c,at.add(vec2(p.x.sign().mul(-.028),-.014))).rgb;
      shaven=mix(shaven,pinna,ear.mul(body==='sec' ? .73 : .99));
      openness=mix(openness,float(.82),ear.mul(.88));
      relief=mix(relief,vec3(.5,.5,1),ear.mul(.92));
      const crease=smoothstep(88,16,vec2(x.sub(391),p.y.sub(1096)).length());
      const nearby=texture(c,at.add(vec2(p.x.sign().mul(.01),.032))).rgb;
      shaven=mix(shaven,nearby,crease.mul(.76));
      relief=mix(relief,vec3(.5,.5,1),crease.mul(.91));
      openness=mix(openness,float(.8),crease.mul(.74));
    }
    if (detail.smooth) {
      // The younger men use the same skin, with quieter lines across
      // the forehead and softer creases either side of the mouth.
      const temple=smoothstep(323,406,x).mul(smoothstep(618,552,x))
        .mul(smoothstep(1216,1096,p.y)).mul(smoothstep(872,1005,p.y));
      const forehead=smoothstep(1240,1317,p.y).mul(smoothstep(1511,1440,p.y)).mul(smoothstep(554,421,x));
      const crease=smoothstep(121,175,x).mul(smoothstep(359,244,x))
        .mul(smoothstep(479,623,p.y)).mul(smoothstep(833,706,p.y));
      const lowerEye=smoothstep(166,232,x).mul(smoothstep(356,294,x))
        .mul(smoothstep(804,876,p.y)).mul(smoothstep(986,934,p.y));
      const worry=smoothstep(98,49,x).mul(smoothstep(1120,1219,p.y)).mul(smoothstep(1353,1236,p.y));
      const old=temple.add(forehead).add(crease).add(lowerEye.mul(.55)).add(worry).mul(.87).clamp();
      relief=mix(relief,vec3(.5,.5,1),old);
      const above=texture(c,at.add(vec2(0,.008))).rgb;
      const below=texture(c,at.sub(vec2(.003,.009))).rgb;
      const skin=above.add(below).mul(.5);
      shaven=mix(shaven,skin,old.mul(.58));
      openness=mix(openness,float(.9),old.mul(.46));
      const moustache=smoothstep(159,101,x).mul(smoothstep(636,671,p.y)).mul(smoothstep(753,698,p.y));
      const light=texture(c,at.add(vec2(p.x.sign().mul(.071),0))).rgb;
      shaven=mix(shaven,light,moustache.mul(net || body==='thr' ? .29 : .53));
      const nose=smoothstep(847,883,p.y).mul(smoothstep(1070,941,p.y)).mul(smoothstep(198,117,x));
      const dark=mx_noise_float(rest.mul(400)).mul(.69).add(.44);
      shaven=shaven.mul(vec3(.44,.55,.63).mul(smoothstep(.72,.91,dark)).mul(nose).oneMinus());
      const mark=smoothstep(7,3,p.sub(net ? vec2(-268,812) : body==='thr' ? vec2(314,775) : vec2(-369,820)).length());
      shaven=shaven.mul(mark.mul(-.65).add(1));
      const nostril=smoothstep(14,48,x).mul(smoothstep(142,101,x)).mul(smoothstep(165,22,p.y.sub(744).abs()));
      const red=smoothstep(.153,.019,colour.r);
      const caught=smoothstep(823,763,p.y).mul(smoothstep(682,721,p.y)).mul(nostril).mul(net || body==='thr' ? .12 : 1);
      shaven=shaven.add(vec3(.11,.055,.039).mul(caught).mul(red));
      openness=mix(openness,float(.64),caught.mul(red).mul(.48));
    }
    if (net) {
      // A healed split through the left brow with a shallow trough
      // below the ridge. The hairs part on either side of the seam.
      const rise=p.y.sub(1262);
      const turn=rise.mul(.65).sub(rise.mul(.055).sin().mul(5.3));
      const cut=p.x.sub(286).sub(turn).add(fine.mul(3.11));
      const taper=smoothstep(1206,1252,p.y).mul(smoothstep(1386,1294,p.y));
      const seam=smoothstep(6.1,1.8,cut.abs()).mul(taper);
      const edge=smoothstep(8,1,cut.sub(6.6).abs()).mul(taper);
      brow=brow.mul(smoothstep(5,14,cut.abs()).oneMinus().mul(taper).oneMinus());
      const pale=vec3(.128,.096,.082).mul(seam);
      shaven=shaven.mul(edge.mul(-.29).add(1)).add(pale);
      const old=smoothstep(1312,1370,p.y).mul(smoothstep(1516,1466,p.y))
        .mul(smoothstep(470,316,x));
      const clean=texture(c,at.add(vec2(.001,.019))).rgb;
      shaven=mix(shaven,clean,old.mul(.32));
      const chin=smoothstep(242,101,x).mul(smoothstep(350,98,p.y)).mul(smoothstep(-18,137,p.y));
      const jaw=smoothstep(558,309,x).mul(smoothstep(119,240,x))
        .mul(smoothstep(720,413,p.y)).mul(smoothstep(-88,98,p.y));
      shaven=shaven.mul(chin.mul(-.25).add(jaw.mul(-.12)).add(1));
      const under=smoothstep(435,311,x).mul(smoothstep(146,219,x))
        .mul(smoothstep(1098,992,p.y)).mul(smoothstep(746,867,p.y));
      const noseLift=smoothstep(205,109,x).mul(smoothstep(907,804,p.y))
        .mul(smoothstep(714,784,p.y));
      const clear=texture(c,at.add(vec2(.003,.018))).rgb;
      const smooth=under.mul(.53).add(noseLift.mul(.21));
      shaven=mix(shaven,clear,smooth).mul(under.mul(-.133).add(1));
      relief=mix(relief,vec3(.5,.5,1),smooth);
      const stubble=mask.g.mul(smoothstep(156,296,p.y)).mul(smoothstep(947,626,p.y));
      const nick=smoothstep(8,3,vec2(p.x.add(273),p.y.sub(802)).length());
      shaven=shaven.mul(nick.mul(-.37).add(1));
      shaven=shaven.mul(stubble.mul(-.21).add(1));
      const nostril=smoothstep(33,8,vec2(x.sub(55).add(p.y.sub(761).mul(.29)),p.y.sub(754).mul(.63)).length());
      shaven=shaven.mul(nostril.mul(-.71).add(1));
    }
    if (veteran) {
      // A few patches of age pigment on the cheek and forehead.
      const spot=(u,v,w)=>smoothstep(w,w*.27,p.sub(vec2(u,v)).length());
      const mark=spot(-345,894,10).add(spot(342,852,6.1)).add(spot(439,1033,5))
        .add(spot(153,1394,7)).add(spot(262,1411,4)).add(spot(-204,1387,6));
      const aged=mx_noise_float(rest.mul(236)).mul(.45).add(.73);
      const pink=smoothstep(109,44,x).mul(smoothstep(74,38,p.y.sub(891).abs()));
      const warm=vec3(.065,-.038,-.014).mul(pink);
      shaven=shaven.mul(vec3(.58,.78,.85).mul(mark.mul(aged)).oneMinus().add(warm));
    }
    if (bearer) {
      // The short healed nick catches the light on his right cheek.
      const rise=p.y.sub(758);
      const cut=p.x.add(313).sub(rise.mul(.76)).add(rise.mul(.21).sin());
      const taper=smoothstep(33,7,rise.abs());
      const line=smoothstep(6.4,1.2,cut.abs()).mul(taper);
      const shadow=smoothstep(6,1,cut.sub(6).abs()).mul(taper);
      const tip=smoothstep(135,64,x).mul(smoothstep(106,24,p.y.sub(841).abs()));
      const side=smoothstep(362,294,x).mul(smoothstep(189,243,x))
        .mul(smoothstep(159,44,p.y.sub(766).abs()));
      const warm=vec3(.113,-.063,-.029).mul(tip.add(side.mul(.79)));
      const shade=smoothstep(217,134,x).mul(smoothstep(558,614,p.y))
        .mul(smoothstep(748,652,p.y.add(x.mul(.16))));
      const edge=p.y.sub(715).add(x.mul(.215));
      const lipShade=smoothstep(97,38,edge.abs()).mul(smoothstep(236,156,x));
      const socket=smoothstep(151,96,vec2(x.sub(253),p.y.sub(1039)).length());
      const tone=warm.add(shade.mul(-.22)).sub(lipShade.mul(.29)).add(1)
        .add(socket.mul(.057));
      shaven=shaven.mul(tone).mul(shadow.mul(-.35).add(1)).add(vec3(.12,.10,.08).mul(line));
    }
    if (body==='thr') {
      // An old break leaves a flushed patch across the bridge
      // and the line of a small cut on his right jaw.
      const along=p.x.add(413);
      const h=p.y.sub(488).add(along.mul(.89)).add(fine.mul(3.76)).add(along.mul(.159).sin().mul(2.62));
      const taper=smoothstep(-62,-37,along).mul(smoothstep(82,52,along));
      const scar=smoothstep(11,1,h.abs()).mul(taper);
      const trough=smoothstep(8,2,h.sub(9).abs()).mul(taper);
      const red=smoothstep(89,33,vec2(p.x.add(3),p.y.sub(958).mul(.61)).length());
      const stroke=p.y.sub(966).add(p.x.mul(.33)).add(fine.mul(4.44));
      const mark=smoothstep(7,2,stroke.abs()).mul(smoothstep(52,21,x));
      const flush=vec3(.022,-.079,-.048).mul(red);
      shaven=shaven.mul(flush.add(1)).mul(trough.mul(-.25).add(1)).add(vec3(.08,.063,.048).mul(scar));
      shaven=shaven.mul(mark.mul(-.31).add(1));
      beard=beard.mul(scar.mul(-.86).add(1));
      const thick=texture(paint,p.add(vec2(768,21)).div(1536).clamp()).r;
      const shade=mask.g.mul(smoothstep(740,462,p.y)).mul(.21);
      const old=smoothstep(36,7,vec2(p.x.add(116),p.y.sub(632)).length());
      const skin=texture(c,at.add(vec2(.019,.003))).rgb;
      shaven=mix(shaven,skin,old.mul(.84));
      const nasal=smoothstep(145,23,x).mul(smoothstep(167,52,p.y.sub(889).abs()));
      const nose=texture(c,at.add(vec2(.01,.033))).rgb;
      shaven=mix(shaven,nose,nasal.mul(.16));
      const jawShadow=smoothstep(278,115,x).mul(smoothstep(167,27,p.y)).mul(smoothstep(-116,-22,p.y));
      const lipShadow=smoothstep(174,100,x).mul(smoothstep(664,594,p.y)).mul(smoothstep(331,405,p.y));
      shaven=shaven.mul(jawShadow.mul(-.17).add(lipShadow.mul(-.23)).add(1));
      const sun=vec3(.042,-.01,-.015).mul(mask.r);
      const jaw=smoothstep(288,63,x).mul(smoothstep(292,166,p.y)).mul(smoothstep(-90,98,p.y));
      shaven=shaven.mul(shade.oneMinus().add(sun)).mul(jaw.mul(-.15).add(1));
      brow=brow.add(thick.mul(upper).mul(.37).mul(smoothstep(452,384,x))).clamp();
    }
    if (body==='hop') {
      const centre=smoothstep(164,74,x).mul(smoothstep(187,79,p.y.sub(853).abs()));
      const side=smoothstep(520,319,x).mul(smoothstep(166,289,x)).mul(smoothstep(177,64,p.y.sub(937).abs()));
      const lip=smoothstep(210,119,x).mul(smoothstep(126,46,p.y.sub(665).abs()));
      beard=beard.mul(lip.mul(4.5).add(1));
      const neutral=texture(c,at.add(vec2(p.x.sign().mul(-.006),.045))).rgb;
      const browBand=smoothstep(380,238,x).mul(smoothstep(85,31,p.y.sub(1191).abs()));
      shaven=mix(shaven,neutral,browBand.mul(.54));
      const smooth=texture(c,at.add(vec2(p.x.sign().mul(.008),-.037))).rgb;
      shaven=mix(shaven,smooth,side.mul(.42)).mul(vec3(.30,.12,.02).mul(centre).oneMinus());
      const cross=smoothstep(125,318,x);
      const lift=cross.mul(24).sub(26);
      const strokes=texture(paint,p.add(vec2(768,lift)).div(1536).clamp()).r;
      brow=strokes.mul(upper).mul(detail.brow).add(layer.r.mul(upper).mul(.23)).mul(smoothstep(464,392,x)).clamp();
      shaven=shaven.mul(vec3(.056,.013,-.012).mul(side).add(1));
      relief=mix(relief,vec3(.5,.5,1),browBand.mul(.54).add(side.mul(.61)));
      const jaw=smoothstep(326,168,x).mul(smoothstep(148,39,p.y)).mul(smoothstep(-173,-64,p.y));
      shaven=shaven.mul(jaw.mul(-.17).add(1));
    }
    if (body==='mur2') {
      // Carry the copper undertone through to the short hairs
      // between the locks, especially at the top of the ear.
      const roots=smoothstep(890,1150,p.y).mul(smoothstep(1722,1548,p.y)).mul(hair);
      shaven=shaven.add(vec3(.032,.015,.006).mul(roots));
      const jaw=smoothstep(275,137,x).mul(smoothstep(359,146,p.y)).mul(smoothstep(-114,36,p.y));
      const cheeks=mask.g.mul(smoothstep(791,487,p.y)).mul(.38);
      shaven=shaven.mul(cheeks.oneMinus()).mul(vec3(.32,.44,.47).mul(jaw).oneMinus());
      const mark=smoothstep(30,7,x.sub(18).abs()).mul(smoothstep(129,31,p.y.sub(1324).abs()));
      const cleft=smoothstep(12,1,x).mul(smoothstep(66,19,p.y.sub(1351).abs()));
      shaven=shaven.mul(mark.mul(.046).add(cleft.mul(-.072)).add(1));
      const strokes=texture(paint,p.add(vec2(768,-19)).div(1536).clamp()).r;
      brow=brow.add(strokes.mul(upper).mul(.54).mul(smoothstep(456,365,x))).clamp();
      const browEye=smoothstep(148,39,p.y.sub(1134).abs()).mul(smoothstep(448,324,x)).mul(smoothstep(86,137,x));
      const glaze=texture(c,at.add(vec2(.021,-.077))).rgb;
      shaven=mix(shaven,glaze,browEye.mul(.49));
      const rod=smoothstep(68,18,p.y.sub(1328).abs()).mul(smoothstep(58,14,x));
      const clean=texture(c,at.add(vec2(.016,.006))).rgb;
      shaven=mix(shaven,clean,rod.mul(.64));
      const blush=mask.r.mul(smoothstep(343,121,x));
      shaven=shaven.mul(vec3(.067,-.02,-.029).mul(blush).add(1));
    }
    if (body==='sec') {
      // Long diagonal cut below the outer corner of his left eye.
      const fold=smoothstep(68,16,x.sub(119).abs()).mul(smoothstep(131,42,p.y.sub(782).abs()));
      const clean=texture(c,at.add(vec2(p.x.sign().mul(.022),.013))).rgb;
      shaven=mix(shaven,clean,fold.mul(.74));
      relief=mix(relief,vec3(.5,.5,1),fold.mul(.88));
      openness=mix(openness,float(.83),fold.mul(.76));
      const outer=smoothstep(499,364,x).mul(smoothstep(263,349,x)).mul(smoothstep(138,53,p.y.sub(1074).abs()));
      const lid=texture(c,at.add(vec2(p.x.sign().mul(-.016),-.036))).rgb;
      shaven=mix(shaven,lid,outer.mul(.74));
      relief=mix(relief,vec3(.5,.5,1),outer.mul(.9));
      const along=p.x.sub(374);
      const h=p.y.sub(882).add(along.mul(.49)).add(fine.mul(3.82)).add(along.mul(.168).sin().mul(1.47));
      const taper=smoothstep(-91,-44,along).mul(smoothstep(113,64,along));
      const scar=smoothstep(12,2,h.abs()).mul(taper);
      const trough=smoothstep(8,1,h.sub(9).abs()).mul(taper);
      const eye=smoothstep(156,58,p.y.sub(938).abs()).mul(smoothstep(144,225,x)).mul(smoothstep(472,376,x));
      const bridge=smoothstep(133,58,x).mul(smoothstep(112,42,p.y.sub(863).abs()));
      const shade=mask.g.mul(smoothstep(791,557,p.y)).mul(.36);
      const jowl=smoothstep(69,214,p.y).mul(smoothstep(612,435,x)).mul(smoothstep(329,154,p.y));
      const copper=smoothstep(1030,823,p.y).mul(smoothstep(384,668,p.y)).mul(smoothstep(196,88,x));
      const face=mask.g.mul(smoothstep(814,544,p.y));
      shaven=shaven.mul(face.mul(-.21).add(1)).mul(vec3(.16,.1,.047).mul(copper).oneMinus());
      shaven=mix(shaven,vec3(.063,.046,.039),jowl.mul(.35));
      const cool=vec3(.09,.17,.19).mul(eye).add(vec3(.021,.116,.094).mul(bridge));
      shaven=shaven.mul(shade.oneMinus()).mul(cool.oneMinus()).mul(trough.mul(-.37).add(1)).add(vec3(.128,.077,.046).mul(scar));
      const browY=smoothstep(126,338,x).mul(23).sub(8);
      const strokes=texture(paint,p.add(vec2(772,browY)).div(1536).clamp()).r;
      brow=brow.add(strokes.mul(upper).mul(.77).mul(smoothstep(456,378,x))).clamp();
    }
    if (body==='pro') {
      // Extend the skin above the scanned hairline to meet the
      // receding hair roots. Keep the fine grain visible at the edge.
      const bald=texture(c,vec2(at.x.mul(.81).add(.0475),p.y.sub(1400).mul(.23).add(3723).div(4096))).rgb;
      shaven=mix(shaven,bald.mul(.98),lost);
      relief=mix(relief,vec3(.5,.5,1),lost);
      openness=mix(openness,float(.94),lost);
      // A healed split crosses both lips.
      const rise=p.y.sub(488);
      const line=p.x.sub(59).add(rise.mul(.102)).add(rise.mul(.073).sin().mul(3.08)).add(fine.mul(1.9));
      const taper=smoothstep(251,352,p.y).mul(smoothstep(691,593,p.y));
      const scar=smoothstep(8,1,line.abs()).mul(taper);
      const trough=smoothstep(7,2,line.sub(7).abs()).mul(taper);
      shaven=shaven.mul(scar.mul(-.29).add(1)).add(vec3(.104,.081,.072).mul(trough));
      beard=beard.mul(trough.mul(-.86).add(1));
      const jaw=mask.g.mul(smoothstep(749,491,p.y)).mul(.26);
      const cold=vec3(.39,.27,.12).mul(jaw);
      shaven=shaven.mul(cold.oneMinus());
      const brows=texture(paint,p.add(vec2(768,15)).div(1536).clamp()).r;
      brow=brow.add(brows.mul(upper).mul(.81).mul(smoothstep(452,384,x))).clamp();
      const crease=smoothstep(55,16,x).mul(smoothstep(97,29,p.y.sub(1299).abs()));
      const clean=texture(c,at.add(vec2(-.021,.003))).rgb;
      shaven=mix(shaven,clean,crease.mul(.76));
    }
    if (body==='tuba') {
      const field=smoothstep(154,121,x).mul(smoothstep(579,640,p.y)).mul(smoothstep(743,690,p.y));
      beard=beard.mul(field.mul(2.35).add(1));
      const forehead=smoothstep(1313,1412,p.y).mul(smoothstep(1556,1453,p.y));
      const temple=smoothstep(467,558,x).mul(smoothstep(689,594,x));
      const roots=smoothstep(824,981,p.y).mul(hair);
      const dark=roots.mul(.47).add(temple.mul(smoothstep(797,1101,p.y)).mul(.34)).clamp();
      shaven=shaven.mul(dark.oneMinus());
      const browBand=smoothstep(87,41,p.y.sub(1191).abs()).mul(smoothstep(405,312,x));
      const skin=texture(c,at.add(vec2(.003,.025))).rgb;
      shaven=mix(shaven,skin,browBand.mul(.65).add(forehead.mul(.15)));
    }
    if (body==='pro2') {
      const ridge=smoothstep(56,24,x).mul(smoothstep(115,38,p.y.sub(1303).abs()));
      const shore=texture(c,at.add(vec2(-.031,.003))).rgb;
      shaven=mix(shaven,shore,ridge.mul(.52));
      const bald=texture(c,vec2(p.x.mul(.32).add(1028).div(4096),p.y.sub(1200).mul(.18).add(3683).div(4096))).rgb;
      shaven=mix(shaven,bald.mul(.97),lost);
      relief=mix(relief,vec3(.5,.5,1),lost);
      openness=mix(openness,float(.95),lost);
      const cross=smoothstep(120,331,x);
      const strokes=texture(paint,p.add(vec2(768,cross.mul(12).sub(13))).div(1536).clamp()).r;
      brow=strokes.mul(upper).mul(detail.brow).add(layer.r.mul(upper).mul(.24)).mul(smoothstep(464,392,x)).clamp();
      const creaseBand=smoothstep(370,252,x).mul(smoothstep(84,26,p.y.sub(1186).abs()));
      const highlight=texture(c,at.add(vec2(p.x.sign().mul(-.006),.045))).rgb;
      const warm=smoothstep(190,71,x).mul(smoothstep(150,47,p.y.sub(835).abs()));
      shaven=mix(shaven,highlight,creaseBand.mul(.71)).mul(vec3(.33,.12,.02).mul(warm).oneMinus());
      const eyes=smoothstep(81,168,x).mul(smoothstep(431,294,x)).mul(smoothstep(148,68,p.y.sub(949).abs()));
      shaven=shaven.mul(eyes.mul(.25).add(1));
      relief=mix(relief,vec3(.5,.5,1),eyes.mul(.39));
      const crease=smoothstep(65,23,x).mul(smoothstep(122,29,p.y.sub(1239).abs()));
      relief=mix(relief,vec3(.5,.5,1),crease.mul(.67));
      const jaw=mask.g.mul(smoothstep(753,490,p.y)).mul(.38);
      shaven=shaven.mul(vec3(.39,.27,.12).mul(jaw).oneMinus());
    }
    if (body==='horn2') {
      const browBand=smoothstep(396,271,x).mul(smoothstep(83,27,p.y.sub(1188).abs()));
      const neutral=texture(c,at.add(vec2(p.x.sign().mul(-.006),.045))).rgb;
      shaven=mix(shaven,neutral,browBand.mul(.54));
      const height=smoothstep(122,343,x).mul(21).sub(26);
      const strokes=texture(paint,p.add(vec2(768,height)).div(1536).clamp()).r;
      brow=strokes.mul(upper).mul(detail.brow).add(layer.r.mul(upper).mul(.23)).mul(smoothstep(461,394,x)).clamp();
      relief=mix(relief,vec3(.5,.5,1),browBand.mul(.54));
      const warm=smoothstep(164,74,x).mul(smoothstep(187,79,p.y.sub(853).abs()));
      const light=smoothstep(195,83,x).mul(smoothstep(135,64,p.y.sub(342).abs()));
      shaven=shaven.mul(vec3(.30,.11,.02).mul(warm).oneMinus());
      beard=beard.mul(light.mul(3.29).add(1));
    }
    if (body==='mur') {
      // A short healed cut across his right jaw. It cuts through
      // the beard and sits on the cheek, just above the jawline.
      const along=p.x.add(368);
      const h=p.y.sub(482).add(along.mul(.74)).add(fine.mul(3.1)).add(along.mul(.162).sin().mul(1.23));
      const taper=smoothstep(-84,-44,along).mul(smoothstep(93,56,along));
      const scar=smoothstep(11,2,h.abs()).mul(taper);
      const trough=smoothstep(7,1,h.sub(9).abs()).mul(taper);
      const bridge=smoothstep(124,49,x).mul(smoothstep(111,47,p.y.sub(1143).abs()));
      const warm=smoothstep(188,83,x).mul(smoothstep(176,82,p.y.sub(844).abs()));
      const shadow=mask.g.mul(smoothstep(712,408,p.y)).mul(.31);
      const neutral=texture(c,at.add(vec2(.02,.031))).rgb;
      shaven=mix(shaven,neutral,bridge.mul(.65)).mul(vec3(.24,.13,.02).mul(warm).oneMinus());
      shaven=shaven.mul(shadow.oneMinus()).mul(trough.mul(-.34).add(1)).add(vec3(.069,.045,.04).mul(scar));
      beard=beard.mul(scar.mul(-.94).add(1));
      relief=mix(relief,vec3(.5,.5,1),bridge.mul(.53));
      const ear=smoothstep(137,43,vec2(x.sub(727),p.y.sub(835).mul(.56)).length());
      const skin=texture(c,at.add(vec2(p.x.sign().mul(-.047),.048))).rgb;
      shaven=mix(shaven,skin.mul(.91),ear.mul(.33));
      openness=mix(openness,float(.68),ear.mul(.46));
      const throat=smoothstep(306,171,x).mul(smoothstep(-334,-191,p.y)).mul(smoothstep(54,-47,p.y));
      relief=mix(relief,vec3(.5,.5,1),throat.mul(.51));
      const zone=smoothstep(95,0,p.y.sub(1262).abs()).mul(smoothstep(440,376,x));
      const high=texture(paint,p.add(vec2(767,24)).div(1536).clamp()).g;
      brow=brow.add(high.mul(zone).mul(.56)).clamp();
      const crease=smoothstep(373,240,x).mul(smoothstep(108,43,p.y.sub(1188).abs()));
      const temple=smoothstep(486,588,x).mul(smoothstep(704,624,x)).mul(smoothstep(876,1124,p.y));
      const philtrum=smoothstep(121,41,x).mul(smoothstep(64,21,p.y.sub(689).abs()));
      const eyes=smoothstep(85,184,x).mul(smoothstep(417,286,x)).mul(smoothstep(149,66,p.y.sub(931).abs()));
      const cool=vec3(.39,.17,.061).mul(crease).add(temple.mul(.39)).add(philtrum.mul(.28));
      shaven=shaven.mul(cool.oneMinus()).mul(eyes.mul(.12).add(1));
      relief=mix(relief,vec3(.5,.5,1),crease.mul(.76).add(eyes.mul(.33)));
    }
    if (porter) {
      // A healed diagonal cut interrupts his left eyebrow. The pale
      // center has a thin dark edge where the skin is slightly sunken.
      const rise = p.y.sub(1262);
      const line = p.x.sub(282).sub(rise.mul(.54)).add(rise.mul(.14).sin().mul(1.42));
      const taper = smoothstep(56,24,rise.abs());
      const mark = smoothstep(10,2,line.abs()).mul(taper);
      const trough = smoothstep(5,1,line.add(6).abs()).mul(taper);
      brow = brow.mul(mark.oneMinus());
      shaven = shaven.mul(trough.mul(-.26).add(1)).add(vec3(.073,.055,.048).mul(mark));
    }
  }
  if (bareHead) openness=openness.mul(mask.a.mul(-.22).add(1));
  const albedo = shaven.mul(tint).mul(tone)
    .mul(mix(vec3(...(MELANIN[name] ?? [1,1,1])),vec3(1),hair));
  const mouth = albedo.mul(vec3(...(detail.lip ?? (high ? [1.09,.97,1.02] : [.91,.79,.855]))));
  const bare = mix(albedo,mouth,lip.mul(.78));
  const strand = vec3(...(detail.strand ?? (name==='r1' ? [.047,.035,.025] : [.0065,.0039,.0028])));
  const temple = layer.r.mul(smoothstep(455,508,x)).mul(smoothstep(624,596,x)).mul(bareHead ? (porter ? 1.02 : .86) : .39);
  const browDepth = mask.b.mul(.033).add(brow.mul(.89)).add(temple).clamp();
  const bristle = body==='horn2' ? mix(strand,vec3(.18,.16,.15),
    smoothstep(188,82,x).mul(smoothstep(158,41,p.y.sub(314).abs())).mul(smoothstep(.03,.24,layer.g.add(fine.mul(.16))))) :
    veteran || bearer ? mix(strand,bearer ? vec3(.167,.157,.15) : vec3(.30,.26,.23),
    smoothstep(bearer ? .46 : .52,.86,layer.g.add(fine.mul(.21)))) : strand;
  let bearded=mix(bare,bristle,beard.mul(.91));
  if (whiskers) {
    // Mipmapped short strands fill the gaps at the roots of the
    // longer locks. The grey spreads from chin to cheek unevenly.
    const short=texture(whiskers,p.add(vec2(640,0)).div(vec2(1280,1024)).clamp());
    const chin=smoothstep(520,176,p.y).mul(smoothstep(334,104,x));
    const edge=smoothstep(129,215,p.y).mul(smoothstep(580,491,x));
    const grey=smoothstep(.098,.68,short.g).add(chin.mul(.081)).mul(edge.mul(.26).add(.84));
    const fur=body==='pro2' ? vec3(.006,.004,.003) : mix(vec3(.012,.008,.006),vec3(.263,.228,.201),grey);
    const patch=short.b.mul(.91).add(.53).mul(fine.mul(.22).add(1));
    const base=short.r.mul(body==='pro2' ? .74 : .99).mul(smoothstep(604,540,x)).mul(lip.oneMinus())
      .mul(smoothstep(138,208,p.y.sub(x.mul(x).mul(.00093)))).clamp();
    bearded=mix(bearded,fur.mul(patch),base);
  }
  const skin = mix(bearded,strand,browDepth)
    .mul(fine.mul(.048).add(1)).mul(pore.a.sub(.5).mul(.325).add(1)).mul(wet.mul(-.135).add(1));
  const base = lost ? mix(q.g,float(.48),lost) : q.g;
  const finish = detail.finish ? base.add(face.mul(detail.finish)) : base;
  const shine = detail.shine ? face.mul(-detail.shine).add(1) : float(1);
  return {skin, face, mask, lip, brow, relief, openness, finish, shine};
}
