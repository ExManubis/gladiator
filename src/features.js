// Optional parts, loaded in order after the building stands: [loading text, module, function(ctx)].
export const FEATURES = [
  ['Carving the capitals', './facadedetail.js', 'addFacadeDetail'],
  ['Setting up statues', './statue.js', 'addStatues'],
  ['Rigging the awning', './awning.js', 'addAwning'],
  ['Finishing the inside', './interior-detail.js', 'addInterior'],
  ['Building the city', './city.js', 'addCity'],
  ['Calling the gladiators', './arena.js', 'addArena'],
  ['Marking out the fight', './fight/play.js', 'addFight'],
  ['Reading the lists', './career/screens.js', 'addCareer'],
  ['Tuning the horns', './sound.js', 'addSound'],
  ['Finding the words', './voice/voice.js', 'addVoice'],
  ['Letting the people in', './crowd.js', 'addCrowd'],
  ['Raking the yard of the school', './school/school.js', 'addSchool'],
];
