type Dict = Record<string, unknown>;
const dict = (v: unknown): Dict => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Dict) : {});

/**
 * v2 → v3。マップが増え、「遊んだことがあるか」と「途中の作業」を、マップごとに持つようになった。
 * 何も捨てず、足りない項目だけを足す。何度かけても結果は同じ。新しいマップは、読みこむ側が未プレイとして足す。
 */
export function migrateMaps(maps: unknown): Dict {
  return Object.fromEntries(Object.entries(dict(maps)).map(([id, v]) => {
    const m = dict(v), started = (m.phase !== undefined && m.phase !== 'INTRO') || Number(m.epoch) > 0 || Object.keys(dict(m.facilities)).length > 0;
    return [id, { ...m, played: m.played ?? started, work: m.work ?? [] }];
  }));
}
