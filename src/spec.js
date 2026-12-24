// Every dimension of the model, in metres, with its evidence grade.
// Change a number here and the building is rebuilt from it.
//
// Grades: A attested, R reconstructed, D disputed, S assumed (a guess for the model).
// Source of the graded facts: docs/reference.md

// The corrections of December 2026 (surveys by Trevisan, Beste and Rea 2022, the section of 1888 and the plan of 1877) are
// worked in. "Calc" marks a number that only makes the section close; it is not evidence.

// ---------------------------------------------------------------- plan
export const PLAN = {
  outerLong: 189.1, outerShort: 156.4,   // A  Wilson Jones
  arenaLong: 82.6, arenaShort: 49.9,     // D  Wilson Jones; others give 79-87 x 47-54
  centreRatio: [3, 4],                   // D  arc centres on a 3-4-5 triangle; within 0.19 m of Trevisan's four-centre oval
  bays: 80,                              // A
  axialBay: 7.3,                         // A  survey of 1992: 7.39 on the column centres
};
export const DEPTH = (PLAN.outerLong - PLAN.arenaLong) / 2; // 53.25, same on both axes

// ---------------------------------------------------------------- outside wall
export const FACADE = {
  baseSteps: [[0.20, 0.425], [0.18, 1.02]],          // A  height, depth
  storeys: [10.50, 11.85, 11.60, 13.90],             // A  Colagrossi
  arch: [[4.20, 7.05], [4.20, 6.45], [4.20, 6.40]],  // A  width, height
  axialArch: 4.9,                                    // S
  pierDepth: 2.70,                                   // A
  parapet: 1.0,                                      // A
  windowBig: [1.72, 2.57], windowSmall: [1.30, 0.90],// A
  bracketsPerBay: 3,                                 // A
  mastAbove: 10.5,                                   // R  10-11 m
  columnDiameter: 0.88,                              // R  Trevisan, 1.5 Roman feet radius
  shieldDiameter: 2.2,                               // S
};
export const BASE = 0.38;                            // top of the two base steps
// Storey lines of the outside wall (top of each cornice). The floors inside lie higher, see FLOOR.
export const L1 = BASE;
export const L2 = L1 + FACADE.storeys[0];
export const L3 = L2 + FACADE.storeys[1];
export const L4 = L3 + FACADE.storeys[2];
export const TOP = L4 + FACADE.storeys[3];

// ---------------------------------------------------------------- floors inside
// The section of 1888 puts them level with the top of the pedestal courses outside, so that the arches stand on the pedestals.
export const FLOOR = {
  two: 13.0,                                         // R  +-0.4
  twoUpper: 19.2,                                    // R  +-0.7  the inner corridor of the second storey is split in two levels
  three: 24.45,                                      // R  +-0.7
  colonnade: 37.9,                                   // R  +-0.7
  mezzanine: L1 + 6.7,                               // R
};

// ---------------------------------------------------------------- ring corridors
// d = distance inwards from the outside wall face. From Trevisan's surveyed curves, checked on the plan of 1877 and the section of 1888.
export const RING = {
  I:   [2.70, 7.66],     // R  4.96 m wide. Platner and Ashby give 5.80
  II:  [10.20, 14.02],   // R  3.82 m wide. Platner and Ashby give 4.50
  wall3: 14.90,          // S  back of the wall behind corridor II
  thin: 9.00,            // R  on the third storey the second wall is thinner (plan of 1877); the figure is S
  mezzanine: [25.80, 28.90], // R  small rooms at the head of the lower stairs
  III: [30.35, 34.20],   // R  3.85 m wide
  IV:  [44.06, 47.59],   // R  3.53 m wide
  V:   [50.55, 52.20],   // A  1.65 m wide
};
// Vaults: height of the springing above the floor, and rise. All R, read from the section of 1888 unless noted.
export const VAULT = {
  I: [8.9, 2.7], II: [9.0, 2.2],                     // R  +-0.4
  twoI: [7.9, 2.5], twoII: [3.6, 1.8], twoUpper: [2.7, 1.3], // R  +-0.7; twoII is a cross vault on the plan of 1877
  threeI: [4.45, 2.6],                               // R  +-0.7  cross vault
  threeII: [2.75, 2.2],                              // S  as high as the timber seats above allow
  III: [10, 2.2],                                    // R  +-0.4
  mezzanine: [3.3, 1.3],                             // R
  IV: [2.75, 1.3],                                   // S  must stay below the seats, y 4.9
  V: [2.05, 0.5],                                    // S
  attic: [2.3, 1.4],                                 // R  +-0.7
};
export const V_FLOOR = L1 - 1.05;                    // A  Beste and Rea n. 23
export const ARENA_Y = V_FLOOR;                      // R  sand level with corridor V. The ancient level is inferred

