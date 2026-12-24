// Optional parts, loaded in order after the building stands: [loading text, module, function(ctx)].
export const FEATURES = [
  ['Loading Rome…', './facadedetail.js', 'addFacadeDetail'],
  ['Loading Rome…', './statue.js', 'addStatues'],
  ['Loading Rome…', './awning.js', 'addAwning'],
  ['Loading Rome…', './interior-detail.js', 'addInterior'],
  ['Loading Rome…', './city.js', 'addCity'],
  ['Preparing the arena…', './arena.js', 'addArena'],
  ['Preparing the arena…', './fight/play.js', 'addFight'],
  ['Preparing the arena…', './career/screens.js', 'addCareer'],
  ['Preparing the arena…', './sound.js', 'addSound'],
  ['Loading voices…', './voice/voice.js', 'addVoice'],
  ['Preparing the arena…', './crowd.js', 'addCrowd'],
  ['Preparing training…', './school/school.js', 'addSchool'],
];
