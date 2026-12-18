import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * 街を動かすのは、1つのタブだけ。報酬や襲来が二重に起きるのを防ぐ。
 * Web Locks が使えないブラウザでは止めず、保存のたびに最新を読み直す仕組み（store.mutate）に任せる。
 */
export function useOnlyTab() {
  const [state, setState] = useState<'wait' | 'mine' | 'other'>('wait');
  const alive = useRef(true);
  const request = useCallback((steal: boolean) => {
    if (!navigator.locks) { setState('mine'); return; }
    const opts = steal ? { steal: true } : { ifAvailable: true };
    navigator.locks.request('kotokoto-town', opts, async (lock) => {
      if (!alive.current) return;
      if (!lock) { setState('other'); return; }
      setState('mine');
      await new Promise(() => {});
    // ほかのタブに譲ったときは、ここに来る
    }).catch(() => { if (alive.current) setState((s) => (s === 'wait' ? 'mine' : 'other')); });
  }, []);
  useEffect(() => { alive.current = true; request(false); return () => { alive.current = false; }; }, [request]);
  return { state, take: useCallback(() => request(true), [request]) };
}