// ---------------------------------------------------------------- seating
export const CAVEA = {
  arenaWall: L1 + 2.20,                              // D  2.20 m above corridor IV, about 3.25 m above the sand. Golvin gives 3.60 in all
  arenaWallThick: 1.05,                              // A
  podium: { rows: 5, tread: 1.03, rise: 0.34 },      // R  5.15 m deep in all; the first step is the top of the arena wall
  walk1: 1.2,                                        // S
  row: 0.73, sit: 0.43, rise: 0.44,                  // R  Beste and Rea: 31 degrees; the rise is Calc
  primum: 12,                                        // D  Bomgardner. 8 is a minimum from the Arval record, see NOTES.md
  walk2: 1.3,                                        // S
  imum: 10, walkIn: 1.10, imum2: 9,                  // D  19 rows after Bomgardner; the split by a walkway is S
  walk3: 1.36,                                       // S
  summum: 7,                                         // D  Bomgardner
  divider: 0.95,                                     // R  low wall between two zones
  highWall: 5.0, highWallThick: 0.9,                 // R, S
  walk4: 1.1,                                        // S  on top of the high wall
  wood: 11,                                          // A as a minimum, R as the count
  aisleWidth: 1.1, woodAisle: 0.8,                   // S
};
// Where things stand within one quarter. Bays are counted from a long-axis entrance (0) to a short-axis entrance (20).
// All R, from the plan of 1877 as unrolled in December 2026, except where noted.
export const LAYOUT = {
  pairs: [[2, 3], [7, 6], [11, 10], [15, 14], [18, 17]], // first the stair up from the ground, then the one on to the second storey
  straight: [4, 8, 12, 16],                          // one long stair, second storey to corridor III
  open: [5, 9, 13],                                  // open passages to corridor III
  exitLow: [5, 9, 13, 17],                           // from corridor III into the lower zone
  exitHigh: [5, 9, 13, 18],                          // from the second storey into the middle zone. The plan has 4 for 5, but the long stair is there
  throughLow: [7, 11, 15, 0, 20],                    // stairs through all rows of a zone: these part the 16 wedges
  throughHigh: [6, 11, 15, 0, 20],
  turning: [2, 7, 11, 15],                           // S  second storey to the upper level of its inner corridor
  ringUp: [2.2, 8.0, 12.4, 16.6],                    // R  small stairs on to the third storey; the form is S
  toWood: [6, 11, 15, 0, 20],                        // R  double stairs to a door in the high wall and on to the wooden seats
  threeDoors: [0, 1, 4, 5, 6, 7, 8, 11, 12, 15, 16, 19, 20], // S  third storey, doors between its two corridors, clear of those stairs
  toColonnade: [9],                                  // S
  senators: [2, 11, 15],                             // R  corridor IV to the podium, 12 in all
  box: 18,                                           // R  stair beside each box
  toIV: [4, 8, 12, 16],                              // S  passages III to IV. The plan has them at 5, 9, 13, 17, where the seat exits stand
  toV: 13,                                           // R  down to corridor V
  niches: [10, 12, 14, 16, 17, 19],                  // S  24 niches are A
};

// ---------------------------------------------------------------- stairs
export const STAIR = {
  tread: 0.30, rise: 0.21,                           // S  public stairs
  steepRise: 0.24,                                   // S
  senator: [0.36, 0.20],                             // A  0.36 deep, 0.21 high; 11 steps of 0.20 fill the 2.20 m
};

// ---------------------------------------------------------------- underground
export const HYPO = {
  floor: -7.30,                                      // Calc  walls of 6.30 and about 0.3 of timber below the sand
  inside: 3.1,                                       // R  the oval of 76 x 44 m (A) lies this far inside the arena edge
  wall: 0.90,                                        // A
  central: 4.0,                                      // A  corridor H
  A: 0.60, others: 2.16,                             // A, S  corridors B to G share what is left
  curvedWalls: 3, straightWalls: 4,                  // A today, used for AD 95: 14 walls in all
  niches: 32, shaft: 0.90, nicheHeight: 2.6,         // A
  lifts: 28, liftSize: 0.9,                          // R, S
  platforms: 20, platformSize: [2.5, 2.9],           // R, S
};

