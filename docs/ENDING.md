# The ending: from the last blow to the last picture

Goal: the level of the best and most expensive games, and historically exact. About AD 95, Domitian in his box. Letters: A attested, R reconstructed, S assumed.

## Ideas that everything serves
1. **One man's life hangs in the air, and 40,000 people decide aloud.** The house is the main actor. You see its mind before the emperor moves: cloths wave for him, or few do.
2. **Never out of his own eyes.** No outside camera, no black bars. On his knee the player sees shins, a sword point, a staff, and far up the box. The look may be drawn somewhere when the mouse rests; the player can always look elsewhere.
3. **Silence is the loudest sound.** Noise, then hush for the box, then the answer, then the release of it.
4. **Weight and fatigue.** Nobody is quick now. Breath, blood, trembling, sand on the knees.
5. **No show of cruelty.** The blow is one thrust, short, unavoidable to feel, not enjoyed.
6. Never: thumbs, morituri, hooks, Charun, titles of referees, triumphal music.
7. **Quick for who wants it.** After the answer Enter or pad A brings the end. No waiting without something happening.

## Beats (`bout.beat`, event `beat` {name}); seconds are a first guess (S)
From before the hush until the blow a wedge of 20 degrees to either side of the emperor and of the other man stays free of everybody (`clear`, `place`, `round` in src/fight/attend.js); palm bearer and helper wait behind the player.

| beat | from | what |
|---|---|---|
| fall | 0 | the blow that ends it, time slows for a moment, he goes to his knee; the house roars |
| appeal | 1.3 | the referee comes between and takes the winner's arm; shield down, finger up |
| house | 5 | it shouts: cloths wave, by share; two parties shout against each other when it is divided |
| box | 9.5 | a crier beside the box calls for silence (event `crier` {at}); hush runs round the bowl; all look to the box; the emperor leans, stands up, comes forward on his step before the dark cloth and stands there before the answer |
| answer | 13.3 | his whole body says it, the words come 1 s later: right arm straight out to the side with an open hand = let go; he turns his back, goes and sits = refused (S). Lasts 2.8 |
| mercy | 16 | referee lifts the staff, the beaten man breathes out, gets up, is helped, goes |
| refusal, offer, order, blow, dead | 16 | hush; he offers his neck; the winner is told; one thrust, or he stands still; the body; it stays quiet, then a low sound; carried off on a bier |
| doubt | | instead of blow, dead: the winner does not strike. The referee points to the man again, the crowd is silent, all look to the emperor; after 5 s he lets it pass (S), then mercy and way: no palm |
| palm | | palm and money are handed over; helmet stays on. The men with them set out during `house`, so nobody waits |
| lap | | the winner goes where he likes with the palm; the house answers where he comes ("ran about with the palm as winners do", Suetonius, Caligula 32). 14 s, every 4 to 5 s something in the stand to which he is coming |
| way, gate | | the long way over the sand is left out: his eyes close for a second (`bout.blink`), then he is a few steps before the gate. Out through the gate into the dark passage, noise falls behind; `curtain` |
The beaten player who is let go: helped up, walks to the other gate, some clap, some do not look. The killed player: sees the sand, the feet, then the man, his hand and the point; at the blow a jolt and no more sound, his head sinks for about 1.4 s, about two seconds of sand and feet, one slow fade (3.6 to 5.2 s), `curtain` 6.2 s after the blow. A draw: both raise the hand, two palms, both go.

The last blow (S): the winner goes round to the sword side of the kneeling man, about 40 degrees beside his breast, his board hangs along his left side. The beaten man turns his face away and lifts his chin (Seneca, letters 30.8: he offers his throat and guides the blade). The point waits 28 cm before the throat, goes in on a straight line, stays 0.4 s, is drawn out in 0.8 s. Numbers: `LAST` in src/fight/ending.js.

## Parts
| file | what | runs in node |
|---|---|---|
| src/fight/ending.js | the course: who does what and when, men, referees, attendants, result | yes |
| src/ending/index.js | joins the listeners; hooks in play.js | |
| src/ending/eyes.js | camera and look of the player in the ending | |
| src/ending/box.js | the emperor and his box: figure, gestures `ctx.ending.part('box').act('wait' 'look' 'stand' 'grant' 'refuse' 'sit')`, `.at` [x,y,z] of his head | |
| src/ending/house.js | what the audience does: reactions of ctx.crowd, waving cloths by `bout.share`, answer to the lap | |
| src/ending/things.js | palm, purse, crown, wooden sword in hands; the bier and the man on it | |
| src/ending/voices.js | sound of the ending, through ctx.sound only | |
| src/ending/words.js | what is spoken in the ending, through ctx.voice only: who, when, how long at most. `node tools/voice/voice_check.mjs` tries it | |
| tools/hero/moves_end.py, assets/hero/end.bin, end.json | movements for it | |
| tools/ending/film.mjs | pictures of every ending: his eyes and an onlooker | |

## Movements that the course may ask for (`all/...` for every man; always check `man.M.clips[name]`, fall back to what exists today)
`all/breathe` loop: on one knee, head down, spent. `all/pleaHigh` loop: finger raised, looks up to the box. `all/relief` once: told he may live, sinks, breathes out. `all/helped` once: gets up from the knee with help at his left arm. `all/offer` once and `all/offerHold` loop: upright on both knees, chin up or head bent to give the neck, hands low or behind. `all/collapse` once, `all/collapse2` once: other ways to fall dead than takeblow, ends lying; `all/lieback`, `all/lieside` poses. `<kind>/deathblow2` once: a second form of the thrust, down behind the collar bone. `all/takeThing` once: right or left hand goes out and takes something (field `meet`: moment). `all/palmHigh` loop, `all/palmWalk` loop, `all/palmRun` loop: palm raised in the free hand. `all/salute` once: arm raised to the box. `referee/grant` once: staff lifted, other hand up. `referee/holdArm` loop: hand on the winner's arm. `staff/bierFront`, `staff/bierBack` loops standing and walking (`...Walk`): two men carry a bier, hands at hip height. `staff/lift` once: both stoop and take the poles. `staff/offerThing` loop: holds out a tray or bag. `box/sit` `box/look` `box/lean` loops, `box/rise` `box/grant` `box/refuse` `box/down` once.
