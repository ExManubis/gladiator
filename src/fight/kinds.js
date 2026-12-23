// What each type of gladiator carries and what that does in a fight. No three.js here.
// Evidence for the kit: docs/KIT.md. Weights of the kit: 7-combat.md A2 (R, from modern copies). Every number about strength, breath and speed is S (assumed): nobody recorded any.

// Parts of the body that a blade can meet: [name, from bone, to bone, radius in metres, share of the damage]
export const PARTS_OF_BODY = [
  ['head', 'head', 'crown', 0.125, 1.2], ['neck', 'neck_01', 'head', 0.07, 1.5], ['chest', 'spine_02', 'spine_03', 0.155, 1], ['belly', 'pelvis', 'spine_02', 0.14, 1.05],
  ['armR', 'upperarm_r', 'lowerarm_r', 0.055, 0.5], ['handR', 'lowerarm_r', 'hand_r', 0.05, 0.4], ['armL', 'upperarm_l', 'lowerarm_l', 0.055, 0.5], ['handL', 'lowerarm_l', 'hand_l', 0.05, 0.4],
  ['thighL', 'thigh_l', 'calf_l', 0.085, 0.6], ['shinL', 'calf_l', 'foot_l', 0.058, 0.35], ['thighR', 'thigh_r', 'calf_r', 0.085, 0.6], ['shinR', 'calf_r', 'foot_r', 0.058, 0.35],
];
// armour: share of a blow that metal or padding keeps out, for each part. weight: kilograms of kit, shieldWeight: of them on the left arm. reach: metres between two men at which each blow lands,
// measured on the clips (mean of six opponents, reach() in arena_fight.js wanders by 6 cm with the pose of the moment). point: how much his wounds count; S, set by simulated fights so that every pair is even. pace: metres a second in guard. air: how freely he breathes, under his helmet and with what hangs on his left arm (the same grille for four of them, closed for the secutor, none for the retiarius).
const HELMET = { head: 0.94, neck: 0.7 }, MANICA_R = { armR: 0.7, handR: 0.7 }, HIGH_GREAVES = { shinL: 0.95, shinR: 0.95, thighL: 0.45, thighR: 0.45 }, SHORT_GREAVE = { shinL: 0.92 };
export const KINDS = {
  murmillo: { armour: { ...HELMET, ...MANICA_R, ...SHORT_GREAVE }, weight: 17, pace: 1.38, air: 1.05, shieldWeight: 7, reach: { thrust: 1.54, low: 1.42, over: 1.5 }, line: ['thrust', 'low', 'over'], point: 0.9, name: 'murmillo' },
  secutor: { armour: { ...HELMET, head: 0.97, neck: 0.8, ...MANICA_R, ...SHORT_GREAVE }, weight: 17, pace: 1.42, air: 0.95, shieldWeight: 7, reach: { thrust: 1.54, low: 1.5, over: 1.5 }, line: ['thrust', 'low', 'over'], point: 1.35, name: 'secutor' },
  provocator: { armour: { ...HELMET, ...MANICA_R, ...SHORT_GREAVE, chest: 0.6 }, weight: 15, pace: 1.4, air: 1.05, shieldWeight: 5.5, reach: { thrust: 1.54, low: 1.46, over: 1.5 }, line: ['thrust', 'low', 'over'], point: 2, name: 'provocator' },
  thraex: { armour: { ...HELMET, ...MANICA_R, ...HIGH_GREAVES }, weight: 17, pace: 1.45, air: 1.15, shieldWeight: 3, reach: { thrust: 1.48, low: 1.42, over: 1.45, cut: 1.4 }, line: ['thrust', 'cut', 'over'], point: 2.32, name: 'thraex' },
  hoplomachus: { armour: { ...HELMET, ...MANICA_R, ...HIGH_GREAVES }, weight: 17, pace: 1.48, air: 1.1, shieldWeight: 2, reach: { low: 2.14, over: 2.2 }, line: ['over', 'low'], point: 1.05, name: 'hoplomachus' },
  retiarius: { armour: { armL: 0.7, handL: 0.7, neck: 0.2 }, weight: 7, pace: 1.95, air: 1.6, shieldWeight: 0, reach: { thrust: 2.26, low: 2.17 }, line: ['thrust', 'low'], point: 1.45, name: 'retiarius' },
};
// Damage of a clean blow on bare skin, in hundredths of a man's strength, and its cost in breath. edge: goes round a shield's side.
export const BLOWS = { thrust: { harm: 40, cost: 9, force: 1 }, low: { harm: 36, cost: 10, force: 0.9 }, over: { harm: 42, cost: 12, force: 1.15 }, cut: { harm: 34, cost: 11, force: 0.95, edge: true }, bash: { harm: 0, cost: 15, force: 1.6 } };