export const SHEET = 4;                                 // m of u kept for one slab of the arena wall, so that the shader can tell the slabs apart

// ---------------------------------------------------------------- finish of the inside, all S unless noted
export const FINISH = {
  columnRadius: 0.38, columnHeight: 8.2,             // R  +-0.7  upper colonnade: capitals end at y 46.1
  boxColumn: [0.24, 4.6],                            // S  radius, height
  numberHeight: 0.33,                                // A
  gateHeight: 3.0,                                   // S  leaves of the two long-axis gates
  posticHeight: 1.95, posticWidth: 1.1,              // S  four small doors from corridor V, the doors are A
  winchDrum: 0.24, winchBar: 0.92, winchOffset: 1.6,// S  metres; offset along the corridor from the lift
  winchDeck: 2.7,                                    // S  height of the upper of the two floors
  cageHeight: 1.15,                                  // S
  joistGap: 0.62,                                    // S
};

// Sun: a morning in early summer. Building east is 22 degrees south of true east (S, to be checked).
export const SUN = { elevation: 52, azimuth: 118, axisBearing: 112 };

// ---------------------------------------------------------------- parts
// What the crosshair tells you about each piece. The index is baked into the geometry.
export const PARTS = [
  ['Pavement', 'A', 'Travertine paving, 17.5 m wide.'],
  ['Outside wall', 'A', 'Storey heights and arch sizes are measured. The exact curve is a guess.'],
  ['Half-columns', 'S', 'The orders are attested: Tuscan, Ionic, Corinthian. Diameters and mouldings are guesses.'],
  ['Cornices', 'S', 'Positions follow the measured storeys. The profile is simplified.'],
  ['Top storey', 'A', 'Solid wall with 40 large windows and pilasters.'],
  ['Bronze shield', 'S', 'Shields are attested by a coin of Titus. Size and design are guesses.'],
  ['Statue', 'S', 'Coins show a statue in each arch. The statues are modern reconstructions. Their appearance is unknown.'],
  ['Mast bracket', 'A', 'Three in each bay, 240 in all.'],
  ['Mast', 'R', 'About 10.5 m above the cornice.'],
  ['Entrance number', 'A', '0.34 m high, cut in and painted red. XXIII to LIIII survive. They run anticlockwise from I, just east of the south entrance.'],
  ['Ring corridor', 'R', 'Width after Trevisan\u2019s survey. The vault follows the section of 1888, good to about 0.4 m below and 0.7 m higher up.'],
  ['Ring corridor', 'R', 'Place and width after Trevisan\u2019s survey and the plan of 1877. The finish of the walls is a guess.'],
  ['Service corridor', 'A', '1.65 m wide, about 1 m below the senators\u2019 corridor.'],
  ['Niche', 'A', 'One of 24. The size is measured, the spacing is a guess.'],
  ['Passage', 'R', 'Placed bay by bay after the plan of 1877.'],
  ['Stair', 'R', 'Placed after the plan of 1877. The number and size of the steps are worked out from the floor heights.'],
  ['Senators\u2019 stair', 'A', 'One of 12, about 2 m wide. Their places follow the plan of 1877.'],
  ['Arena wall', 'D', '3.25 m above the sand, after Beste and Rea. Golvin gives 3.6 m.'],
  ['Barrier', 'R', 'Some protection is likely. Its form is a guess.'],
  ['Senators\u2019 steps', 'R', 'Five broad marble steps for movable seats.'],
  ['Lower seating', 'D', 'Marble rows for equestrians. 12 rows after Bomgardner. Other counts run from 8 to 20.'],
  ['Middle seating', 'D', 'Stone rows for citizens. 19 rows after Bomgardner. The walkway that splits them is a guess.'],
  ['Upper seating', 'D', 'Stone rows for poorer citizens. 7 rows after Bomgardner.'],
  ['Wooden seating', 'R', 'For women and the poorest. At least 11 rows are attested. How they were built is a guess.'],
  ['Walkway', 'S', 'Walkways divided the zones. The widths are guesses.'],
  ['Stair between seats', 'R', '16 wedges in each stone zone, 14 on the podium. The width of the stairs is a guess.'],
  ['High wall', 'R', 'About 5 m high, with doors and windows. Its exact place is a guess.'],
  ['Upper colonnade', 'D', 'Grey granite and green-veined marble shafts. Many surviving pieces are later than AD 217. Height after the section of 1888.'],
  ['Emperor\u2019s box', 'D', 'Placed north after Beste and Rea. The canopy is a guess.'],
  ['South box', 'D', 'For high officials. The canopy is a guess.'],
  ['Arena floor', 'A', 'Sand on timber. The plank layout is a guess.'],
  ['Trapdoor', 'R', 'A ramp from one of the 28 lifts comes up here. The positions are guesses.'],
  ['Service stair', 'S', 'We added this stair so you can explore below the arena. The Roman route is unknown.'],
  ['Underground wall', 'S', 'Tuff, 0.9 m thick and about 6.3 m high. The 14 walls are those seen today. The layout in AD 95 is uncertain.'],
  ['Underground floor', 'A', 'Herringbone brick, about 6.6 m below the sand. The depth is worked out from the walls.'],
  ['Lift', 'R', 'One of 28, all in this corridor. The size, about 0.9 m, and the spacing are guesses.'],
  ['Awning', 'S', 'The awning’s rigging is unknown. Press V to hide the awning.'],
  ['Boundary stone', 'A', 'About 1.75 m high and 3.4 m apart. The width and the shape of the holes for barriers are guesses.'],
  ['Surroundings', 'S', 'Rough volumes only. Positions are approximate.'],
  ['Entrance porch', 'R', 'Paired columns and a base for a four-horse chariot, left empty here. Details are guesses.'],
  ['Oil lamp', 'S', 'We added lamps for visibility. Their number and placement are uncertain.'],
  ['Closed passage', 'S', 'The tunnel to the gladiator school. Its state in AD 95 is uncertain.'],
];
export const PART = {
  paving: 0, facade: 1, column: 2, cornice: 3, attic: 4, shield: 5, statue: 6, bracket: 7, mast: 8, numeral: 9,
  ringA: 10, ringS: 11, ringV: 12, niche: 13, passage: 14, stair: 15, senStair: 16, arenaWall: 17, fence: 18,
  podium: 19, primum: 20, imum: 21, summum: 22, wood: 23, walk: 24, aisle: 25, highWall: 26, colonnade: 27,
  boxN: 28, boxS: 29, sand: 30, trap: 31, service: 32, hypoWall: 33, hypoFloor: 34, lift: 35, awning: 36,
  cippus: 37, city: 38, porch: 39, lamp: 40, closed: 41,
};
export const GRADE_NAME = { A: 'Attested', R: 'Reconstructed', D: 'Disputed', S: 'Guess' };

