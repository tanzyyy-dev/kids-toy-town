import { expect, it } from 'vitest';
import { UPGRADE_IDS } from '../game/config/upgrades';
import { ToyTownSim } from '../game/sim';

/** 放置したまま20分。ファイルを分けてあるので、種ごとに並列で走る */
export function soak(seed: number) {
  it(`20分間放置しても破綻しない（seed ${seed}）`, () => {
    const s = new ToyTownSim(seed, seed % 2 ? UPGRADE_IDS : []);
    const base = s.traffic.vehicles.length;
    const prev = new Map<number, readonly [number, number, number]>();
    const majors: string[] = [];
    let now: string | null = null, longest = 0, since = 0, idleAll = 0, worst = 0;
    for (let i = 0; i < 20 * 60 * 30; i++) {
      s.update(1 / 30);
      if (s.director.major !== now) { now = s.director.major; since = s.time; if (now) majors.push(now); }
      if (now) longest = Math.max(longest, s.time - since);
      let moving = 0;
      for (const v of s.traffic.vehicles) {
        if (!Number.isFinite(v.x + v.z + v.heading)) throw new Error(`NaN: ${v.kind}`);
        if (v.speed > 0.2) moving++;
        const p = prev.get(v.id);
        if (p && !v.parked) worst = Math.max(worst, Math.hypot(v.x - p[0], v.z - p[1]));
        prev.set(v.id, [v.x, v.z, v.heading]);
      }
      idleAll = moving ? 0 : idleAll + 1 / 30;
      if (idleAll > 25) throw new Error(`街が止まった t=${s.time}`);
      expect(s.props.broken.length).toBeLessThanOrEqual(4);
    }
    expect(worst).toBeLessThan(0.5);
    expect(longest).toBeLessThan(150);
    expect(majors.length).toBeGreaterThanOrEqual(8);
    expect(new Set(majors).size).toBe(3);
    expect(s.traffic.vehicles.length).toBeLessThanOrEqual(base + 4);
  }, 60_000);
}
