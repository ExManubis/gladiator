# The career

One man in the emperor's school beside the Colosseum, late summer AD 93 to December 96. Between two games: weeks in the school in three parts, wounds that heal slowly, money, men who come back, one thing that happens. It ends with the wooden sword or on the sand. A dead man stays dead: his stone is kept, and a new man takes the cell.

| File | What |
|---|---|
| `src/career/life.js` | rules, calendar, other men, record, store (`localStorage`, key `colosseum career`). No DOM, no three.js |
| `src/career/events.js` | what happens in the school: `{ test, text, a: [button, line, run], b, again, weight, at }` |
| `src/career/more.js` | more events in the same form: the man who came on the same day, and others |
| `src/career/evening.js` | the evening before the games, the choice after the murder, the trace of the last man |
| `src/career/words.js` | what is said after each part of the weeks |
| `src/career/screens.js` | the screens, and the way into the bout and back |
| `src/career/shots.js` | the pictures behind the screens: the evening before, after a win, after a loss, the wooden sword; built by `src/ui/stage.js` |
| `src/career/pairs.js` | two names on the steward's tablet: the usual man, or a harder one (he killed a friend, he beat you) for double pay and more fame. The harder name wins the sword less often but sooner: 35 % of lives against 49, and 15 % against 1 before the last games (simulated) |
| `src/career/stone.js` | the carved gravestone, on a canvas |

Chance is kept in the save, so reloading does not change what comes. No experience points and no loot: he gets better breath, scars, a name, and people.

## Into a bout: `ctx.fight.start(kind, level, opts)`

Without `opts` nothing changes. All fields are optional but `done`.
- `foe` kind of the other man (false comes back if his body is not loaded yet), `skill` 0..1, `trained` 0..1, `style` what it changes in STYLES of src/fight/mind.js
- `names` `{ me, foe }`, `cards` `{ me: [fights, wins], foe: [fights, wins] }`, `day` `{ title, last, sword }`: last pair of the day; whether the wooden sword is due
- `wounds` `{ part: 0..1 }` still open from before, `strength` 60..100, `promise` both gave their hand not to strike: the other man keeps it, the player may break it
- `yielded()` once, when the player has given in: from then on leaving the bout counts as a loss
- `done(report)` once, when the bout is over; `{ left: true }` when it was left half way

`report`: `{ winner: 'me' | 'foe' | null, how, released, killed: 'me' | 'foe' | null, spared, favour 0..100, share, time, wounds, strength, warnings, gaveIn, palm, gifts, sword (undefined: the bout does not decide it), foeKind }`. What `done` gives back goes to `hud.over({ career: { go(), label, lines, foe } })`.

A lesson: `ctx.school.enter({ kind, name, lesson, done(report) })`, report `{ lesson, passed, score }`, or null when it was left early. Without `ctx.school` there is no such button.

The career triggers `career.order`, `career.oath`, `career.record`, `career.trainer`, `career.doctor`, `career.eve`, `career.sword` and `career.died`. The herald reads the record and a comrade reads the epitaph using `{ name, kind, card }`. Leaving the page stops its speech. See [the cast and coverage](VOICE-MAKING.md).

## What is known

A attested about AD 95, R reconstructed, S assumed.
- A: the December games of the quaestors, which Domitian brought back and always attended (Suetonius, Dom. 4.1). His murder on 18 September 96 (Dom. 17). Records of fights and wins with v, m, p; men of one school matched; beginners against men of many fights (Pompeii). Barley and ash (Pliny 18.72, 36.203). The oath (Petronius 117; shorter in Seneca, Letter 37). The wooden sword sent down on the sand (Martial, Spect. 31), and men who came back for pay (Suetonius, Tib. 7).
- A, in the events: a laurel instead of a triumph after the Sarmatian war (Suetonius, Dom. 6.1), three gold pieces a year more for the soldiers (Dom. 7.3), Domitian's portraits torn down and the soldiers' grief (Dom. 23.1), men killed at noon without shield or helmet (Seneca, Letter 7), the Suebian knot (Tacitus, Germ. 38). The woman's names are common ones of slaves and freed women in the inscriptions of Rome.
- Later evidence: the share a fighter kept and the price classes (decree of AD 177), three years for condemned men (Ulpian; here used for all), the cap of a free man two years after that, the public dinner (Tertullian, Apol. 42, of men who fight beasts; a last meal already in Petronius 26 and Plutarch, Mor. 1099B), burial clubs with such a sum (Lanuvium, AD 136), most gravestones.
- S: that the school beside the amphitheatre and its passage were finished by 93; every day of the games (December after a calendar of AD 354), every sum, every healing time, every event, a promise between two men, the palm on the stone.
- Names come from walls, poems and one undated list, and are lent to other men. The numbers beside them there are not used.