// Parts added later. Each gets the next free number.
const addPart = (id, ...p) => { PART[id] = PARTS.push(p) - 1; };
addPart('capital', 'Plain capital', 'S', 'Capitals outside were never carved with leaves or scrolls. The exact shape is a guess.');
addPart('pedestal', 'Pedestal course', 'A', '2.35 m high on the second storey, 1.95 m on the third, 2.10 m on the top. Its mouldings are guesses.');
addPart('archRing', 'Arch', 'S', 'Wedge-shaped blocks. The size of the arch is measured, the number of blocks and the moulding are guesses.');
addPart('figure', 'Arch statue', 'S', 'Coins show a statue in each arch. Who was shown, and the paint, are guesses.');
addPart('rigging', 'Awning ropes', 'S', 'Ropes from the masts to an oval ring. How the awning was rigged is not known.');
addPart('mastTop', 'Mast fittings', 'S', 'Iron bands, pulley and cleat. None have been found.');
addPart('parapet', 'Parapet', 'S', 'Marble parapets with carved plants and hunts were found. These are plainer. Date and places are guesses.');
addPart('paintedNo', 'Painted number', 'A', 'Red numbers about 0.33 m high are known at the gates. The exact spots are a guess.');
addPart('drain', 'Floor drain', 'S', 'Rain was led down through the building to drains. These covers are a guess.');
addPart('stucco', 'Stucco vault', 'R', 'Stucco on these vaults is attested from AD 80, with Dionysus scenes. Only plain frames are shown.');
addPart('door', 'Door', 'S', 'Timber doors with bronze fittings. No door survives. Places and form are guesses.');
addPart('net', 'Roller and net', 'S', 'Not used. A poet describes them in Nero\u2019s amphitheatre, not here.');
addPart('chair', 'Seat of honour', 'S', 'A folding ivory chair of the kind used by Roman magistrates. Its place here is a guess.');
addPart('winch', 'Winch', 'R', 'Turned by eight men on two floors, after the 2015 reconstruction. Its exact place is a guess.');
addPart('weight', 'Counterweight', 'R', 'Lead weights balanced the cage in the 2015 reconstruction. The size is a guess.');
addPart('cage', 'Animal cage', 'S', 'Animals waited below. Barred doors in the wall niches are a guess.');
addPart('stores', 'Stores', 'S', 'Weapons, scenery, buckets and straw. Ordinary Roman things, placed here as a guess.');
addPart('quoin', 'Travertine block', 'S', 'Harder stone in the tuff walls where the load is greatest. The pattern is a guess, not checked against a source.');
addPart('joist', 'Floor timbers', 'R', 'The arena floor was timber. The beam sizes and spacing are a guess.');
addPart('curtain', 'Curtain', 'S', 'Added to the boxes. There is no evidence for it here.');
addPart('meta', 'Meta Sudans', 'R', 'Fountain. The pool, 16 m wide, is attested. The marble cone with niches, up to 17 m, follows coins and old photographs.');
addPart('baths', 'Baths of Titus', 'S', 'Opened in AD 80. A wide stair and brick piers of the porch are known. All sizes, the plaster and the bath halls are guesses.');
addPart('golden', 'Golden House', 'R', 'Wing of Nero\u2019s palace on the Oppian hill, standing until AD 104. The front is a guess.');
addPart('claudium', 'Temple of Claudius', 'R', 'Platform about 180 x 200 m on the Caelian hill. The temple faced west. Its exact spot and height are uncertain.');
addPart('ludus', 'Ludus Magnus', 'R', 'Gladiator school begun under Domitian. The place is attested, the front is a guess.');
addPart('archTitus', 'Arch of Titus', 'A', '13.5 m wide and 15.4 m high, at the top of the Sacred Way. The chariot on it is a guess.');
addPart('velia', 'Entrance court of the Golden House', 'S', 'It stood here on the Velia. Its form in AD 95 is a guess.');
addPart('colossus', 'Colossus', 'S', 'Bronze sun god, about 30 m high, with a crown of rays. The rays are known from texts. Its spot, pose and cloak are guesses.');
addPart('palatine', 'Palatine', 'R', 'Domitian\u2019s palace, finished about AD 92. The halls were about 30 m high. The outline is simplified.');
addPart('aqueduct', 'Aqueduct', 'R', 'Branch of the Aqua Claudia to the Palatine. The water level is known, the arches are reconstructed.');
addPart('forum', 'Forum', 'S', 'Temples and halls stand at their real places. Their forms are simplified.');
addPart('capitol', 'Temple of Jupiter', 'S', 'On the Capitol, rebuilt by Domitian with a gilded roof. Its form is simplified.');
addPart('house', 'House', 'S', 'A block of flats over shops, after the streets of Ostia. This one is a guess.');
addPart('street', 'Street', 'S', 'Large dark paving stones, different from the travertine. Known beside the five posts, a guess elsewhere.');
addPart('tree', 'Tree', 'S', 'Stone pine, cypress, oak and laurel grew in Rome. The places are guesses.');
addPart('senator', 'Senator', 'R', 'White toga over a tunic with broad purple stripes. The face is invented.');
addPart('citizen', 'Citizen', 'R', 'The toga was expected in the lower and middle seats.');
addPart('poor', 'Poorer spectator', 'R', 'Dark cloaks were kept to the upper seats. The cut is a reconstruction.');
addPart('woman', 'Woman', 'R', 'Women sat at the top. Hair follows portraits of the time. Colours are guesses.');
addPart('attendant', 'Attendant', 'R', 'Plain tunic. The colours are guesses.');
addPart('musician', 'Musician', 'R', 'Mosaics show horn players at fights. The dress is a guess.');
addPart('referee', 'Referee', 'R', 'Striped tunic and staff, known from mosaics that are mostly later.');
addPart('gladiator', 'Gladiator', 'R', 'Gear after bronzes from Pompeii, lost in AD 79. The man is invented.');
addPart('sailor', 'Sailor', 'S', 'Sailors worked the awning. This dress is a guess.');
addPart('atticPassage', 'Upper passage', 'R', 'A vaulted passage behind the wooden seats, on the section of 1888. The small windows outside light it. Its height is good to about 0.7 m.');
addPart('enclosure', 'Brick wall', 'A', 'Closes the underground, an oval of about 76 x 44 m. It has 32 niches, each with a square shaft. Their places are a guess.');
addPart('platform', 'Scenery platform', 'R', 'About 20 stood in the middle corridor and lifted scenery to the arena. Their size and form are guesses.');
addPart('ramp', 'Lift ramp', 'R', 'The cage stopped below the floor. A sloping ramp led up through the trapdoor.');
addPart('mezzanine', 'Room on the stairs', 'R', 'Where two flights meet, about 6.7 m above the ground. From old plans and the section of 1888.');
addPart('cross', 'Cross vault', 'R', 'The plan of 1877 and the section of 1888 draw cross vaults here. The heights are good to about 0.7 m.');
addPart('link', 'Linking stair', 'S', 'People had to reach this level, but the way up is not known. Place and form are guesses.');
addPart('boxStair', 'Stair beside the box', 'R', 'Shown beside both boxes on the plan of 1877. The last steps into the box are a guess.');
addPart('crossway', 'Passage', 'S', 'The plan of 1877 draws these passages one bay away, where a stair to the seats already stands.');
addPart('murmillo', 'Murmillo', 'R', 'Large curved shield and short sword. Named with the thraex under Domitian. Equipment based on bronzes from Pompeii.');
addPart('thraex', 'Thraex', 'R', 'Small shield, curved blade, high greaves. Named under Domitian. Equipment based on bronzes from Pompeii.');
addPart('retiarius', 'Retiarius', 'R', 'Net and trident, no helmet. Martial names the trident. How the net looked is a guess.');
addPart('secutor', 'Secutor', 'R', 'Smooth helmet with small eye holes, made against the net. Better known from the second century.');
addPart('hoplomachus', 'Hoplomachus', 'R', 'Small round shield and spear. Equipment based on bronzes from Pompeii.');
addPart('provocator', 'Provocator', 'R', 'Visored helmet and small breastplate. Provocators fought other provocators.');
addPart('organ', 'Water organ', 'S', 'Mosaics show one beside the fights. Its place here, its size and its pipes are guesses.');
addPart('scenery', 'Stage scenery', 'S', 'Lifts raised scenery through the arena floor. This rock with a laurel is a guess.');
addPart('knight', 'Equestrian', 'R', 'White toga with narrow purple stripes under it. Some wore bright cloaks, as Martial says. Who sat exactly here is a guess.');
addPart('boy', 'Boy of good family', 'R', 'Boys wore a toga with a purple edge and had their own seats, under seating rules issued by Augustus. The exact seating area is uncertain.');
addPart('tutor', 'Tutor', 'R', 'Tutors sat beside the boys, under seating rules issued by Augustus. The place is a guess.');
addPart('soldier', 'Soldier', 'R', 'Soldiers sat apart from civilians, under seating rules issued by Augustus. This block and the dress are guesses.');
addPart('guard', 'Guard', 'S', 'A soldier on duty. The guard’s position is speculative.');
addPart('vestal', 'Vestal Virgin', 'R', 'Vestal Virgins had reserved seating. The location of their box is uncertain.');
addPart('emperor', 'The emperor Domitian', 'S', 'Domitian attended the games. We imagined the imperial box, clothing and facial features.');
addPart('court', 'Guest of the emperor', 'S', 'The guests in the box are invented.');
addPart('visitor', 'Visitor from abroad', 'R', 'Martial names people from many countries at the opening games. This one is invented.');
addPart('panel', 'Coloured marble panel', 'S', 'Marble in several colours is attested in the building, but not which kinds or where. These stones and their pattern are guesses.');
addPart('schoolYard', 'Yard of the gladiator school', 'R', 'The Ludus Magnus, built by Domitian beside the amphitheatre. Its walk with plain travertine columns is known from the ruin, which is mostly later. Sizes, colours and the low west side are guesses. The practice arena with seats, known from the later ruin, is not shown.');
addPart('schoolCell', 'Room off the yard', 'R', 'Rows of small rooms opened on the walk. They are often called the cells of the gladiators, but they may have served other uses. Doors and windows are guesses.');
addPart('schoolRoof', 'Tiled roof of the school', 'S', 'Flat and round clay tiles were usual in Rome. The shape of this roof is a guess.');
addPart('schoolPost', 'Training post', 'R', 'Gladiators trained at a wooden post: Juvenal mentions it about AD 115. The height of six feet comes from Vegetius, who wrote some 300 years after this date.');
addPart('schoolArms', 'Wooden swords and wicker shields', 'R', 'Suetonius has a man from the school practise with a wooden sword. Wicker shields of double weight are known from Vegetius, for soldiers. That the school had them is likely. Shapes and rack are guesses.');
