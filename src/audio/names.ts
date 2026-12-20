/** 効果音の名前。ファイルは public/audio/se/<名前>.mp3 */
export const COMMON_SFX = ['engine', 'horn', 'siren', 'construction', 'cat', 'dog', 'topple', 'repair', 'coin', 'powerup', 'tap', 'hammer', 'helicopter', 'splash',
  'roar', 'stomp', 'tumble', 'getup', 'cheer', 'fire', 'bucket', 'rescue', 'buildstart', 'builddone', 'surrender', 'fanfare', 'rest', 'bonus'] as const;
/** 再戦だけで使う音。どのマップでも、再戦が近づいたら読む */
export const BATTLE_SFX = ['zap', 'beam', 'jetwater', 'boom', 'bigboom', 'shockwave', 'charge', 'finisher'] as const;
/** メタルボスだけの、金属の音。メタルボスが来たら読む */
export const METAL_SFX = ['clang', 'metalstep'] as const;
/** 全マップをクリアしたあとの、緊急ニュースの音 */
export const WORLD_SFX = ['alert'] as const;
/** 1つのマップや建築エリアだけで使う音。入るときに読む（maps/<id>/index.ts・build/works/* の sfx） */
export const MAP_SFX = ['train', 'duck', 'waves', 'shiphorn', 'shipengine', 'dock', 'winch', 'container', 'octopus', 'splashdown', 'gull', 'seal', 'bell',
  'takeoff', 'landing', 'propeller', 'planetug', 'bigbird', 'flap', 'chirp', 'flyby',
  'railrun', 'crossing', 'ropeway', 'rockfall', 'gorilla', 'drumming',
  'blocksnap', 'blockbuy', 'firework'] as const;
export type SfxName = (typeof COMMON_SFX)[number] | (typeof BATTLE_SFX)[number] | (typeof METAL_SFX)[number] | (typeof WORLD_SFX)[number] | (typeof MAP_SFX)[number];
