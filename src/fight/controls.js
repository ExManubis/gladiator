// The one list of what the player can do in a fight and with which hands. play.js obeys it; the screens that teach the controls read it and nothing else.
// keys: names of KeyboardEvent.code, or Left Middle Right Side (mouse), WheelUp WheelDown. pad: names of the standard gamepad. men: who has it, or null for all.
// mouse: true when the movement of the mouse (or of the right stick) at that moment decides something.
const SHIELD = ['murmillo', 'thraex', 'secutor', 'provocator', 'hoplomachus'];
export const CONTROLS = [
  { action: 'look', keys: [], pad: 'right stick', men: null, mouse: true, title: 'Look and aim', text: 'Aim where you want to strike.' },
  { action: 'move', keys: ['KeyW', 'KeyA', 'KeyS', 'KeyD'], pad: 'left stick', men: null, title: 'Step', text: 'Distance decides. Step in to strike, out to make him miss.' },
  { action: 'cut', keys: ['Left', 'KeyJ'], pad: 'RT', men: null, mouse: true, title: 'Cut', text: 'Swipe as you attack to set the direction of your cut.' },
  { action: 'gather', keys: ['Left', 'KeyJ'], pad: 'RT', men: null, hold: true, title: 'Charge attack', text: 'Hold and release for a stronger, slower attack that costs more stamina.' },
  { action: 'thrust', keys: ['KeyE', 'Side', 'WheelUp'], pad: 'RB', men: null, title: 'Thrust', text: 'Thrust where you aim. Aim above or below his shield.' },
  { action: 'cover', keys: ['Right', 'KeyK'], pad: 'LT', men: SHIELD, hold: true, title: 'Shield', text: 'Aim your shield at the blow. Raise it just before impact to parry.' },
  { action: 'ward', keys: ['Right', 'KeyK'], pad: 'LT', men: ['retiarius'], hold: true, title: 'Block with trident', text: 'The shaft of the trident turns his blade.' },
  { action: 'behind', keys: ['Right+Left'], pad: 'LT+RT', men: SHIELD, title: 'Guarded thrust', text: 'Strike while your shield is up: a thrust that leaves you covered longer.' },
  { action: 'feint', keys: ['Right'], pad: 'LT', men: null, title: 'Feint', text: 'Block during your wind-up to feint.' },
  { action: 'shove', keys: ['KeyF', 'KeyL', 'Middle'], pad: 'X', men: SHIELD, title: 'Shove', text: 'Shove at close range to break his guard.' },
  { action: 'hook', keys: ['KeyQ'], pad: 'Y', men: ['thraex'], title: 'Hook his shield', text: 'The bent blade catches the rim and pulls the shield aside.' },
  { action: 'net', keys: ['KeyF', 'KeyL', 'Middle'], pad: 'X', men: ['retiarius'], title: 'Throw the net', text: 'Hold to wind up. Release to throw. Press again to retrieve the net.' },
  { action: 'dash', keys: ['Space', 'ShiftLeft', 'ShiftRight'], pad: 'A', men: null, title: 'Quick step', text: 'Dodge in your movement direction. Stand still to dodge backwards.' },
  { action: 'yield', keys: ['KeyY'], pad: 'back', men: null, hold: true, title: 'Surrender', text: 'Hold. You raise a finger, and the emperor decides.' },
  { action: 'pause', keys: ['Escape'], pad: 'start', men: null, title: 'Pause', text: '' },
];
// The same with fingers (src/touch): what the screens say when document.documentElement.dataset.hand is 'touch'.
const TOUCH = { look: 'Drag', move: 'Left thumb', cut: 'Cut, and swipe', gather: 'Hold Cut', thrust: 'Thrust', cover: 'Shield', ward: 'Ward', behind: 'Shield + Thrust', feint: 'Shield', shove: 'Shove', hook: 'Hook', net: 'Net', dash: 'Step', yield: 'Surrender', pause: 'Pause' };
for (const c of CONTROLS) c.touch = TOUCH[c.action] ?? '';
