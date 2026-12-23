# First-person melee: design brief

[S#] = sourced, list at the end. [E] = estimate or inference of this study. Times in ms. Most pages were read through an automatic extractor: check a number at its source before quoting it publicly.

## 1. Numbers by game

| Game, attack | Windup | Release | Recovery | Combo |
|---|---|---|---|---|
| Mordhau short sword cut / stab [S1] | 475 / 475 | 425 / 350 | 700 | 675 / 700 |
| Mordhau dagger cut / stab [S1] | 400 / 425 | 400 / 350 | 700 | 625 / 650 |
| Mordhau spear stab [S1] | 650 | 350 | 700 | 925 |
| Chivalry 2 short sword slash / stab [S2] | 125 / 225 | 400 / 300 | 650 | |
| Same, heavy [S2] | 475 / 575 | | | |
| Chivalry 2 spear stab, light / heavy [S2] | 350 / 700 | 350 | 900 | |

S1 is an old wiki revision. S2 warns that its values may not match patch notes; heavy windup includes a 350 hold.

| Rule | Value |
|---|---|
| Mordhau miss recovery | 400 dagger, short sword; 600 shortspear, later 400, then +50; 800 long spear [S3, S4, S6] |
| Mordhau parry | about 333 active [S7]; whole parry 950 [S5]; shields +100 to +150 window [S6] |
| Mordhau feint | closed in the last 50 of windup [S7]; later 25 more [S4] |
| Mordhau longest cut release | 525 to 500, to reduce float [S5] |
| Chivalry 2 riposte / counter protection | about 500 / 400 [S8] |
| Chivalry 2 combo windup | 200-250 rapier, one-handed spear [S9] |
| For Honor | 400 attack: 300 visible; 200 left to react after a 100 guard switch [S10] |
| Hitstop, fighting games | 8 / 12 / 16 frames light / medium / heavy (133 / 200 / 267 at 60 fps), an example [S11] |
| Hitstop, Nijman's talk | about 20 [S12] |

**Not found:** turn caps in degrees, input buffer in ms, hitstop in ms for any of the named first-person games, default combat FOV, any Vermintide 2 or Dark Messiah timing. No official KCD2 windows. Guide-site figures (0.15 s and 0.4 s for master strike) are unsourced and contradict each other.

### KCD2 against KCD1
- **Fewer directions.** Five became four; polearms generally three [S13].
- **One attack button.** Three buttons "felt too cumbersome". Zone and weapon now decide stab or slash [S14].
- **Fewer guards, on purpose.** Fewer zones allowed fewer guards, "leading to a much smoother transition between attacks and blocks" [S14].
- **Perfect block.** Press as the green shield shows; no extra stamina cost [S15]. Blocking is more forgiving, and the wrong side is what gets punished [S13].
- **Master strike.** Attack from the side opposite the incoming blow during the same green cue; swords only [S16]. In KCD1 it was an early block press followed by an automatic riposte [S17]. The change was made because defence beat everything in KCD1 [S13].
- **Combos.** Usually three directional inputs, each entered after the previous blow lands [S18].
- **Criticism.** "Not the most responsive or accurate"; good-looking hits failed to register [S19]. Inputs "feel sluggish" early on [S20].

## 2. What makes blows feel instant

1. **Movement on the next frame, not a short blow.** Mordhau works with a 400-650 windup. Damage may come later than the response [E].
2. **The player owns the hold.** Chivalry 2 heavies are held; its lights start in 125-225 [S2]. In draw-hold-drive-back, letting go must start the drive with no leftover draw [E].
3. **Chains skip the return.** Mordhau's cut combo (625-675) is shorter than recovery plus a new windup (about 1,100-1,175) [S1]. The next draw should start from where the blade ended.
4. **Queued orders.** Chivalry 2 improved queuing for follow-up parries, attacks and dashes [S21]. In Vermintide 2 a fast second swing could cancel the first before its hit registered [S22]. Buffer the order, but never cancel a live hit.
5. **Long release reads as float.** Mordhau shortened release and lunge for this reason [S5].
6. **Mouse during the drive matters.** Turning into a cut lands it sooner, turning away delays it [S8]. Without a cap this becomes spinning.

## 3. Body and camera

- **Turn from the ground up.** Chivalry 2 passes mouse turn through ankles, knees and hips, so the body builds torque instead of spinning "like a top" [S23].
- **Weapon follows the view with life.** Vermintide 2's weapon leads the motion when aim moves quickly in a heavy charge, and walking with block up has its own animation [S24].
- **Author for the lens.** Dark Messiah exaggerated first-person moves and moved arms, torso and head separately by pitch; a wider FOV meant redoing the animations [S25]. Zeno Clash's apparent collision bugs were often misses that looked like hits [S26].
- **Shields:** Mordhau reduced first-person shield cover [S5].
- **Do not shake the camera freely.** Avowed avoids it as disorienting and shakes the HUD instead [S27].
- **Never take the view from the player.** Vermintide's animator dropped a real deflect-and-counter because it would take control away [S24].

## 4. Impact

- **Stop at contact, scaled by weapon and result.** Avowed tunes hitstop per weapon [S27]. The victim shakes strongly, the attacker barely [S12].
- **Not too long.** A VR study found that hitstop with vibration improves impact, but long stops reduce the sense of agency [S12]. First person should sit well below fighting-game values [E].
- **The victim sells the blow.** Vermintide began with one hammer and worked on hit effects, stagger and enemy reactions until it felt right, then repeated this per weapon [S28]. Reactions depend on weapon and angle [S29].
- **Different endings.** Flesh, shield, parry and miss each need their own blade motion and sound. [E]
- **Forgive near misses.** Dark Messiah enlarged hit zones so a close thrust counted [S25].

## 5. Readable duel

- Reaction averages about 325-350 in the player groups cited by one study; three choices roughly double the one-choice time [S30]. Four directions must therefore be readable **before** the drive.
- Mordhau smoothed enemy view movement during windup, because "wiggle" hid the attack [S31], and made stabs more readable, less instant [S6].
- Show the side in the whole body: shoulder, hip, feet, then blade. The shield must not hide the sword hand [E].
- Defence needs a limit. KCD2 weakened the universal counter [S13]; Mordhau made shield walls costlier and reduced defensive buffering [S4, S31].

## 6. Targets for us, ordered by effect

All values are estimates to test, based on the reason given.

| # | Target | Reason |
|---|---|---|
| 1 | First visible hand movement on the next rendered frame (17), clear by 50 | Stiffness starts as late response |
| 2 | Drive starts within one frame of release. If released early, finish a minimum draw: dagger 150, sword 200, trident 300 | Between Chivalry 2 light and Mordhau |
| 3 | Drive, start to end: dagger 280, sword 340, trident thrust 320. Contact at 40-60%. Never above 450 | Long release floats |
| 4 | Buffer one order for 200, latest wins; run it at the first legal frame, after contact is resolved | Avoids lost orders and phantom swings |
| 5 | Chain: next draw leaves from the blade's end pose; blow to blow 600-700. Back after hit 350-450, after miss 450 dagger, 550 sword, 700 trident | Chains must beat reset; misses must cost |
| 6 | Hitstop on blade and victim only: flesh 50, heavy or kill 80, shield 65, perfect parry 90. Mouse look never stops | Weight without lost agency |
| 7 | Victim reacts on the contact frame: 100 snap along the cut, 300-450 stagger with a foot step | The victim sells the blow |
| 8 | Hips lead by 40-60, then shoulder, hand, blade tip. Never start all joints together | Torque instead of a rigid prop |
| 9 | Turn cap during the drive only: sword 240°/s, dagger 300, trident 160; ease in over 80. Free look in draw and hold | Stops spinning, keeps aim |
| 10 | Weapon lag behind view: at most 4°, settled in 120, slight overshoot | Life without loose aim |
| 11 | Camera: roll at most 1.5°, pitch kick 1° on hit and 2° when struck, back in 150. No random shake | Limits disorientation |
| 12 | FOV 75° vertical, adjustable; at most 2° change; low guard and shield under 25% of the screen | Arms and enemy side stay visible |
| 13 | Parry active 330, first 150 perfect; shield +100; failed parry recovery 450 | Near Mordhau |
| 14 | Perfect parry gives a 500 riposte window. A counter needs the opposite side and costs stamina | KCD2's lesson: reward, not automatic win |
| 15 | Opponent draw 500-650 with the side clear in the first 150; hold varied by 0-300; no direction change in the last 75 before the drive | Four-way reading; feints stay fair |
| 16 | Choose direction from the last 80-120 of mouse travel, small dead zone, 10° stickiness at borders; keep the last side if unclear | Prevents wrong-side cuts |

**Build order:** tune the short sword against one opponent through rows 1-8 before other weapons, as Vermintide did [S28].

**Test at 60 fps:** record 240 fps video of input to first movement, release to contact, and contact to victim reaction. Use a fixed simulation step.

## Sources
S1 mordhau.gamepedia.com/Weapons?oldid=3256
S2 chivalry.wiki.gg/wiki/Category:Weapons_(Chivalry_II)
S3 steamdb.info/patchnotes/4423941
S4 steamdb.info/patchnotes/4558861
S5 steamdb.info/patchnotes/5209020
S6 steamdb.info/patchnotes/5572567
S7 mordhau.fandom.com/wiki/Combat?oldid=3196
S8 lr.us.psf.lt/r/Chivalry2/comments/kgjkvc/the_punishherrs_melee_combat_guide_text_version/ggj1lhv/
S9 mp1st.com/news/chivalry-2-update-1-015-rides-out-today-for-combat-changes-this-march-29
S10 ubisoft.com/en-us/game/for-honor/news-updates/9OPowoU28h2YRO8zSvw5z/testing-grounds-how-attacks-are-changing
S11 game.capcom.com/cfn/sfv/column/131545?lang=en
S12 wikidocs.net/461505 (secondary: cites Nijman, Sakurai, Ban & Ujitoko)
S13 sameteem.com/threads/how-kingdom-come-deliverance-2-evolves-its-combat.28866/ (repost of an article)
S14 wccftech.com/kingdom-come-deliverance-2-qa-half-of-the-voiced-lines-arent-related-to-the-story-at-all/
S15 beebom.com/how-to-block-parry-dodge-riposte-in-kingdom-come-deliverance-2/amp/
S16 gamepressure.com/kingdom-come-deliverance-2/how-to-perform-a-master-strike/z71179e
S17 kingdomcomedeliverance.wiki.gg/wiki/Master_Strike
S18 pcgamesn.com/kingdom-come-deliverance-2/combat-combos
S19 gamesradar.com/games/rpg/kingdom-come-deliverance-2-review-even-if-some-friction-can-lead-to-frustration-its-realization-of-medieval-life-remains-utterly-absorbing
S20 purexbox.com/reviews/xbox-series-x/kingdom-come-deliverance-2
S21 gamewatcher.com/chivalry-2-patch-notes-update-201
S22 forums.fatsharkgames.com/t/1h-sword-how-phantom-light-swing-works/30221
S23 wccftech.com/chivalry-ii-interview-with-torn-banner-studios-steve-piggott-and-alex-hayter
S24 vermintide.com/news/dev-blog-animating-the-grail-knight
S25 gamedeveloper.com/pc/gdc-arkane-s-colantonio-takes-on-first-person-melee
S26 gamedeveloper.com/design/5-tips-for-first-person-face-punching
S27 pcgamer.com/games/rpg/if-youve-been-worried-about-avowed-not-looking-punchy-enough-obsidians-combat-designer-has-a-hitstop-animation-superpower-that-might-reassure-you
S28 pcgamer.com/games/action/vermintides-developers-only-realized-they-were-wading-into-a-cursed-subgenre-after-they-started-making-a-first-person-melee-game-i-was-so-scared
S29 pcgamer.com/obsidians-next-big-rpg-avowed-is-looking-to-vermintides-masterclass-in-having-a-sense-of-hitting-and-impact-to-make-its-first-person-sword-swinging-feel-weighty
S30 web.cs.wpi.edu/~claypool/papers/reaction-time/paper.pdf
S31 steamdb.info/patchnotes/6538700
