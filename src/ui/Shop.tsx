import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { audio } from '../audio/engine';
import { getUpgrade, UPGRADE_IDS, UPGRADES, type UpgradeId } from '../game/config/upgrades';
import { useGame } from '../game/state/store';
import { Check, Close, Coin } from './icons';
import { renderThumbs, upgradeObject } from './upgradeModels';

function Model({ id }: { id: UpgradeId }) {
  const obj = useMemo(() => upgradeObject(id), [id]);
  const ref = useRef<THREE.Group>(null);
  const size = useThree((s) => s.size), camera = useThree((s) => s.camera) as THREE.OrthographicCamera;
  useFrame(({ clock }, dt) => {
    ref.current!.rotation.y += Math.min(dt, 0.1) * 0.7;
    ref.current!.position.y = Math.sin(clock.elapsedTime * 2) * 0.03;
    camera.zoom = Math.min(size.width, size.height) / 2.15; camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
  });
  return <group ref={ref} rotation={[0, 0.6, 0]}><primitive object={obj} /></group>;
}

export default function Shop({ onBought }: { onBought: (id: UpgradeId) => void }) {
  const { coins, upgrades } = useGame((s) => s.save);
  const [id, setId] = useState<UpgradeId>(() => UPGRADES.find((u) => !upgrades.includes(u.id) && u.price <= coins)?.id ?? UPGRADES.find((u) => !upgrades.includes(u.id))?.id ?? UPGRADE_IDS[0]!);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [nope, setNope] = useState(0);
  useEffect(() => { const t = setTimeout(() => setThumbs(renderThumbs(UPGRADE_IDS)), 30); return () => clearTimeout(t); }, []);
  const u = getUpgrade(id), owned = upgrades.includes(id), enough = coins >= u.price;
  const buy = () => {
    if (owned) return;
    const r = useGame.getState().buy(id);
    if (r.ok) onBought(id); else { audio.play('tap', 0.7); setNope((n) => n + 1); }
  };
  return (
    <section className="panel shop" role="dialog" aria-label="パワーアップ" data-testid="shop">
      <button className="btn round close" aria-label="とじる" data-testid="close-shop" onClick={() => { audio.play('tap'); useGame.getState().setPanel('none'); }}><Close /></button>
      <div className="stage">
        <div className="preview" aria-hidden>
          <Canvas orthographic camera={{ position: [4, 2.6, 5], near: 0.1, far: 30 }} dpr={[1, 1.5]} gl={{ alpha: true, toneMapping: THREE.NeutralToneMapping }}>
            <hemisphereLight args={['#ffffff', '#ffe2c0', 2.4]} /><directionalLight position={[-2, 4, 4]} intensity={2.6} color="#fff3df" />
            <Model id={id} />
          </Canvas>
        </div>
        <div className="info">
          <small>{u.place}</small>
          <h2>{u.name}</h2>
          {owned
            ? <div className="owned"><Check /><span>まちに いるよ</span></div>
            : <button key={nope} className={`btn buy ${enough ? '' : 'short'} ${nope ? 'nope' : ''}`} data-testid="buy" aria-disabled={!enough} onClick={buy}><Coin /><b>{u.price}</b><span>{enough ? 'おねがい！' : `あと ${u.price - coins}`}</span></button>}
        </div>
      </div>
      <div className="cards" role="listbox" aria-label="えらぶ">
        {UPGRADES.map((x) => {
          const has = upgrades.includes(x.id);
          return (
            <button key={x.id} role="option" aria-selected={x.id === id} aria-label={`${x.name} ${has ? 'かいほうずみ' : `${x.price}コイン`}`} data-testid={`card-${x.id}`} className={`card ${has ? 'has' : ''} ${!has && coins < x.price ? 'far' : ''}`} onClick={() => { audio.play('tap', 1.1); setId(x.id); }}>
              <span className="pic">{thumbs[x.id] && <img src={thumbs[x.id]} alt="" draggable={false} />}</span>
              {has ? <span className="tag done"><Check /></span> : <span className="tag"><Coin />{x.price}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
