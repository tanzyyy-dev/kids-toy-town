/** 効果音の名前。ファイルは public/audio/se/<名前>.mp3 */
export const COMMON_SFX = ['engine', 'horn', 'siren', 'construction', 'cat', 'dog', 'topple', 'repair', 'coin', 'powerup', 'tap', 'hammer', 'helicopter', 'splash',
  'roar', 'stomp', 'tumble', 'getup', 'cheer', 'fire', 'bucket', 'rescue', 'buildstart', 'builddone', 'surrender', 'fanfare', 'rest'] as const;
/** 1つのマップだけで使う音。マップに入るときに読む（maps/<id>/index.ts の sfx） */
export const MAP_SFX = ['train', 'duck', 'waves', 'shiphorn', 'shipengine', 'dock', 'winch', 'container', 'octopus', 'splashdown', 'gull', 'seal', 'bell',
  'takeoff', 'landing', 'propeller', 'planetug', 'bigbird', 'flap', 'chirp', 'flyby',
  'railrun', 'crossing', 'ropeway', 'rockfall', 'gorilla', 'drumming'] as const;
export type SfxName = (typeof COMMON_SFX)[number] | (typeof MAP_SFX)[number];
