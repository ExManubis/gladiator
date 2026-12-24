// What each type of gladiator carries and what that does in a fight. No three.js here.
// Evidence for the kit: docs/KIT.md. Weights of the kit: 7-combat.md A2 (R, from modern copies). Every number about strength, breath and speed is S (assumed): nobody recorded any.

// Parts of the body that a blade can meet: [name, from bone, to bone, radius in metres, share of the damage]
export const PARTS_OF_BODY = [
  ['head', 'head', 'crown', 0.125, 1.2], ['neck', 'neck_01', 'head', 0.07, 1.5], ['chest', 'spine_02', 'spine_03', 0.155, 1], ['belly', 'pelvis', 'spine_02', 0.14, 1.05],
  ['armR', 'upperarm_r', 'lowerarm_r', 0.055, 0.5], ['handR', 'lowerarm_r', 'hand_r', 0.05, 0.4], ['armL', 'upperarm_l', 'lowerarm_l', 0.055, 0.5], ['handL', 'lowerarm_l', 'hand_l', 0.05, 0.4],
  ['thighL', 'thigh_l', 'calf_l', 0.085, 0.6], ['shinL', 'calf_l', 'foot_l', 0.058, 0.35], ['thighR', 'thigh_r', 'calf_r', 0.085, 0.6], ['shinR', 'calf_r', 'foot_r', 0.058, 0.35],
];
// armour: share of a blow that metal or padding keeps out, for each part. weight: kilograms of kit, shieldWeight: of them on the left arm. reach: metres between two men at which each blow lands,
// cuts: the edge blows he knows beside the stabs in line; their reach is read from the clip unless it stands here; then arms and trunk stretch as far (over() in fighter.js). bent: his blade reaches round the edge of a board. measured on the clips (mean of six opponents, reach() in arena_fight.js wanders by 6 cm with the pose of the moment). point, edge: how much his stabs and his cuts count; S, set by simulated fights so that every pair is even. pace: metres a second in guard. air: how freely he breathes, under his helmet and with what hangs on his left arm (the same grille for four of them, closed for the secutor, none for the retiarius).
const HELMET = { head: 0.94, neck: 0.7 }, MANICA_R = { armR: 0.7, handR: 0.7 }, HIGH_GREAVES = { shinL: 0.95, shinR: 0.95, thighL: 0.45, thighR: 0.45 }, SHORT_GREAVE = { shinL: 0.92 };
export const KINDS = {
  murmillo: { armour: { ...HELMET, ...MANICA_R, ...SHORT_GREAVE }, weight: 17, pace: 1.38, air: 1.05, shieldWeight: 7, reach: { thrust: 1.54, low: 1.42, over: 1.5, cutR: 1.28, cutU: 1.26 }, line: ['thrust', 'low', 'over'], cuts: ['cutR', 'cutL', 'cutD', 'cutU'], edge: 0.82, point: 0.78, name: 'murmillo' },
  secutor: { armour: { ...HELMET, head: 0.97, neck: 0.8, ...MANICA_R, ...SHORT_GREAVE }, weight: 17, pace: 1.42, air: 0.95, shieldWeight: 7, reach: { thrust: 1.54, low: 1.5, over: 1.5 }, line: ['thrust', 'low', 'over'], cuts: ['cutR', 'cutL', 'cutD', 'cutU'], edge: 1.65, point: 1.2, name: 'secutor' },
  provocator: { armour: { ...HELMET, ...MANICA_R, ...SHORT_GREAVE, chest: 0.6 }, weight: 15, pace: 1.4, air: 1.05, shieldWeight: 5.5, reach: { thrust: 1.54, low: 1.46, over: 1.5, cutR: 1.3, cutU: 1.27 }, line: ['thrust', 'low', 'over'], cuts: ['cutR', 'cutL', 'cutD', 'cutU'], edge: 1.05, point: 1.45, name: 'provocator' },
  thraex: { armour: { ...HELMET, ...MANICA_R, ...HIGH_GREAVES }, weight: 17, pace: 1.45, air: 1.35, shieldWeight: 3, reach: { thrust: 1.48, low: 1.42, over: 1.45 }, line: ['thrust', 'low', 'over'], cuts: ['cutR', 'cutL', 'cutD', 'cutU', 'hook'], bent: true, edge: 1.6, point: 1.95, name: 'thraex' },
  hoplomachus: { armour: { ...HELMET, ...MANICA_R, ...HIGH_GREAVES }, weight: 17, pace: 1.48, air: 1.08, shieldWeight: 2, reach: { low: 2.14, over: 2.2 }, line: ['over', 'low'], cuts: ['cutR', 'cutL', 'cutD'], edge: 0.65, point: 0.75, name: 'hoplomachus' },
  retiarius: { armour: { armL: 0.7, handL: 0.7, neck: 0.2 }, galerus: true, weight: 7, pace: 1.95, air: 1.2, shieldWeight: 0, reach: { thrust: 2.26, low: 2.17, cutR: 1.72, cutL: 1.6, cutD: 1.7 }, line: ['thrust', 'low'], cuts: ['cutR', 'cutL', 'cutD'], edge: 0.64, point: 0.92, name: 'retiarius' },
};
// Damage of a clean blow on bare skin, in hundredths of a man's strength, its cost in breath, how hard it arrives. cut: the edge sweeps, see Blade.sweep. from: where it comes from as the striker sees it.
// What makes each its own, all S. draw: share of the usual time to get the arm back; risk: share of the usual time he is open after it; stun: how long the one it wounds reels; guard: breath it takes out of the arm that stops it; lift: how far it carries a board; prey: parts it is made for, and how much more it does there. job: in a few words
const R = { harm: 31, cost: 11, force: 1, cut: true, from: 'right', draw: 1, risk: 1, stun: 1, guard: 1, lift: 1, prey: {}, job: 'for everything' };
const LEGS = { thighL: 1.35, thighR: 1.35, shinL: 1.35, shinR: 1.35 };
export const BLOWS = {
  thrust: { harm: 38, cost: 8, force: 0.95, cut: false, from: 'front', draw: 0.85, risk: 0.85, stun: 0.9, guard: 0.9, lift: 1, prey: { belly: 1.15 }, job: 'quickest and longest' }, low: { harm: 34, cost: 10, force: 0.9, cut: false, from: 'front', draw: 1, risk: 1.05, stun: 1, guard: 0.9, lift: 1, prey: LEGS, job: 'for the legs' }, over: { harm: 40, cost: 12, force: 1.15, cut: false, from: 'front', draw: 1.1, risk: 1.1, stun: 1.1, guard: 1, lift: 1, prey: { neck: 1.3 }, job: 'over the rim, for the neck' },
  cutR: R, cut: R, /* old name of cutR */ cutL: { ...R, harm: 26, cost: 9, force: 0.85, from: 'left', draw: 0.88, risk: 0.85, stun: 0.85, guard: 0.85, job: 'the quick second' }, cutD: { ...R, harm: 36, cost: 14, force: 1.3, from: 'up', draw: 1.12, risk: 1.3, stun: 1.25, guard: 1.5, lift: 1.15, job: 'heavy, breaks a guard' }, cutU: { ...R, harm: 28, cost: 11, from: 'down', force: 0.85, draw: 0.95, risk: 1.05, guard: 0.8, lift: 1.3, prey: { thighL: 1.5, thighR: 1.5, handR: 1.6, handL: 1.6, armR: 1.3, belly: 1.15 }, job: 'under the board, for thigh and hand' },
  hook: { harm: 0, cost: 9, force: 0.5, cut: false, from: 'right', draw: 1, risk: 1, job: 'pulls the rim aside' }, bash: { harm: 0, cost: 15, force: 1.6, cut: false, from: 'front', draw: 1, risk: 1, job: 'makes room' },
};
// The clip that shows a line: the first one that he has. Until every man has his own cuts he borrows the nearest blow.
export const CLIPS = { cutR: ['cutR', 'cut', 'over', 'thrust'], cutL: ['cutL', 'cutR', 'cut', 'over', 'thrust'], cutD: ['cutD', 'over', 'thrust'], cutU: ['cutU', 'cut2', 'low', 'thrust'] };
// Which side the blade lies on when a blow is over, and which next blow flows out of it
export const LIES = { cutR: 'left', cutL: 'right', cutD: 'down', cutU: 'up', hook: 'right' };
const STAB = ['thrust', 'low', 'over'];
export const AFTER = { cutR: ['cutL', 'cutD', ...STAB], cutL: ['cutR', 'cutD', ...STAB], cutD: ['cutU', ...STAB], cutU: ['cutD', ...STAB], hook: ['cutR', ...STAB] };
