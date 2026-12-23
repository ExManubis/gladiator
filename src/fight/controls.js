// The one list of what the player can do in a fight and with which hands. play.js obeys it; the screens that teach the controls read it and nothing else.
// keys: names of KeyboardEvent.code, or Left Middle Right Side (mouse), WheelUp WheelDown. pad: names of the standard gamepad. men: who has it, or null for all.
// mouse: true when the movement of the mouse (or of the right stick) at that moment decides something.
const SHIELD = ['murmillo', 'thraex', 'secutor', 'provocator', 'hoplomachus'];
export const CONTROLS = [
  { action: 'look', keys: [], pad: 'right stick', men: null, mouse: true, title: 'Look and aim', text: 'Your blow goes to the place you look at.' },
  { action: 'move', keys: ['KeyW', 'KeyA', 'KeyS', 'KeyD'], pad: 'left stick', men: null, title: 'Step', text: 'Distance decides. Step in to strike, out to make him miss.' },
  { action: 'cut', keys: ['Left', 'KeyJ'], pad: 'RT', men: null, mouse: true, title: 'Cut', text: 'Move the mouse as you press: the blade goes the way your mouse goes. Left, right, down or up.' },
  { action: 'gather', keys: ['Left', 'KeyJ'], pad: 'RT', men: null, hold: true, title: 'Gather a heavy blow', text: 'Hold, then let go. It hits harder, costs more breath, and he sees it coming.' },
  { action: 'thrust', keys: ['KeyE', 'Side', 'WheelUp'], pad: 'RB', men: null, title: 'Thrust', text: 'Straight to the place you look at. High goes over his shield, low under it.' },
  { action: 'cover', keys: ['Right', 'KeyK'], pad: 'LT', men: SHIELD, hold: true, title: 'Shield', text: 'It goes where you look. Raise it at the last moment and his blow is turned aside.' },
  { action: 'ward', keys: ['Right', 'KeyK'], pad: 'LT', men: ['retiarius'], hold: true, title: 'Ward off', text: 'The shaft of the trident turns his blade.' },
  { action: 'behind', keys: ['Right+Left'], pad: 'LT+RT', men: SHIELD, title: 'Thrust from behind the shield', text: 'Strike while your shield is up: a thrust that leaves you covered longer.' },
  { action: 'feint', keys: ['Right'], pad: 'LT', men: null, title: 'Feint', text: 'Raise the shield while your arm is back. He guards against a blow that never comes.' },
  { action: 'shove', keys: ['KeyF', 'KeyL', 'Middle'], pad: 'X', men: SHIELD, title: 'Shove', text: 'With the whole shield. It opens a man who only hides.' },
  { action: 'hook', keys: ['KeyQ'], pad: 'Y', men: ['thraex'], title: 'Hook his shield', text: 'The bent blade catches the rim and pulls the shield aside.' },
  { action: 'net', keys: ['KeyF', 'KeyL', 'Middle'], pad: 'X', men: ['retiarius'], title: 'Throw the net', text: 'Hold and let go. Press again to draw it back.' },
  { action: 'dash', keys: ['Space', 'ShiftLeft', 'ShiftRight'], pad: 'A', men: null, title: 'Quick step', text: 'The way you are going, back if you stand. Under a net it throws the net off.' },
  { action: 'yield', keys: ['KeyY'], pad: 'back', men: null, hold: true, title: 'Give in', text: 'Hold. You raise a finger, and the emperor decides.' },
  { action: 'pause', keys: ['Escape'], pad: 'start', men: null, title: 'Pause', text: '' },
];
// The same with fingers (src/touch): what the screens say when document.documentElement.dataset.hand is 'touch'.
const TOUCH = { look: 'Drag', move: 'Left thumb', cut: 'Cut, and swipe', gather: 'Hold Cut', thrust: 'Thrust', cover: 'Shield', ward: 'Ward', behind: 'Shield + Thrust', feint: 'Shield', shove: 'Shove', hook: 'Hook', net: 'Net', dash: 'Step', yield: 'Give in', pause: 'Pause' };
for (const c of CONTROLS) c.touch = TOUCH[c.action] ?? '';
