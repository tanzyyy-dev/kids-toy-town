import { useEffect, useRef, useState } from 'react';
import { audio, voice } from '../audio/engine';
import { WORLD_SFX } from '../audio/names';
import { BALANCE } from '../game/config/balance';
import { MAPS } from '../game/maps';
import { useGame } from '../game/state/store';
import { Boss, Siren } from './icons';
import { mapArt } from './mapArt';

/**
 * ほかのマップにボスが来たことを知らせる、緊急ニュース。TOPと街の両方で使う。
 * 1つの襲来につき1回だけ。「あとで」を選ぶか、しばらく触らなければ、静かに消える。
 */
export function WorldNews({ live, off, hold, slim, calm, onGo }: {
  /** いま遊んでいるマップ。TOPなら null */
  live: string | null;
  /** 大事な場面。出さずに、終わるまで待つ */
  off: boolean;
  /** ほかのお知らせやパネルが出ている。出さずに待つ */
  hold: boolean;
  /** 復興中は、じゃまにならない小さな形で */
  slim: boolean;
  /** 落ちついてから、知らせるまでのミリ秒 */
  calm: number;
  onGo: (id: string) => void;
}) {
  const [map, setMap] = useState<string | null>(null);
  const metal = useGame((s) => !!map && s.save.maps[map]?.raid === 'metal');
  const now = useRef(map), wait = off || hold;
  now.current = wait ? null : map;
  useEffect(() => { audio.more(WORLD_SFX); }, []);
  useEffect(() => {
    if (wait) { setMap(null); return; }
    if (map) { const id = window.setTimeout(() => setMap(null), BALANCE.visits.stay * 1000); return () => clearTimeout(id); }
    const since = performance.now();
    const id = setInterval(() => {
      if (document.hidden || performance.now() - since < calm) return;
      const to = useGame.getState().claimAlert(live);
      if (!to) return;
      setMap(to); now.current = to;
      audio.play('alert', 1, slim ? 0.6 : 1);
      const still = () => now.current === to;
      voice.say(MAPS[to]!.voice.alert, { still }); voice.say(useGame.getState().save.maps[to]?.raid === 'metal' ? 'common/metal' : 'common/alert-wait', { still });
    }, 400);
    return () => clearInterval(id);
  }, [wait, map, live, slim, calm]);
  if (!map || wait) return null;
  const a = mapArt(map), { name } = MAPS[map]!;
  return (
    <section className={`panel news ${slim ? 'slim' : ''} ${metal ? 'shiny' : ''}`} role="alert" data-testid="news" data-map={map} data-metal={metal} style={{ '--c': a.color, '--d': a.dark, '--sky': a.sky } as React.CSSProperties}>
      <h2><i><Siren /></i>きんきゅうニュース！<i><Siren /></i></h2>
      <div className="news-body">
        <span className="news-pic" aria-hidden><a.Scene /><i><Boss map={map} /></i></span>
        <p><b>{name}に</b><br />{metal ? 'メタルかいじゅうが きたよ！' : 'かいじゅうが きたよ！'}</p>
      </div>
      <div className="news-do">
        <button className="btn news-later" data-testid="news-later" onClick={() => { audio.play('tap'); setMap(null); }}>あとで いく</button>
        <button className="btn news-go" data-testid="news-go" onClick={() => { setMap(null); onGo(map); }}><a.Ride /><span>たすけに いく！</span></button>
      </div>
    </section>
  );
}
