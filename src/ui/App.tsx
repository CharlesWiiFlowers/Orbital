import { useCallback, useEffect, useRef, useState } from 'react';
import { Engine, type EngineStatus } from '../render/Engine';
import type { UniverseSpec } from '../universe/types';
import type { StellarEvent } from '../simulation/StellarSimulation';
import { randomSeed, sanitizeSeed } from '../core/random';
import { readSeedFromUrl, writeSeedToUrl } from './seedUrl';
import { prefersReducedMotion } from './useReducedMotion';
import { Hud } from './Hud';
import { ControlBar } from './ControlBar';
import { EventLog } from './EventLog';
import { AudioPanel } from './AudioPanel';
import { Intro } from './Intro';

function detectQuality(): number {
  const mobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;
  if (mobile) return 0.5;
  if (cores <= 4) return 0.75;
  return 1;
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}

const MAX_EVENTS = 5;

export function App() {
  const stageRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [seed, setSeed] = useState(readSeedFromUrl);
  const [spec, setSpec] = useState<UniverseSpec | null>(null);
  const [status, setStatus] = useState<EngineStatus | null>(null);
  const [events, setEvents] = useState<StellarEvent[]>([]);
  const [observe, setObserve] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [idle, setIdle] = useState(false);
  const [webgl, setWebgl] = useState(hasWebGL);

  useEffect(() => {
    if (!stageRef.current || !webgl) return;
    let engine: Engine;
    try {
      engine = new Engine(
        stageRef.current,
        { reducedMotion: prefersReducedMotion(), quality: detectQuality() },
        {
          onUniverse: (s) => {
            setSpec(s);
            setEvents([]);
          },
          onEvent: (e) => setEvents((prev) => [e, ...prev].slice(0, MAX_EVENTS)),
          onStatus: setStatus,
        },
      );
    } catch {
      setWebgl(false);
      return;
    }
    engineRef.current = engine;
    engine.start();
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [webgl]);

  useEffect(() => {
    writeSeedToUrl(seed);
    engineRef.current?.setUniverse(seed);
  }, [seed]);

  const regenerate = useCallback((next?: string) => {
    const clean = next ? sanitizeSeed(next) : '';
    setSeed(clean || randomSeed());
  }, []);

  const toggleObserve = useCallback(() => {
    setObserve((o) => {
      engineRef.current?.setObserve(!o);
      return !o;
    });
    setAudioOpen(false);
  }, []);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'o') toggleObserve();
      else if (key === 'escape' && observe) toggleObserve();
      else if (key === 'n') regenerate();
      else if (key === 'h') engineRef.current?.resetView();
      else if (key === 'a' && !observe) setAudioOpen((v) => !v);
      else if (key === 'f') {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen?.().catch(() => undefined);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [observe, toggleObserve, regenerate]);

  // In observe mode the cursor and exit hint fade after a few quiet seconds.
  useEffect(() => {
    if (!observe) {
      setIdle(false);
      return;
    }
    let timer = window.setTimeout(() => setIdle(true), 2500);
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), 2500);
    };
    window.addEventListener('pointermove', wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', wake);
    };
  }, [observe]);

  if (!webgl) {
    return (
      <div className="fallback">
        <h1>ORBITAL</h1>
        <p>This universe needs WebGL, which is unavailable in this browser.</p>
      </div>
    );
  }

  return (
    <div className={`app ${observe ? 'is-observing' : ''} ${idle ? 'is-idle' : ''}`}>
      <div ref={stageRef} className="stage" />
      <div className="frame" aria-hidden="true">
        <span className="corner tl" />
        <span className="corner tr" />
        <span className="corner bl" />
        <span className="corner br" />
      </div>
      <div className="chrome" inert={observe}>
        <Hud spec={spec} status={status} />
        <EventLog events={events} onFocus={(e) => engineRef.current?.focusEvent(e)} />
        {audioOpen && engineRef.current && (
          <AudioPanel audio={engineRef.current.audio} status={status} onClose={() => setAudioOpen(false)} />
        )}
        <ControlBar
          seed={seed}
          audioOpen={audioOpen}
          audioActive={(engineRef.current?.audio.source ?? 'off') !== 'off'}
          onRegenerate={regenerate}
          onHome={() => engineRef.current?.resetView()}
          onObserve={toggleObserve}
          onAudio={() => setAudioOpen((v) => !v)}
        />
      </div>
      <button className="observe-exit" onClick={toggleObserve} tabIndex={observe ? 0 : -1}>
        OBSERVING · ESC TO RETURN
      </button>
      <Intro />
    </div>
  );
}