## Checks

    node tools/career/lives.mjs 4000          whole lives without a picture: nobody is stuck, every end is reached (`ways`: what each way to spend the weeks is worth)
    node tools/career/events_check.mjs 2000   every event comes, no text is too long
    PORT=5240 node tools/serve.js             then:
    node tools/career/pictures.mjs            every screen, and whether anything overlaps (END=dead, TEXT=1.3)
    node tools/career/again_check.mjs 0       on the stage, with the arrays emptied as in the page: does every bout begin, and has the player an eye, a place and a body of his own? (pairs 0 to 4, side by side)
    node tools/career/page_check.mjs          a career in the real page: about ten minutes
    node tools/career/balance.mjs             real bouts at every stage of a career

The weeks: rest closes wounds and costs breath; training gives breath, but less to a hurt man, and tears open what has not closed; watching does a little of each. The same way each time brings 42 to 47 % of men to the sword, a man who looks ahead 54 % (`lives.mjs 3000 ways`: chances from a curve through real bouts, about one loser in four dying). Middling lives: 48 %. Held back by the doctor: once.

Difficulty by that curve: about 82, 63, 52 and 51 % won at bouts 1, 5, 7 and 9. No person has been measured.

## Taking over

**How a career runs.** Title, "Career" (`screens.js` opens the right screen for the state of the save): a name and a kind of fighter, the oath, then ten games. Before each game: three parts of weeks (rest, train, watch), at most one event, two names on the tablet, the evening before. Then `fight()` in `screens.js` starts the bout with `life.js: bout(S)` as `opts`, and `done(report)` goes into `life.js: fought(S, r)`, which writes the record once. After it: the school again, his stone (`end: 'dead'`), or the wooden sword (`end: 'sword'`). All of the state is one plain object `S`; a damaged save is cleaned in `load()`.

**Rules that hold it together**
- `life.js` decides, `screens.js` only shows. Every random choice goes through the roll kept in `S`.
- Leaving a bout does not count, unless he has given in (`S.down`): then `settle()` books the loss, also after a reload.
- No dates AD on the screen, only the emperor's years. No experience points, no loot. Every guess is marked S above.
- A new event goes into `more.js`; run `events_check.mjs` afterwards. A change of a sum, a wound or a chance: run `lives.mjs`, and again with `PICK=hard` and `PICK=usual`.

**Traps in testing**
- `page_check.mjs` needs about 5 GB and 3 minutes to load: one at a time. Its cases can be chosen: `page_check.mjs /tmp/out left,won,sword,died`; keep `sword` before `died`. `PICS=0` leaves most pictures out. Its ends are forced: no bout is really fought in it.
- The page empties arrays that the graphics card has (`src/tidy.js`), the stage only with `?tidy`. Code that reads a geometry after loading works on the stage and fails in the page; the men of the arena are spared for that reason.
- The first entrance with each man lasts about 80 s if nobody walks; `opts.intro: 'off'` skips it. The last screen hears no key in its first second, on purpose.

**Open**
- The difficulty was measured before the new blows, the quicker hands and the opponent who can be read (`docs/BLOWS.md`). The curve in `life.js` and all shares above need measuring again: `balance.mjs` first, then `lives.mjs`.
- `page_check.mjs` last ran before those changes too: all cases named above passed.
- No person has played a career to its end. Not tested: WebGPU, the gamepad in these screens, sound by ear.
- The spoken lines are asked for, but are silent until there are recordings.
- Ideas: more use for money; more variety in the lines after training; each origin's own event by the third games at the latest.
