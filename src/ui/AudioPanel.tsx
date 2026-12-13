import { useRef, useState, type ChangeEvent } from 'react';
import type { AudioEngine } from '../audio/AudioEngine';
import type { EngineStatus } from '../render/Engine';

interface Props {
  audio: AudioEngine;
  status: EngineStatus | null;
  onClose: () => void;
}

export function AudioPanel({ audio, status, onClose }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState(audio.source);
  const [fileName, setFileName] = useState(audio.fileName);
  const [sensitivity, setSensitivity] = useState(audio.sensitivity);
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(audio.playing);

  const useMic = async () => {
    setError('');
    try {
      await audio.useMicrophone();
      setSource(audio.source);
    } catch {
      setError('Microphone unavailable or permission denied.');
      setSource('off');
    }
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      await audio.useFile(file);
      setSource(audio.source);
      setFileName(audio.fileName);
      setPlaying(audio.playing);
    } catch {
      setError('Could not play that file.');
      setSource('off');
    }
  };

  const stop = () => {
    audio.stopSource();
    setSource('off');
    setFileName('');
    setPlaying(false);
  };

  const lv = status?.audio ?? { bass: 0, mid: 0, treble: 0 };

  return (
    <section className="audio-panel" aria-label="Audio reactivity">
      <header>
        <h2>AUDIO</h2>
        <button className="close" onClick={onClose} aria-label="Close audio panel">
          ×
        </button>
      </header>
      <div className="seg">
        <button className={source === 'off' ? 'is-on' : ''} onClick={stop}>
          OFF
        </button>
        <button className={source === 'mic' ? 'is-on' : ''} onClick={useMic}>
          MIC
        </button>
        <button className={source === 'file' ? 'is-on' : ''} onClick={() => fileRef.current?.click()}>
          FILE
        </button>
      </div>
      <input ref={fileRef} type="file" accept="audio/*" hidden onChange={onFile} />
      {source === 'file' && (
        <div className="file-row">
          <button className="ctl ghost" onClick={() => setPlaying(audio.togglePlayback())}>
            {playing ? 'PAUSE' : 'PLAY'}
          </button>
          <span className="file-name" title={fileName}>
            {fileName}
          </span>
        </div>
      )}
      <label className="slider">
        <span>SENSITIVITY</span>
        <input
          type="range"
          min={0}
          max={2.5}
          step={0.05}
          value={sensitivity}
          onChange={(e) => {
            const v = Number(e.target.value);
            audio.sensitivity = v;
            setSensitivity(v);
          }}
        />
        <span className="tabular">{sensitivity.toFixed(2)}</span>
      </label>
      <div className="meters">
        {(
          [
            ['BASS', lv.bass, 'nebula expansion'],
            ['MID', lv.mid, 'stellar luminosity'],
            ['TREBLE', lv.treble, 'fine shimmer'],
          ] as const
        ).map(([label, v, hint]) => (
          <div className="meter" key={label} title={hint}>
            <span>{label}</span>
            <div className="bar">
              <i style={{ transform: `scaleX(${Math.min(1, v)})` }} />
            </div>
          </div>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      <p className="note">Optional. The universe evolves on its own; audio only nudges it.</p>
    </section>
  );
}
