import { useState } from 'react';
import lines from '../../scripts/audio/voices.json';
import { audio, voice } from '../audio/engine';
import { priorityOf, VOICES, type VoiceId } from '../audio/voices';
import { useGame } from '../game/state/store';
import { B, Box } from './debugParts';

const RANK = ['低', '中', '高'], any = { any: true };
const text = (id: VoiceId) => (lines.lines as Record<string, { text: string }>)[id]?.text ?? '';
const later = (id: VoiceId) => setTimeout(() => voice.say(id, any), 700);
/** 音声の試聴と、順番・音楽の下がり方の確認。TOPと休憩でも使える。表示は DebugPanel が0.5秒ごとに描き直す */
export default function DebugVoice() {
  const [id, setId] = useState<VoiceId>(VOICES[0]), sound = useGame((s) => s.save.sound), { setSound } = useGame.getState(), st = audio.status;
  return (
    <Box name="音声" id="voice">
      <select aria-label="音声" data-testid="debug-voice-id" value={id} onChange={(e) => setId(e.target.value as VoiceId)}>
        {VOICES.map((v) => <option key={v} value={v}>[{RANK[priorityOf(v)]}] {v} {text(v)}</option>)}
      </select>
      <B id="voice-play" on={() => voice.say(id, any)}>試聴</B>
      <B id="voice-stop" on={() => voice.clear()}>停止</B>
      <B id="voice-toggle" on={() => setSound({ voice: sound.voice ? 0 : 0.9 })}>VOICE {sound.voice ? 'ON' : 'OFF'}</B>
      <B id="voice-low-high" on={() => { voice.clear(); voice.say('common/thanks', any); later('common/battle-win'); }}>低→高（割りこむ）</B>
      <B id="voice-high-mid" on={() => { voice.clear(); voice.say('common/end', any); later('common/built'); }}>高→中（あとで鳴る）</B>
      <B id="voice-high-low" on={() => { voice.clear(); voice.say('common/end', any); later('common/coin'); }}>高→低（鳴らない）</B>
      <pre data-testid="debug-voice-state">{`声: ${voice.now?.id ?? '-'}${st.voice ? '' : voice.now ? '（読みこみ中）' : ''}\n待ち: ${voice.queue.map((q) => q.id).join(', ') || '-'}\n場面: ${voice.scene ?? '-'} / 音楽の大きさ ${Math.round(st.duck * 100)}%${audio.canSpeak ? '' : '\n（いまは声を出せません：画面を押す・消音・こえ0）'}`}</pre>
    </Box>
  );
}
