#!/usr/bin/env node
// 開発時専用: ローカルの音声生成CLIで候補WAVを .audio-work/raw に作る。ゲーム実行時には不要。
// 使い方: node scripts/audio/generate.mjs [se|bgm] [name...]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '../../.audio-work/raw');
const prompts = JSON.parse(readFileSync(join(here, 'prompts.json'), 'utf8'));
const SFX = process.env.SA3_SFX_BIN ?? 'sa3-sfx';
const MUSIC = process.env.ACE_MUSIC_BIN ?? 'ace-music';
const [group, ...names] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });

let failed = 0;
for (const kind of group ? [group] : ['se', 'bgm']) {
  for (const [name, spec] of Object.entries(prompts[kind])) {
    if (names.length && !names.includes(name)) continue;
    for (const seed of spec.seeds) {
      const out = join(outDir, `${kind}-${name}-${seed}.wav`);
      if (existsSync(out)) continue;
      const args = ['-p', spec.prompt, '-s', String(spec.seconds), '--seed', String(seed), '-o', out, '--offline', '--json'];
      if (kind === 'bgm') args.push('--instrumental', '--bpm', String(spec.bpm));
      try {
        execFileSync(kind === 'se' ? SFX : MUSIC, args, { stdio: ['ignore', 'pipe', 'pipe'] });
        console.log(`ok   ${kind}-${name}-${seed}`);
      } catch (e) {
        failed++;
        console.error(`FAIL ${kind}-${name}-${seed}: ${String(e.stderr ?? e).slice(-600)}`);
      }
    }
  }
}
process.exitCode = failed ? 1 : 0;
